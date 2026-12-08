import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ParamMap, RouterModule } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Bill, Store, User } from '../../modules/shared/RestModels';
import { BillInfo, PaymentInfo } from '../../modules/shared/Models';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { SearchProvidersComponent } from '../../components/search-providers/search-providers.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { AddBillPaymentComponent } from '../../components/add-bill-payment/add-bill-payment.component';
import { PayableTrendChartComponent, PayableTrendMonth } from '../../components/payable-trend-chart/payable-trend-chart.component';
import { ExcelUtils } from '../../classes/ExcelUtils';

type AgeBucket = 'D0_30' | 'D31_90' | 'D91_MAS';
type PayableView = 'PROVIDER' | 'BILL';
type BillOrigin = 'COMPRA' | 'GASTO' | 'COMISION';

interface PayableBill
{
	bill_id: number;
	folio: string | null;
	created: string;
	bill_date: string;
	age_days: number;
	age_bucket: AgeBucket;
	store_id: number | null;
	store_name: string | null;
	provider_user_id: number;
	provider_name: string;
	purchase_id: number | null;
	origin: BillOrigin;
	paid_status: 'PENDING' | 'PAID';
	currency_id: string | null;
	note: string | null;
	total: number;
	amount_paid: number;
	balance: number;
	batches: string | null;
}

interface CPayableBill extends PayableBill
{
	folio_display: string;
	purchase_link: string | null;
	origin_display: string;
	age_display: string;
	bucket_badge_class: string;
	currency_display: string;
	is_paid_status_mismatch: boolean;
}

interface PayableProvider
{
	provider_user_id: number;
	provider_name: string;
	bills_count: number;
	balance: number;
	balance_d0_30: number;
	balance_d31_90: number;
	balance_d91_mas: number;
	oldest_bill_date: string;
	max_age_days: number;
	other_currency_count: number;
}

interface CPayableProvider extends PayableProvider
{
	pay_link: string;
	max_age_display: string;
	bucket_badge_class: string;
}

interface AgeBucketTotal
{
	amount: number;
	count: number;
}

interface PayableSummary
{
	total_amount: number;
	total_count: number;
	providers_count: number;
	D0_30: AgeBucketTotal;
	D31_90: AgeBucketTotal;
	D91_MAS: AgeBucketTotal;
}

interface PaidMonth
{
	month: string;
	amount: number;
	bills_count: number;
	providers_count: number;
}

interface PayableTrend
{
	start: string;
	end: string;
	is_default: boolean;
	months: PayableTrendMonth[];
}

interface ProviderDebt
{
	id: number;
	name: string;
	debt: number;
	bills_count: number;
}

interface PayableResponse
{
	today: string;
	view: PayableView;
	summary: PayableSummary;
	paid_month: PaidMonth;
	trend: PayableTrend;
	provider: ProviderDebt | null;
	total: number;
	data: any[];
}

interface BatchListOption
{
	batch: string;
	provider_name: string | null;
	first_entry_date: string | null;
}

interface CBatchListOption extends BatchListOption
{
	label_display: string;
}

const BUCKET_DISPLAY: Record<AgeBucket, string> = {
	D0_30: '0 a 30 días',
	D31_90: '31 a 90 días',
	D91_MAS: 'Más de 90 días'
};

const BUCKET_BADGE: Record<AgeBucket, string> = {
	D0_30: 'badge bg-success',
	D31_90: 'badge bg-warning text-dark',
	D91_MAS: 'badge bg-danger'
};

const ORIGIN_DISPLAY: Record<BillOrigin, string> = {
	COMPRA: 'Compra',
	GASTO: 'Gasto',
	COMISION: 'Comisión'
};

// Columnas ordenables de la vista por proveedor; el back tiene la misma lista
type ProviderSortField = 'bills_count' | 'balance' | 'max_age_days';
const PROVIDER_SORT_FIELDS: ProviderSortField[] = ['bills_count', 'balance', 'max_age_days'];
const DEFAULT_PROVIDER_SORT = 'balance_DESC';

@Component({
	selector: 'app-accounts-payable-report',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, SearchProvidersComponent, ModalComponent, AddBillPaymentComponent, PayableTrendChartComponent],
	templateUrl: './accounts-payable-report.component.html',
	styleUrl: './accounts-payable-report.component.css'
})
export class AccountsPayableReportComponent extends BaseComponent implements OnInit
{
	view: PayableView = 'PROVIDER';
	store_id: string = 'ALL';
	provider_user_id: string = '';
	provider_name: string = '';
	origin: string = 'ALL';
	batch: string = '';
	age_bucket: string = 'ALL';
	paid_month: string = '';
	provider_sort: string = DEFAULT_PROVIDER_SORT;
	sort_indicator: Record<ProviderSortField, string> = { bills_count: '', balance: '', max_age_days: '' };

	show_help: boolean = false;
	show_payment: boolean = false;
	payment_bill_info_array: BillInfo[] = [];
	is_catalog_loaded: boolean = false;

	store_array: Store[] = [];
	batch_option_array: CBatchListOption[] = [];

	bill_array: CPayableBill[] = [];
	provider_array: CPayableProvider[] = [];
	summary: PayableSummary | null = null;
	paid_month_info: PaidMonth | null = null;
	paid_month_label: string = '';
	trend_array: PayableTrendMonth[] = [];
	trend_start: string = '';
	trend_end: string = '';
	is_trend_default: boolean = true;
	current_month: string = '';
	provider: ProviderDebt | null = null;
	provider_display: string = '';
	today: string = '';

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_bill_info: Rest<Bill, BillInfo> = this.rest.initRest<Bill, BillInfo>('bill_info');

	ngOnInit(): void
	{
		this.setTitle('Cuentas por Pagar');
		this.path = '/accounts-payable-report';
		this.is_loading = true;

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map: ParamMap) =>
			{
				this.is_loading = true;
				this.view = param_map.get('view') === 'BILL' ? 'BILL' : 'PROVIDER';
				this.store_id = param_map.get('store_id') || 'ALL';
				this.provider_user_id = param_map.get('provider_user_id') || '';
				this.origin = param_map.get('origin') || 'ALL';
				this.batch = param_map.get('batch') || '';
				this.age_bucket = param_map.get('age_bucket') || 'ALL';
				this.paid_month = param_map.get('paid_month') || '';
				this.trend_start = param_map.get('trend_start') || '';
				this.trend_end = param_map.get('trend_end') || '';
				this.is_trend_default = !this.trend_start && !this.trend_end;
				this.provider_sort = this.getValidProviderSort(param_map.get('sort'));
				this.sort_indicator = this.getSortIndicator(this.provider_sort);
				this.current_page = parseInt(param_map.get('page') || '0', 10) || 0;

				// Los catalogos se cargan una sola vez; en las siguientes navegaciones solo se pide el reporte
				const empty_list = of({ total: 0, data: [] as any[] });
				const load_catalogs = !this.is_catalog_loaded;

				return forkJoin
				({
					stores: load_catalogs ? this.rest_store.search({ eq: { status: 'ACTIVE' }, limit: 999999, sort_order: ['name_ASC'] }) : empty_list,
					batches: load_catalogs ? this.getBatchOptions(this.store_id) : empty_list,
					report: this.getReport(this.view, this.current_page, this.page_size)
				})
				.pipe
				(
					catchError((error) =>
					{
						this.is_loading = false;
						this.showError(error);
						return of(null);
					})
				);
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				if (!response)
				{
					return;
				}

				if (!this.is_catalog_loaded)
				{
					this.store_array = response.stores.data || [];
					this.setBatchOptions(response.batches.data || []);
					this.is_catalog_loaded = true;
				}

				this.applyResponse(response.report);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	getBatchOptions(store_id: string)
	{
		return this.rest.getReportByPath('getBatchProfitability', { action: 'list_batches', store_id }).pipe
		(
			catchError((error) =>
			{
				this.showError(error);
				return of({ total: 0, data: [] });
			})
		);
	}

	setBatchOptions(batch_rows: BatchListOption[]): void
	{
		this.batch_option_array = batch_rows.map(row =>
		{
			const provider_part = row.provider_name ? ` - ${row.provider_name}` : '';
			const date_part = row.first_entry_date ? ` (${row.first_entry_date.substring(0, 10)})` : '';
			return { ...row, label_display: `${row.batch}${provider_part}${date_part}` };
		});
	}

	getReportParams(view: PayableView, page: number, limit: number): Record<string, string | number>
	{
		const params: Record<string, string | number> = {
			view,
			page,
			limit,
			timezone_offset: new Date().getTimezoneOffset()
		};

		if (this.store_id !== 'ALL') params['store_id'] = this.store_id;
		if (this.provider_user_id) params['provider_user_id'] = this.provider_user_id;
		if (this.origin !== 'ALL') params['origin'] = this.origin;
		if (this.batch.trim()) params['batch'] = this.batch.trim();
		if (this.age_bucket !== 'ALL') params['age_bucket'] = this.age_bucket;
		if (this.paid_month) params['paid_month'] = this.paid_month;
		if (view === 'PROVIDER') params['sort'] = this.provider_sort;
		if (!this.is_trend_default && this.trend_start) params['trend_start'] = this.trend_start;
		if (!this.is_trend_default && this.trend_end) params['trend_end'] = this.trend_end;

		return params;
	}

	getValidProviderSort(sort: string | null): string
	{
		if (!sort)
		{
			return DEFAULT_PROVIDER_SORT;
		}

		const separator = sort.lastIndexOf('_');
		const field = sort.substring(0, separator);
		const direction = sort.substring(separator + 1);

		return PROVIDER_SORT_FIELDS.includes(field as ProviderSortField) && (direction === 'ASC' || direction === 'DESC')
			? sort
			: DEFAULT_PROVIDER_SORT;
	}

	getSortIndicator(sort: string): Record<ProviderSortField, string>
	{
		const indicator: Record<ProviderSortField, string> = { bills_count: '', balance: '', max_age_days: '' };
		const field = sort.substring(0, sort.lastIndexOf('_')) as ProviderSortField;
		indicator[field] = sort.endsWith('_ASC') ? '▲' : '▼';
		return indicator;
	}

	// Mismo campo invierte la direccion; campo nuevo empieza de mayor a menor
	sortProviders(field: ProviderSortField): void
	{
		const current_field = this.provider_sort.substring(0, this.provider_sort.lastIndexOf('_'));
		const direction = current_field === field && this.provider_sort.endsWith('_DESC') ? 'ASC' : 'DESC';
		this.provider_sort = field + '_' + direction;
		this.searchReport();
	}

	getReport(view: PayableView, page: number, limit: number)
	{
		return this.rest.getReportByPath('getAccountsPayable', this.getReportParams(view, page, limit));
	}

	onStoreChange(): void
	{
		this.subs.sink = this.getBatchOptions(this.store_id).subscribe
		({
			next: (response: any) =>
			{
				this.setBatchOptions(response.data || []);

				if (this.batch && !this.batch_option_array.some(option => option.batch === this.batch))
				{
					this.batch = '';
				}
			},
			error: (error) => this.showError(error)
		});
	}

	onProviderSelected(provider: User | null): void
	{
		this.provider_user_id = provider ? '' + provider.id : '';
		this.provider_name = provider ? provider.name : '';
		this.provider_display = this.provider_name;
	}

	clearProvider(): void
	{
		this.provider_user_id = '';
		this.provider_name = '';
	}

	setAgeBucket(age_bucket: string): void
	{
		this.age_bucket = age_bucket;
		this.searchReport();
	}

	setView(view: PayableView): void
	{
		this.view = view;
		this.searchReport();
	}

	// Desde la vista por proveedor: ver sus facturas
	showProviderBills(provider_row: CPayableProvider): void
	{
		this.provider_user_id = '' + provider_row.provider_user_id;
		this.provider_name = provider_row.provider_name;
		this.view = 'BILL';
		this.searchReport();
	}

	searchReport(): void
	{
		const query_params: Record<string, string | number | null> = {
			view: this.view !== 'PROVIDER' ? this.view : null,
			store_id: this.store_id !== 'ALL' ? this.store_id : null,
			provider_user_id: this.provider_user_id || null,
			origin: this.origin !== 'ALL' ? this.origin : null,
			batch: this.batch.trim() || null,
			age_bucket: this.age_bucket !== 'ALL' ? this.age_bucket : null,
			paid_month: this.paid_month || null,
			sort: this.provider_sort !== DEFAULT_PROVIDER_SORT ? this.provider_sort : null,
			trend_start: !this.is_trend_default ? this.trend_start || null : null,
			trend_end: !this.is_trend_default ? this.trend_end || null : null,
			page: 0
		};

		this.router.navigate([this.path], { queryParams: query_params });
	}

	clearFilters(): void
	{
		this.store_id = 'ALL';
		this.origin = 'ALL';
		this.batch = '';
		this.age_bucket = 'ALL';
		this.paid_month = '';
		this.is_trend_default = true;
		this.clearProvider();
		this.searchReport();
	}

	// Cambiar cualquiera de los dos meses vuelve el rango personalizado
	onTrendRangeChange(): void
	{
		this.is_trend_default = false;
		this.searchReport();
	}

	resetTrendRange(): void
	{
		this.is_trend_default = true;
		this.searchReport();
	}

	showPayment(bill: CPayableBill): void
	{
		this.is_loading = true;

		this.subs.sink = this.rest_bill_info.get(bill.bill_id).subscribe
		({
			next: (bill_info: BillInfo) =>
			{
				this.payment_bill_info_array = [bill_info];
				this.show_payment = true;
				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	// Al registrar el abono se queda en el reporte y lo recarga con los mismos filtros
	onPayment(payment_info: PaymentInfo | null): void
	{
		this.show_payment = false;
		this.payment_bill_info_array = [];

		if (payment_info)
		{
			this.reloadReport();
		}
	}

	reloadReport(): void
	{
		this.is_loading = true;

		this.subs.sink = this.getReport(this.view, this.current_page, this.page_size).subscribe
		({
			next: (response: PayableResponse) => this.applyResponse(response),
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	applyResponse(response: PayableResponse): void
	{
		this.summary = response.summary;
		this.paid_month_info = response.paid_month;
		this.paid_month_label = this.getMonthLabel(response.paid_month.month);
		// El back regresa el rango ya validado (default, recortado a 24 meses o sin meses futuros)
		this.trend_array = response.trend?.months || [];
		this.trend_start = response.trend?.start || '';
		this.trend_end = response.trend?.end || '';
		this.is_trend_default = response.trend ? response.trend.is_default : true;
		this.current_month = response.today ? response.today.substring(0, 7) : '';

		if (!this.paid_month && response.paid_month)
		{
			this.paid_month = response.paid_month.month;
		}

		this.provider = response.provider;
		this.today = response.today;
		this.provider_name = response.provider?.name || (this.provider_user_id ? this.provider_name : '');
		this.provider_display = this.provider_name || ('Proveedor #' + this.provider_user_id);

		const data = response.data || [];
		this.bill_array = response.view === 'BILL' ? data.map((row: PayableBill) => this.getCPayableBill(row)) : [];
		this.provider_array = response.view === 'PROVIDER' ? data.map((row: PayableProvider) => this.getCPayableProvider(row)) : [];
		this.setPages(this.current_page, response.total);
		this.is_loading = false;
	}

	getCPayableBill(row: PayableBill): CPayableBill
	{
		const currency = row.currency_id || 'MXN';

		return {
			...row,
			folio_display: row.folio || '' + row.bill_id,
			purchase_link: row.purchase_id ? '/purchase/edit/' + row.purchase_id : null,
			origin_display: ORIGIN_DISPLAY[row.origin],
			age_display: row.age_days + (row.age_days === 1 ? ' día' : ' días'),
			bucket_badge_class: BUCKET_BADGE[row.age_bucket],
			currency_display: currency !== 'MXN' ? currency : '',
			// Marcada como pagada pero con saldo: no aparece en la pantalla Pagar
			is_paid_status_mismatch: row.paid_status === 'PAID'
		};
	}

	getCPayableProvider(row: PayableProvider): CPayableProvider
	{
		const bucket: AgeBucket = row.max_age_days > 90 ? 'D91_MAS' : row.max_age_days > 30 ? 'D31_90' : 'D0_30';

		return {
			...row,
			pay_link: '/list-provider-bills/' + row.provider_user_id,
			max_age_display: row.max_age_days + (row.max_age_days === 1 ? ' día' : ' días'),
			bucket_badge_class: BUCKET_BADGE[bucket]
		};
	}

	getMonthLabel(month: string): string
	{
		if (!month)
		{
			return '';
		}

		const [year, month_number] = month.split('-').map(value => parseInt(value, 10));
		return new Date(year, month_number - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
	}

	downloadExcel(): void
	{
		this.is_loading = true;

		this.subs.sink = this.getReport(this.view, 0, 20000).subscribe
		({
			next: (response: PayableResponse) =>
			{
				const data = response.data || [];

				if (response.view === 'PROVIDER')
				{
					const headers = ['Proveedor', 'Facturas', 'Saldo', '0 a 30 días', '31 a 90 días', 'Más de 90 días', 'Factura más antigua', 'Días'];
					const rows = data.map((row: PayableProvider) => ({
						'Proveedor': row.provider_name,
						'Facturas': row.bills_count,
						'Saldo': row.balance,
						'0 a 30 días': row.balance_d0_30,
						'31 a 90 días': row.balance_d31_90,
						'Más de 90 días': row.balance_d91_mas,
						'Factura más antigua': row.oldest_bill_date,
						'Días': row.max_age_days
					}));

					ExcelUtils.array2xlsx(rows, `cuentas_por_pagar_proveedores_${response.today}.xlsx`, headers);
				}
				else
				{
					const headers = ['Folio', 'Proveedor', 'Sucursal', 'Origen', 'Compra', 'Fecha', 'Días', 'Antigüedad', 'Moneda', 'Total', 'Pagado', 'Saldo', 'Lotes'];
					const rows = data.map((row: PayableBill) => ({
						'Folio': row.folio || row.bill_id,
						'Proveedor': row.provider_name,
						'Sucursal': row.store_name || '',
						'Origen': ORIGIN_DISPLAY[row.origin],
						'Compra': row.purchase_id || '',
						'Fecha': row.bill_date,
						'Días': row.age_days,
						'Antigüedad': BUCKET_DISPLAY[row.age_bucket],
						'Moneda': row.currency_id || 'MXN',
						'Total': row.total,
						'Pagado': row.amount_paid,
						'Saldo': row.balance,
						'Lotes': row.batches || ''
					}));

					ExcelUtils.array2xlsx(rows, `cuentas_por_pagar_facturas_${response.today}.xlsx`, headers);
				}

				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}
}

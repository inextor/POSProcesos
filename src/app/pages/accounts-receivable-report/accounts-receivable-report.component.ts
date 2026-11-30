import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ParamMap } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Currency_Rate, Order, Store, User } from '../../modules/shared/RestModels';
import { OrderInfo, PaymentInfo } from '../../modules/shared/Models';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { SearchClientsComponent } from '../../components/search-clients/search-clients.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { AddClientPaymentComponent } from '../../components/add-client-payment/add-client-payment.component';
import { ExcelUtils } from '../../classes/ExcelUtils';

type AgingStatus = 'AL_CORRIENTE' | 'VENCIDO' | 'CRITICO';

interface ReceivableRow
{
	order_id: number;
	closed_timestamp: string;
	store_id: number | null;
	store_name: string | null;
	client_user_id: number | null;
	client_name: string | null;
	agent_user_id: number | null;
	agent_name: string | null;
	credit_days: number;
	credit_limit: number;
	currency_id: string | null;
	total: number;
	amount_paid: number;
	balance: number;
	is_installment: boolean;
	sat_serie: string | null;
	sat_folio: string | null;
	due_date: string;
	days_late: number;
	aging_status: AgingStatus;
	batches: string | null;
}

interface CReceivableRow extends ReceivableRow
{
	order_url: string;
	client_url: string | null;
	client_name_display: string;
	agent_name_display: string;
	closed_date_display: string;
	credit_days_display: string;
	days_late_display: string;
	status_display: string;
	status_badge_class: string;
}

interface AgingBucket
{
	amount: number;
	count: number;
}

interface ReceivableSummary
{
	cutoff_days: number;
	total_amount: number;
	total_count: number;
	AL_CORRIENTE: AgingBucket;
	VENCIDO: AgingBucket;
	CRITICO: AgingBucket;
}

interface ClientCredit
{
	id: number;
	name: string;
	credit_limit: number;
	credit_days: number;
	agent_user_id: number | null;
	agent_name: string | null;
	debt: number;
	available_credit: number;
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

interface CollectionEfficiency
{
	scope: 'BATCH' | 'MONTH';
	month: string;
	orders_count: number;
	owed: number;
	collected: number;
	collected_on_time: number;
	carry_over_owed: number;
	carry_over_count: number;
	not_due_balance: number;
	not_due_count: number;
	pct: number | null;
	collected_pct: number | null;
	avg_days_late: number | null;
}

interface ReceivableResponse
{
	today: string;
	summary: ReceivableSummary;
	efficiency: CollectionEfficiency;
	client: ClientCredit | null;
	total: number;
	data: ReceivableRow[];
}

const STATUS_DISPLAY: Record<AgingStatus, string> = {
	AL_CORRIENTE: 'Al corriente',
	VENCIDO: 'Vencido',
	CRITICO: 'Crítico'
};

const STATUS_BADGE: Record<AgingStatus, string> = {
	AL_CORRIENTE: 'badge bg-success',
	VENCIDO: 'badge bg-warning text-dark',
	CRITICO: 'badge bg-danger'
};

interface ClientGroup
{
	key: string;
	client_name: string;
	client_url: string | null;
	balance: number;
	max_days_late: number;
	worst_status: AgingStatus;
	status_display: string;
	status_badge_class: string;
	orders_count_display: string;
	days_late_display: string;
	is_expanded: boolean;
	row_array: CReceivableRow[];
}

const STATUS_SEVERITY: Record<AgingStatus, number> = {
	AL_CORRIENTE: 0,
	VENCIDO: 1,
	CRITICO: 2
};

// El cobrador ve todas sus ventas en una sola pagina para poder agruparlas por cliente
const COLLECTOR_LIMIT = 1000;

const CUTOFF_DAYS_OPTIONS: number[] = [15, 30, 60, 90];
const DEFAULT_CUTOFF_DAYS = 30;

@Component({
	selector: 'app-accounts-receivable-report',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent, PaginationComponent, SearchClientsComponent, ModalComponent, AddClientPaymentComponent],
	templateUrl: './accounts-receivable-report.component.html',
	styleUrl: './accounts-receivable-report.component.css'
})
export class AccountsReceivableReportComponent extends BaseComponent implements OnInit
{
	store_id: string = 'ALL';
	agent_user_id: string = 'ALL';
	client_user_id: string = '';
	client_name: string = '';
	batch: string = '';
	aging_status: string = 'ALL';
	cutoff_days: number = DEFAULT_CUTOFF_DAYS;
	cutoff_days_options: number[] = CUTOFF_DAYS_OPTIONS;
	efficiency_month: string = '';
	client_search: string = '';

	is_collector: boolean = false;
	show_help: boolean = false;
	show_efficiency_detail: boolean = false;
	client_group_array: ClientGroup[] = [];
	expanded_group_keys: Set<string> = new Set<string>();
	is_catalog_loaded: boolean = false;

	store_array: Store[] = [];
	agent_array: User[] = [];
	batch_option_array: CBatchListOption[] = [];

	row_array: CReceivableRow[] = [];
	summary: ReceivableSummary | null = null;
	efficiency: CollectionEfficiency | null = null;
	efficiency_label: string = '';
	overdue_amount: number = 0;
	client_display: string = '';
	client: ClientCredit | null = null;
	today: string = '';

	show_payment: boolean = false;
	payment_order_info_array: OrderInfo[] = [];
	currency_rate_array: Currency_Rate[] = [];

	external_base_url: string = this.rest.getExternalAppUrl();

	rest_order_info: Rest<Order, OrderInfo> = this.rest.initRest<Order, OrderInfo>('order_info');
	rest_currency_rate: RestSimple<Currency_Rate> = this.rest.initRestSimple<Currency_Rate>('currency_rate');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_user: RestSimple<User> = this.rest.initRestSimple<User>('user');

	ngOnInit(): void
	{
		// Sin permiso de reportes es cobrador; el back tambien lo restringe a sus clientes
		this.is_collector = !this.rest.user_permission?.reports;
		this.setTitle(this.is_collector ? 'Mi Cobranza' : 'Cuentas por Cobrar');
		this.path = '/accounts-receivable-report';
		this.is_loading = true;

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map: ParamMap) =>
			{
				this.is_loading = true;
				this.store_id = param_map.get('store_id') || 'ALL';
				this.agent_user_id = param_map.get('agent_user_id') || 'ALL';
				this.client_user_id = param_map.get('client_user_id') || '';
				this.batch = param_map.get('batch') || '';
				this.aging_status = param_map.get('aging_status') || 'ALL';
				const cutoff_days = parseInt(param_map.get('cutoff_days') || '', 10);
				this.cutoff_days = CUTOFF_DAYS_OPTIONS.includes(cutoff_days) ? cutoff_days : DEFAULT_CUTOFF_DAYS;
				this.efficiency_month = param_map.get('efficiency_month') || '';
				this.client_search = param_map.get('client_search') || '';
				this.current_page = parseInt(param_map.get('page') || '0', 10) || 0;

				// Los catalogos se cargan una sola vez; en las siguientes navegaciones solo se pide el reporte
				const empty_list = of({ total: 0, data: [] as any[] });
				const load_catalogs = !this.is_catalog_loaded;
				const load_admin_catalogs = load_catalogs && !this.is_collector;

				return forkJoin
				({
					stores: load_admin_catalogs ? this.rest_store.search({ eq: { status: 'ACTIVE' }, limit: 999999, sort_order: ['name_ASC'] }) : empty_list,
					agents: load_admin_catalogs ? this.rest_user.search({ eq: { status: 'ACTIVE', type: 'USER' }, search_extra: { 'user_permission.is_provider': 0 }, limit: 999999, sort_order: ['name_ASC'] }) : empty_list,
					batches: load_catalogs ? this.getBatchOptions(this.store_id) : empty_list,
					currency_rates: load_catalogs ? this.rest_currency_rate.search({ limit: 999999 }) : empty_list,
					report: this.getCurrentReport()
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
					this.agent_array = response.agents.data || [];
					this.setBatchOptions(response.batches.data || []);
					this.currency_rate_array = response.currency_rates.data || [];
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

	getReportParams(page: number, limit: number): Record<string, string | number>
	{
		const params: Record<string, string | number> = {
			page,
			limit,
			timezone_offset: new Date().getTimezoneOffset()
		};

		if (this.store_id !== 'ALL') params['store_id'] = this.store_id;
		if (this.agent_user_id !== 'ALL') params['agent_user_id'] = this.agent_user_id;
		if (this.client_user_id) params['client_user_id'] = this.client_user_id;
		if (this.batch.trim()) params['batch'] = this.batch.trim();
		if (this.aging_status !== 'ALL') params['aging_status'] = this.aging_status;
		params['cutoff_days'] = this.cutoff_days;
		if (this.efficiency_month) params['efficiency_month'] = this.efficiency_month;
		if (this.client_search.trim()) params['client_search'] = this.client_search.trim();

		return params;
	}

	getReport(page: number, limit: number)
	{
		return this.rest.getReportByPath('getAccountsReceivable', this.getReportParams(page, limit));
	}

	getCurrentReport()
	{
		return this.is_collector
			? this.getReport(0, COLLECTOR_LIMIT)
			: this.getReport(this.current_page, this.page_size);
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

	setBatchOptions(batch_rows: BatchListOption[]): void
	{
		this.batch_option_array = batch_rows.map(row =>
		{
			const provider_part = row.provider_name ? ` - ${row.provider_name}` : '';
			const date_part = row.first_entry_date ? ` (${row.first_entry_date.substring(0, 10)})` : '';
			return { ...row, label_display: `${row.batch}${provider_part}${date_part}` };
		});
	}

	onClientSelected(client: User | null): void
	{
		this.client_user_id = client ? '' + client.id : '';
		this.client_name = client ? client.name : '';
		this.client_display = this.client_name;
	}

	clearClient(): void
	{
		this.client_user_id = '';
		this.client_name = '';
	}

	setAgingStatus(aging_status: string): void
	{
		this.aging_status = aging_status;
		this.searchReport();
	}

	searchReport(): void
	{
		const query_params: Record<string, string | number | null> = {
			store_id: this.store_id !== 'ALL' ? this.store_id : null,
			agent_user_id: this.agent_user_id !== 'ALL' ? this.agent_user_id : null,
			client_user_id: this.client_user_id || null,
			batch: this.batch.trim() || null,
			aging_status: this.aging_status !== 'ALL' ? this.aging_status : null,
			cutoff_days: this.cutoff_days !== DEFAULT_CUTOFF_DAYS ? this.cutoff_days : null,
			efficiency_month: this.efficiency_month || null,
			client_search: this.client_search.trim() || null,
			page: 0
		};

		this.router.navigate([this.path], { queryParams: query_params });
	}

	clearFilters(): void
	{
		this.store_id = 'ALL';
		this.agent_user_id = 'ALL';
		this.batch = '';
		this.aging_status = 'ALL';
		this.cutoff_days = DEFAULT_CUTOFF_DAYS;
		this.efficiency_month = '';
		this.client_search = '';
		this.clearClient();
		this.searchReport();
	}

	getCReceivableRow(row: ReceivableRow): CReceivableRow
	{
		return {
			...row,
			order_url: `${this.external_base_url}/#/view-order/${row.order_id}`,
			client_url: row.client_user_id ? `${this.external_base_url}/#/view-client/${row.client_user_id}` : null,
			client_name_display: row.client_name || 'Sin cliente',
			agent_name_display: row.agent_name || 'Sin asignar',
			closed_date_display: this.getLocalDate(row.closed_timestamp),
			credit_days_display: row.is_installment ? 'Plazos' : '' + row.credit_days,
			days_late_display: row.days_late > 0 ? row.days_late + ' días' : 'Al corriente',
			status_display: STATUS_DISPLAY[row.aging_status],
			status_badge_class: STATUS_BADGE[row.aging_status]
		};
	}

	showPayment(row: CReceivableRow): void
	{
		this.is_loading = true;

		this.subs.sink = this.rest_order_info.get(row.order_id).subscribe
		({
			next: (order_info: OrderInfo) =>
			{
				this.payment_order_info_array = [order_info];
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
		this.payment_order_info_array = [];

		if (payment_info)
		{
			this.reloadReport();
		}
	}

	reloadReport(): void
	{
		this.is_loading = true;

		this.subs.sink = this.getCurrentReport().subscribe
		({
			next: (response: ReceivableResponse) => this.applyResponse(response),
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	applyResponse(response: ReceivableResponse): void
	{
		this.summary = response.summary;
		this.overdue_amount = response.summary.VENCIDO.amount + response.summary.CRITICO.amount;
		this.efficiency = response.efficiency;
		this.efficiency_label = this.getEfficiencyLabel(response.efficiency);

		if (!this.efficiency_month && response.efficiency)
		{
			this.efficiency_month = response.efficiency.month;
		}

		this.client = response.client;
		this.today = response.today;
		this.client_name = response.client?.name || (this.client_user_id ? this.client_name : '');
		this.client_display = this.client_name || ('Cliente #' + this.client_user_id);
		this.row_array = (response.data || []).map(row => this.getCReceivableRow(row));
		this.client_group_array = this.is_collector ? this.getClientGroups(this.row_array) : [];
		this.setPages(this.current_page, response.total);
		this.is_loading = false;
	}

	// Agrupa por cliente, el mas atrasado primero (las filas ya vienen ordenadas por dias de atraso)
	getClientGroups(row_array: CReceivableRow[]): ClientGroup[]
	{
		const group_map = new Map<string, ClientGroup>();

		for (const row of row_array)
		{
			const key = row.client_user_id ? 'C' + row.client_user_id : 'N' + (row.client_name || '');
			let group = group_map.get(key);

			if (!group)
			{
				group = {
					key,
					client_name: row.client_name || 'Sin cliente',
					client_url: row.client_url,
					balance: 0,
					max_days_late: row.days_late,
					worst_status: row.aging_status,
					status_display: row.status_display,
					status_badge_class: row.status_badge_class,
					orders_count_display: '',
					days_late_display: '',
					is_expanded: this.expanded_group_keys.has(key),
					row_array: []
				};
				group_map.set(key, group);
			}

			group.balance += row.balance;
			group.row_array.push(row);

			if (row.days_late > group.max_days_late)
			{
				group.max_days_late = row.days_late;
			}

			if (STATUS_SEVERITY[row.aging_status] > STATUS_SEVERITY[group.worst_status])
			{
				group.worst_status = row.aging_status;
				group.status_display = row.status_display;
				group.status_badge_class = row.status_badge_class;
			}
		}

		const group_array = Array.from(group_map.values());

		for (const group of group_array)
		{
			const orders_count = group.row_array.length;
			group.orders_count_display = orders_count + (orders_count === 1 ? ' venta' : ' ventas');
			group.days_late_display = group.max_days_late > 0 ? ' · ' + group.max_days_late + ' días de atraso' : '';
		}

		return group_array;
	}

	toggleGroup(group: ClientGroup): void
	{
		// El set conserva lo desplegado cuando el reporte se recarga despues de un abono
		group.is_expanded = !group.is_expanded;

		if (group.is_expanded)
		{
			this.expanded_group_keys.add(group.key);
		}
		else
		{
			this.expanded_group_keys.delete(group.key);
		}
	}

	getEfficiencyLabel(efficiency: CollectionEfficiency | null): string
	{
		if (!efficiency)
		{
			return '';
		}

		if (efficiency.scope === 'BATCH')
		{
			return 'del lote';
		}

		const [year, month] = efficiency.month.split('-').map(value => parseInt(value, 10));
		return new Date(year, month - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
	}

	downloadExcel(): void
	{
		this.is_loading = true;

		this.subs.sink = this.getReport(0, 20000).subscribe
		({
			next: (response: ReceivableResponse) =>
			{
				const headers = [
					'Folio',
					'Cliente',
					'Agente',
					'Sucursal',
					'Fecha venta',
					'Días crédito',
					'Vencimiento',
					'Días atraso',
					'Total',
					'Pagado',
					'Saldo',
					'Estatus',
					'Lotes'
				];

				const rows = (response.data || []).map(row => ({
					'Folio': row.order_id,
					'Cliente': row.client_name || '',
					'Agente': row.agent_name || '',
					'Sucursal': row.store_name || '',
					'Fecha venta': this.getLocalDate(row.closed_timestamp),
					'Días crédito': row.is_installment ? 'Plazos' : row.credit_days,
					'Vencimiento': row.due_date,
					'Días atraso': Math.max(0, row.days_late),
					'Total': row.total,
					'Pagado': row.amount_paid,
					'Saldo': row.balance,
					'Estatus': STATUS_DISPLAY[row.aging_status],
					'Lotes': row.batches || ''
				}));

				ExcelUtils.array2xlsx(rows, `cuentas_por_cobrar_${response.today}.xlsx`, headers);
				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	// closed_timestamp viene en UTC
	getLocalDate(utc_timestamp: string): string
	{
		if (!utc_timestamp)
		{
			return '';
		}

		const date = new Date(utc_timestamp.replace(' ', 'T') + 'Z');
		const month = ('' + (date.getMonth() + 1)).padStart(2, '0');
		const day = ('' + date.getDate()).padStart(2, '0');
		return `${date.getFullYear()}-${month}-${day}`;
	}
}

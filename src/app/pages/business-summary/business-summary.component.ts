import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ParamMap, RouterModule } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Store } from '../../modules/shared/RestModels';
import { RestSimple } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';

interface SummaryTotals
{
	net_sales: number;
	orders_count: number;
	average_ticket: number;
	previous_net_sales: number;
	previous_orders_count: number;
	previous_average_ticket: number;
	cost_of_sold: number;
	sales_without_cost: number;
	net_sales_before_tax: number;
	gross_profit: number;
	gross_margin_pct: number | null;
	collected: number;
	paid_to_providers: number;
	cash_expenses: number;
	returns_coupon: number;
	returns_money: number;
	returns_count: number;
	receivable_total: number;
	receivable_overdue: number;
	payable_total: number;
}

interface SalesByDate
{
	date: string;
	orders_count: number;
	net_sales: number;
}

interface SalesByStore
{
	store_id: number | null;
	store_name: string | null;
	orders_count: number;
	net_sales: number;
}

interface AgingBucket
{
	amount: number;
	count: number;
}

interface AgingSummary
{
	total_amount: number;
	total_count: number;
	buckets: Record<string, AgingBucket>;
}

interface CashFlowMonth
{
	month: string;
	collected: number;
	paid: number;
	expenses: number;
	net: number;
}

interface InvoicedMonth
{
	month: string;
	amount: number;
}

interface TopClient
{
	client_user_id: number | null;
	client_name: string | null;
	rfc: string | null;
	orders_count: number;
	amount: number;
}

interface TopProvider
{
	provider_user_id: number | null;
	provider_name: string | null;
	bills_count: number;
	amount: number;
}

interface TopClaveSat
{
	clave_sat: string;
	sample_item_name: string | null;
	items_count: number;
	amount: number;
}

interface ProductionArea
{
	production_area_id: number | null;
	name: string;
	store_name: string | null;
	sales: number;
	cost_of_sold: number;
	payment: number;
	workers_count: number;
	produced_qty: number;
	production_merma_qty: number;
	production_merma_cost: number;
	store_merma_qty: number;
	store_merma_cost: number;
	merma_cost: number;
	margin: number;
	margin_pct: number | null;
	production_merma_pct: number | null;
}

interface ProductionSummary
{
	areas: ProductionArea[];
	totals: ProductionArea;
}

interface ProductionRow
{
	key: string;
	name: string;
	detail: string;
	sales: number;
	cost_of_sold: number;
	payment: number;
	payment_detail: string;
	merma_cost: number;
	merma_detail: string;
	margin: number;
	margin_pct_display: string;
	margin_class: string;
}

interface TopList<T>
{
	total: number;
	data: T[];
	walk_in_amount?: number;
	walk_in_orders_count?: number;
}

interface BusinessSummaryResponse
{
	today: string;
	granularity: 'DAY' | 'MONTH';
	summary: SummaryTotals;
	sales_by_date: SalesByDate[];
	sales_by_store: SalesByStore[];
	payment_mix: Record<string, number>;
	receivable: AgingSummary;
	payable: AgingSummary;
	cash_flow: CashFlowMonth[];
	invoiced: InvoicedMonth[];
	top_clients: TopList<TopClient>;
	top_providers: TopList<TopProvider>;
	top_clave_sat: TopList<TopClaveSat>;
	production: ProductionSummary | null;
}

interface KpiCard
{
	label: string;
	value: number;
	is_money: boolean;
	detail: string;
	change_display: string;
	change_class: string;
	link: string | null;
	link_query_params: Record<string, string> | null;
	help: string;
	is_help_open: boolean;
}

interface ColumnBar
{
	key: string;
	label: string;
	show_label: boolean;
	value: number;
	height_pct: number;
	value_label: string;
	show_value: boolean;
	tooltip_title: string;
	tooltip_detail: string;
}

interface ChartTick
{
	key: string;
	label: string;
	bottom_pct: number;
}

interface ChartScale
{
	max: number;
	tick_array: ChartTick[];
}

interface GroupedColumn
{
	key: string;
	label: string;
	collected: number;
	paid: number;
	expenses: number;
	net: number;
	collected_height_pct: number;
	paid_height_pct: number;
	collected_display: string;
	paid_display: string;
	net_display: string;
	net_class: string;
}

interface DonutSlice
{
	key: string;
	label: string;
	amount: number;
	share_display: string;
	color: string;
	dash_array: string;
	dash_offset: number;
	title: string;
}

interface HorizontalBar
{
	key: string;
	label: string;
	value: number;
	count_display: string;
	width_pct: number;
	share_display: string;
	title: string;
	link: string | null;
	link_query_params: Record<string, string> | null;
}

interface TopRow
{
	key: string;
	name: string;
	detail: string;
	href: string | null;
	router_link: string | null;
	amount: number;
	share_display: string;
}

const MONTH_NAMES: string[] = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const RECEIVABLE_BUCKETS: { key: string, label: string }[] = [
	{ key: 'D0_30', label: '0 a 30 días' },
	{ key: 'D31_60', label: '31 a 60 días' },
	{ key: 'D61_90', label: '61 a 90 días' },
	{ key: 'D91_MAS', label: 'Más de 90 días' }
];

const PAYABLE_BUCKETS: { key: string, label: string }[] = [
	{ key: 'D0_30', label: '0 a 30 días' },
	{ key: 'D31_90', label: '31 a 90 días' },
	{ key: 'D91_MAS', label: 'Más de 90 días' }
];

// Paleta categorica validada (orden fijo); preferences.charts_colors la reemplaza desde el primer color
const DEFAULT_CHART_COLORS: string[] = ['#257de0', '#f47230', '#00b894', '#f2a600'];

// Pendiente va en gris: no es una forma de pago
const PENDING_COLOR = '#b8c0c8';

// slot = posicion en la paleta de graficas
const PAYMENT_MIX_SLICES: { key: string, label: string, slot: number }[] = [
	{ key: 'CASH', label: 'Efectivo', slot: 0 },
	{ key: 'CARD', label: 'Tarjeta', slot: 1 },
	{ key: 'TRANSFER', label: 'Transferencia', slot: 2 },
	{ key: 'OTHER', label: 'Otros', slot: 3 },
	{ key: 'PENDING', label: 'Pendiente de cobro', slot: -1 }
];

// Circunferencia del circulo de la dona (r = 40 en un viewBox de 100)
const DONUT_CIRCUMFERENCE = 2 * Math.PI * 40;

const PERIOD_OPTIONS: { value: string, label: string }[] = [
	{ value: 'THIS_MONTH', label: 'Este mes' },
	{ value: 'LAST_MONTH', label: 'Mes anterior' },
	{ value: 'LAST_30_DAYS', label: 'Últimos 30 días' },
	{ value: 'THIS_YEAR', label: 'Este año' },
	{ value: 'CUSTOM', label: 'Personalizado' }
];

@Component({
	selector: 'app-business-summary',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './business-summary.component.html',
	styleUrl: './business-summary.component.css'
})
export class BusinessSummaryComponent extends BaseComponent implements OnInit
{
	store_id: string = 'ALL';
	period: string = 'THIS_MONTH';
	start_date: string = '';
	end_date: string = '';
	period_option_array = PERIOD_OPTIONS;

	store_array: Store[] = [];
	is_catalog_loaded: boolean = false;
	has_report: boolean = false;
	has_access: boolean = true;

	kpi_card_array: KpiCard[] = [];
	sales_column_array: ColumnBar[] = [];
	sales_scale: ChartScale = { max: 0, tick_array: [] };
	cash_flow_scale: ChartScale = { max: 0, tick_array: [] };
	invoiced_scale: ChartScale = { max: 0, tick_array: [] };
	sales_chart_title: string = '';
	store_bar_array: HorizontalBar[] = [];
	payment_slice_array: DonutSlice[] = [];
	payment_mix_total: number = 0;
	receivable_bar_array: HorizontalBar[] = [];
	payable_bar_array: HorizontalBar[] = [];
	receivable_total: number = 0;
	payable_total: number = 0;
	cash_flow_column_array: GroupedColumn[] = [];
	cash_flow_collected_total: number = 0;
	cash_flow_paid_total: number = 0;
	cash_flow_expenses_total: number = 0;
	cash_flow_net_total: number = 0;
	cash_flow_net_class: string = '';
	invoiced_column_array: ColumnBar[] = [];
	invoiced_total: number = 0;
	top_client_array: TopRow[] = [];
	top_provider_array: TopRow[] = [];
	top_clave_sat_array: TopRow[] = [];
	sales_without_cost: number = 0;
	returns_coupon: number = 0;
	returns_money: number = 0;
	returns_count: number = 0;
	is_store_filtered: boolean = false;
	walk_in_display: string = '';

	// Con que se comparan las tarjetas; depende del periodo elegido
	comparison_label: string = 'mismo periodo del mes anterior';

	// null = el negocio no tiene areas de produccion: la seccion no se muestra
	has_production: boolean = false;
	production_sales_bar_array: HorizontalBar[] = [];
	production_payment_bar_array: HorizontalBar[] = [];
	production_merma_bar_array: HorizontalBar[] = [];
	production_row_array: ProductionRow[] = [];
	production_total_row: ProductionRow | null = null;

	external_base_url: string = this.rest.getExternalAppUrl();

	chart_color_array: string[] = this.getChartColors(this.rest.preferences?.charts_colors);
	series_1_color: string = this.chart_color_array[0];
	series_2_color: string = this.chart_color_array[1];
	series_3_color: string = this.chart_color_array[2];

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');

	ngOnInit(): void
	{
		this.setTitle('Resumen del Negocio');
		this.path = '/business-summary';

		this.has_access = !!this.rest.user_permission?.reports;

		if (!this.has_access)
		{
			return;
		}

		this.is_loading = true;

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map: ParamMap) =>
			{
				this.is_loading = true;
				this.store_id = param_map.get('store_id') || 'ALL';
				this.period = param_map.get('period') || 'THIS_MONTH';

				const start_date = param_map.get('start_date');
				const end_date = param_map.get('end_date');

				if (this.period === 'CUSTOM' && start_date && end_date)
				{
					this.start_date = start_date;
					this.end_date = end_date;
				}
				else
				{
					if (this.period === 'CUSTOM')
					{
						this.period = 'THIS_MONTH';
					}

					this.setPeriodDates(this.period);
				}

				const empty_list = of({ total: 0, data: [] as Store[] });

				return forkJoin
				({
					stores: this.is_catalog_loaded ? empty_list : this.rest_store.search({ eq: { status: 'ACTIVE' }, limit: 999999, sort_order: ['name_ASC'] }),
					report: this.rest.getReportByPath('getBusinessSummary', this.getReportParams())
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
					this.is_catalog_loaded = true;
				}

				this.applyResponse(response.report as BusinessSummaryResponse);
				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	getReportParams(): Record<string, string | number | Date | null>
	{
		const previous_range = this.getPreviousRange();

		return {
			start_timestamp: this.getDateFromInput(this.start_date, false),
			end_timestamp: this.getDateFromInput(this.end_date, true),
			previous_start_timestamp: previous_range ? previous_range.start : null,
			previous_end_timestamp: previous_range ? previous_range.end : null,
			store_id: this.store_id !== 'ALL' ? this.store_id : null,
			hades: this.rest.has_hades ? 1 : null,
			timezone_offset: new Date().getTimezoneOffset()
		};
	}

	// Periodo de comparacion: mes contra el mismo tramo del mes anterior, ano contra el ano anterior.
	// null = el back usa la misma duracion inmediatamente antes (ultimos 30 dias y personalizado).
	getPreviousRange(): { start: Date, end: Date } | null
	{
		const start = this.getDateFromInput(this.start_date, false);
		const end = this.getDateFromInput(this.end_date, true);

		if (this.period === 'THIS_MONTH' || this.period === 'LAST_MONTH')
		{
			const previous_start = new Date(start.getFullYear(), start.getMonth() - 1, 1, 0, 0, 0);
			const previous_month_last_day = new Date(start.getFullYear(), start.getMonth(), 0).getDate();
			const end_day = this.period === 'LAST_MONTH' ? previous_month_last_day : Math.min(end.getDate(), previous_month_last_day);

			this.comparison_label = this.period === 'LAST_MONTH' ? 'el mes anterior' : 'mismo periodo del mes anterior';

			return {
				start: previous_start,
				end: new Date(start.getFullYear(), start.getMonth() - 1, end_day, 23, 59, 59)
			};
		}

		if (this.period === 'THIS_YEAR')
		{
			this.comparison_label = 'mismo periodo del año anterior';

			return {
				start: new Date(start.getFullYear() - 1, start.getMonth(), start.getDate(), 0, 0, 0),
				end: new Date(end.getFullYear() - 1, end.getMonth(), end.getDate(), 23, 59, 59)
			};
		}

		this.comparison_label = 'periodo anterior de igual duración';
		return null;
	}

	// Date (no string local) para que _getParams lo mande en UTC
	getDateFromInput(value: string, is_end_of_day: boolean): Date
	{
		const [year, month, day] = value.split('-').map(part => parseInt(part, 10));

		return is_end_of_day
			? new Date(year, month - 1, day, 23, 59, 59)
			: new Date(year, month - 1, day, 0, 0, 0);
	}

	getInputDate(date: Date): string
	{
		const pad = (value: number) => ('' + value).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	}

	setPeriodDates(period: string): void
	{
		const today = new Date();
		let start = new Date(today.getFullYear(), today.getMonth(), 1);
		let end = today;

		if (period === 'LAST_MONTH')
		{
			start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
			end = new Date(today.getFullYear(), today.getMonth(), 0);
		}
		else if (period === 'LAST_30_DAYS')
		{
			start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
		}
		else if (period === 'THIS_YEAR')
		{
			start = new Date(today.getFullYear(), 0, 1);
		}

		this.start_date = this.getInputDate(start);
		this.end_date = this.getInputDate(end);
	}

	onPeriodChange(): void
	{
		if (this.period !== 'CUSTOM')
		{
			this.setPeriodDates(this.period);
		}
	}

	onDateInputChange(): void
	{
		this.period = 'CUSTOM';
	}

	searchReport(): void
	{
		if (!this.start_date || !this.end_date)
		{
			this.showWarning('Selecciona la fecha inicial y la fecha final.');
			return;
		}

		if (this.start_date > this.end_date)
		{
			this.showWarning('La fecha inicial no puede ser mayor a la fecha final.');
			return;
		}

		const is_custom = this.period === 'CUSTOM';

		this.router.navigate([this.path], {
			queryParams: {
				period: this.period,
				start_date: is_custom ? this.start_date : null,
				end_date: is_custom ? this.end_date : null,
				store_id: this.store_id !== 'ALL' ? this.store_id : null
			}
		});
	}

	applyResponse(response: BusinessSummaryResponse): void
	{
		const summary = response.summary;

		this.has_report = true;
		this.is_store_filtered = this.store_id !== 'ALL';
		this.sales_without_cost = summary.sales_without_cost;
		this.returns_coupon = summary.returns_coupon || 0;
		this.returns_money = summary.returns_money || 0;
		this.returns_count = summary.returns_count || 0;
		this.kpi_card_array = this.getKpiCards(summary);

		this.sales_chart_title = response.granularity === 'MONTH' ? 'Ventas por mes' : 'Ventas por día';
		this.sales_column_array = this.getSalesColumns(response.sales_by_date, response.granularity);
		this.store_bar_array = this.getStoreBars(response.sales_by_store, summary.net_sales);
		this.setPaymentMix(response.payment_mix || {});

		this.receivable_total = response.receivable.total_amount;
		this.receivable_bar_array = this.getAgingBars(response.receivable, RECEIVABLE_BUCKETS, 'orden', 'órdenes', null);
		this.payable_total = response.payable.total_amount;
		this.payable_bar_array = this.getAgingBars(response.payable, PAYABLE_BUCKETS, 'deuda', 'deudas', '/accounts-payable-report');

		this.setCashFlow(response.cash_flow);
		this.setInvoiced(response.invoiced);
		this.setProduction(response.production);

		const walk_in_amount = response.top_clients.walk_in_amount || 0;
		const walk_in_orders_count = response.top_clients.walk_in_orders_count || 0;

		this.walk_in_display = walk_in_amount > 0
			? 'Venta de mostrador (sin cliente): $' + this.formatMoney(walk_in_amount) + ' en ' + walk_in_orders_count + ' tickets, ' + this.getShareDisplay(walk_in_amount, response.top_clients.total) + ' del total.'
			: '';

		this.top_client_array = response.top_clients.data.map((client, index) => ({
			key: 'client-' + (client.client_user_id ?? 'none') + '-' + index,
			name: client.client_user_id ? (client.client_name || 'Cliente ' + client.client_user_id) : 'Sin cliente (mostrador)',
			detail: (client.client_user_id && client.rfc) ? client.rfc : client.orders_count + ' ' + (client.orders_count === 1 ? 'venta' : 'ventas'),
			href: client.client_user_id ? `${this.external_base_url}/#/view-client/${client.client_user_id}` : null,
			router_link: null,
			amount: client.amount,
			share_display: this.getShareDisplay(client.amount, response.top_clients.total)
		}));

		this.top_provider_array = response.top_providers.data.map((provider, index) => ({
			key: 'provider-' + (provider.provider_user_id ?? 'none') + '-' + index,
			name: provider.provider_name || 'Sin proveedor',
			detail: provider.bills_count + ' ' + (provider.bills_count === 1 ? 'deuda' : 'deudas'),
			href: null,
			router_link: provider.provider_user_id ? `/list-provider-bills/${provider.provider_user_id}` : null,
			amount: provider.amount,
			share_display: this.getShareDisplay(provider.amount, response.top_providers.total)
		}));

		this.top_clave_sat_array = response.top_clave_sat.data.map((clave, index) => ({
			key: 'clave-' + clave.clave_sat + '-' + index,
			name: clave.clave_sat === 'SIN_CLAVE' ? 'Sin clave SAT' : clave.clave_sat,
			detail: (clave.sample_item_name || '') + (clave.items_count > 1 ? ' y ' + (clave.items_count - 1) + ' más' : ''),
			href: null,
			router_link: null,
			amount: clave.amount,
			share_display: this.getShareDisplay(clave.amount, response.top_clave_sat.total)
		}));
	}

	getKpiCards(summary: SummaryTotals): KpiCard[]
	{
		const sales_change = this.getChange(summary.net_sales, summary.previous_net_sales);
		const orders_change = this.getChange(summary.orders_count, summary.previous_orders_count);
		const ticket_change = this.getChange(summary.average_ticket, summary.previous_average_ticket);
		const net_flow = summary.collected - summary.paid_to_providers;
		const margin_detail = summary.gross_margin_pct === null
			? 'Sin ventas en el periodo'
			: 'Margen ' + summary.gross_margin_pct.toFixed(1) + '% (estimado)';

		const gross_profit_help = 'Ventas sin impuestos $' + this.formatMoney(summary.net_sales_before_tax)
			+ ' − costo de lo vendido $' + this.formatMoney(summary.cost_of_sold)
			+ '. Se quita el IVA/IEPS porque no es dinero del negocio y el costo no los incluye.'
			+ ' El costo es lo vendido × el costo promedio de compra del artículo en ese mes (o la última compra anterior; sin compras, su costo de referencia).'
			+ ' No resta nómina, pago a productores, renta ni otros gastos: es lo que queda para cubrirlos.';
		const previous_detail = 'Comparado con ' + this.comparison_label;

		return [
			{ label: 'Ventas', value: summary.net_sales, is_money: true, detail: 'Antes $' + this.formatMoney(summary.previous_net_sales), change_display: sales_change.display, change_class: sales_change.css_class, link: null, link_query_params: null, help: 'Total cobrado al cliente en las ventas cerradas del periodo, menos descuentos e incluyendo impuestos. ' + previous_detail + '.', is_help_open: false },
			{ label: 'Tickets', value: summary.orders_count, is_money: false, detail: 'Antes ' + summary.previous_orders_count, change_display: orders_change.display, change_class: orders_change.css_class, link: null, link_query_params: null, help: 'Número de ventas cerradas en el periodo. ' + previous_detail + '.', is_help_open: false },
			{ label: 'Ticket promedio', value: summary.average_ticket, is_money: true, detail: 'Antes $' + this.formatMoney(summary.previous_average_ticket), change_display: ticket_change.display, change_class: ticket_change.css_class, link: null, link_query_params: null, help: 'Ventas entre número de tickets: cuánto gasta en promedio cada cliente por compra. ' + previous_detail + '.', is_help_open: false },
			{ label: 'Utilidad bruta', value: summary.gross_profit, is_money: true, detail: margin_detail, change_display: '', change_class: '', link: null, link_query_params: null, help: gross_profit_help, is_help_open: false },
			{ label: 'Cobrado a clientes', value: summary.collected, is_money: true, detail: 'Pagado a proveedores $' + this.formatMoney(summary.paid_to_providers) + ' · Gastos y retiros de caja $' + this.formatMoney(summary.cash_expenses), change_display: 'Neto $' + this.formatMoney(net_flow), change_class: net_flow < 0 ? 'text-danger' : 'text-success', link: null, link_query_params: null, help: 'Dinero que realmente entró por pagos de clientes en el periodo, contra lo que se pagó a deudas de proveedor. No es lo mismo que ventas: incluye abonos de ventas anteriores y no cuenta lo vendido a crédito, ni cupones, ni pagos cancelados. Los gastos y retiros de caja (nómina, luz, retiros de efectivo) se muestran aparte y no se restan del neto.', is_help_open: false },
			{ label: 'Por cobrar', value: summary.receivable_total, is_money: true, detail: 'Más de 30 días $' + this.formatMoney(summary.receivable_overdue), change_display: '', change_class: '', link: '/accounts-receivable-report', link_query_params: this.getStoreQueryParams(), help: 'Saldo pendiente de las ventas a crédito al día de hoy (no depende del periodo).', is_help_open: false },
			{ label: 'Por pagar', value: summary.payable_total, is_money: true, detail: 'Saldo con proveedores hoy', change_display: '', change_class: '', link: '/accounts-payable-report', link_query_params: this.getStoreQueryParams(), help: 'Saldo pendiente con proveedores al día de hoy (no depende del periodo).', is_help_open: false }
		];
	}

	toggleHelp(kpi: KpiCard, event: Event): void
	{
		// La tarjeta puede ser un enlace: que el clic no navegue
		event.preventDefault();
		event.stopPropagation();
		kpi.is_help_open = !kpi.is_help_open;
	}

	getChange(current: number, previous: number): { display: string, css_class: string }
	{
		if (!previous)
		{
			return { display: current ? 'Sin datos para comparar' : '', css_class: 'text-secondary' };
		}

		const change_pct = (current - previous) / previous * 100;
		const arrow = change_pct >= 0 ? '▲' : '▼';

		return {
			display: arrow + ' ' + Math.abs(change_pct).toFixed(1) + '% vs ' + this.comparison_label,
			css_class: change_pct >= 0 ? 'text-success' : 'text-danger'
		};
	}

	getSalesColumns(rows: SalesByDate[], granularity: 'DAY' | 'MONTH'): ColumnBar[]
	{
		const sales_by_key = new Map<string, SalesByDate>();

		rows.forEach(row => sales_by_key.set(row.date, row));

		const key_array = granularity === 'MONTH'
			? this.getMonthKeys(this.start_date, this.end_date)
			: this.getDayKeys(this.start_date, this.end_date);

		this.sales_scale = this.getScale(Math.max(0, ...rows.map(row => row.net_sales)));
		const label_step = Math.max(1, Math.ceil(key_array.length / 12));
		// Con pocas barras cabe la cifra encima de cada una
		const show_values = key_array.length <= 16;

		return key_array.map((key, index) =>
		{
			const row = sales_by_key.get(key);
			const value = row ? row.net_sales : 0;
			const orders_count = row ? row.orders_count : 0;
			const label = granularity === 'MONTH' ? this.getMonthLabel(key) : key.substring(8, 10) + '/' + key.substring(5, 7);

			return {
				key,
				label,
				show_label: index % label_step === 0,
				value,
				height_pct: this.getPct(value, this.sales_scale.max),
				value_label: value > 0 ? this.formatShort(value) : '',
				show_value: show_values,
				tooltip_title: label + ': $' + this.formatMoney(value),
				tooltip_detail: orders_count + ' tickets'
			};
		});
	}

	getDayKeys(start_date: string, end_date: string): string[]
	{
		const key_array: string[] = [];
		const cursor = this.getDateFromInput(start_date, false);
		const end = this.getDateFromInput(end_date, false);

		while (cursor <= end)
		{
			key_array.push(this.getInputDate(cursor));
			cursor.setDate(cursor.getDate() + 1);
		}

		return key_array;
	}

	getMonthKeys(start_date: string, end_date: string): string[]
	{
		const key_array: string[] = [];
		const start = this.getDateFromInput(start_date, false);
		const end = this.getDateFromInput(end_date, false);
		const cursor = new Date(start.getFullYear(), start.getMonth(), 1);

		while (cursor <= end)
		{
			key_array.push(this.getInputDate(cursor).substring(0, 7));
			cursor.setMonth(cursor.getMonth() + 1);
		}

		return key_array;
	}

	getMonthLabel(month_key: string): string
	{
		const month_index = parseInt(month_key.substring(5, 7), 10) - 1;
		return MONTH_NAMES[month_index] + ' ' + month_key.substring(2, 4);
	}

	getStoreBars(rows: SalesByStore[], total: number): HorizontalBar[]
	{
		const max_value = Math.max(0, ...rows.map(row => row.net_sales));

		return rows.map(row => ({
			key: 'store-' + (row.store_id ?? 'none'),
			label: row.store_name || 'Sin sucursal',
			value: row.net_sales,
			count_display: row.orders_count + ' tickets',
			width_pct: this.getPct(row.net_sales, max_value),
			share_display: this.getShareDisplay(row.net_sales, total),
			title: (row.store_name || 'Sin sucursal') + ': $' + this.formatMoney(row.net_sales),
			link: null,
			link_query_params: null
		}));
	}

	setPaymentMix(payment_mix: Record<string, number>): void
	{
		const total = PAYMENT_MIX_SLICES.reduce((sum, slice) => sum + (payment_mix[slice.key] || 0), 0);
		const visible_slice_array = PAYMENT_MIX_SLICES.filter(slice => (payment_mix[slice.key] || 0) > 0);
		// Separacion de 2px entre rebanadas, solo si hay mas de una
		const gap = visible_slice_array.length > 1 ? 1.5 : 0;
		let offset = 0;

		this.payment_mix_total = total;
		this.payment_slice_array = visible_slice_array.map(slice =>
		{
			const amount = payment_mix[slice.key] || 0;
			const length = total > 0 ? amount / total * DONUT_CIRCUMFERENCE : 0;
			const visible_length = Math.max(0.5, length - gap);
			const result: DonutSlice = {
				key: slice.key,
				label: slice.label,
				amount,
				share_display: this.getShareDisplay(amount, total),
				color: slice.slot < 0 ? PENDING_COLOR : this.chart_color_array[slice.slot],
				dash_array: visible_length + ' ' + (DONUT_CIRCUMFERENCE - visible_length),
				dash_offset: -offset,
				title: slice.label + ': $' + this.formatMoney(amount) + ' (' + this.getShareDisplay(amount, total) + ')'
			};

			offset += length;
			return result;
		});
	}

	// charts_colors acepta uno o varios colores separados por coma; los que falten salen de la paleta.
	// El negro (#000000) es el valor vacio de la preferencia, no un color elegido.
	getChartColors(charts_colors: string | null | undefined): string[]
	{
		const preference_color_array = (charts_colors || '')
			.split(',')
			.map(color => color.trim().toLowerCase())
			.filter(color => /^#[0-9a-f]{6}$/.test(color) && color !== '#000000');

		const fallback_color_array = DEFAULT_CHART_COLORS.filter(color => !preference_color_array.includes(color));

		return [...preference_color_array, ...fallback_color_array].slice(0, DEFAULT_CHART_COLORS.length);
	}

	// Los reportes destino leen la sucursal de los query params
	getStoreQueryParams(): Record<string, string>
	{
		return this.store_id !== 'ALL' ? { store_id: this.store_id } : {};
	}

	getAgingBars(aging: AgingSummary, bucket_array: { key: string, label: string }[], singular: string, plural: string, link: string | null): HorizontalBar[]
	{
		const max_value = Math.max(0, ...bucket_array.map(bucket => aging.buckets[bucket.key]?.amount || 0));

		return bucket_array.map(bucket =>
		{
			const amount = aging.buckets[bucket.key]?.amount || 0;
			const count = aging.buckets[bucket.key]?.count || 0;

			return {
				key: bucket.key,
				label: bucket.label,
				value: amount,
				count_display: count + ' ' + (count === 1 ? singular : plural),
				width_pct: this.getPct(amount, max_value),
				share_display: this.getShareDisplay(amount, aging.total_amount),
				title: bucket.label + ': $' + this.formatMoney(amount),
				link,
				link_query_params: link ? { ...this.getStoreQueryParams(), view: 'BILL', age_bucket: bucket.key } : null
			};
		});
	}

	setCashFlow(rows: CashFlowMonth[]): void
	{
		this.cash_flow_scale = this.getScale(Math.max(0, ...rows.map(row => Math.max(row.collected, row.paid))));

		this.cash_flow_column_array = rows.map(row =>
		{
			const label = this.getMonthLabel(row.month);

			return {
				key: row.month,
				label,
				collected: row.collected,
				paid: row.paid,
				expenses: row.expenses,
				net: row.net,
				collected_height_pct: this.getPct(row.collected, this.cash_flow_scale.max),
				paid_height_pct: this.getPct(row.paid, this.cash_flow_scale.max),
				collected_display: '$' + this.formatMoney(row.collected),
				paid_display: '$' + this.formatMoney(row.paid),
				net_display: '$' + this.formatMoney(row.net),
				net_class: row.net < 0 ? 'text-danger' : 'text-success'
			};
		});

		this.cash_flow_collected_total = rows.reduce((sum, row) => sum + row.collected, 0);
		this.cash_flow_paid_total = rows.reduce((sum, row) => sum + row.paid, 0);
		this.cash_flow_expenses_total = rows.reduce((sum, row) => sum + row.expenses, 0);
		this.cash_flow_net_total = this.cash_flow_collected_total - this.cash_flow_paid_total;
		this.cash_flow_net_class = this.cash_flow_net_total < 0 ? 'text-danger' : 'text-success';
	}

	setInvoiced(rows: InvoicedMonth[]): void
	{
		this.invoiced_scale = this.getScale(Math.max(0, ...rows.map(row => row.amount)));

		this.invoiced_column_array = rows.map(row =>
		{
			const label = this.getMonthLabel(row.month);

			return {
				key: row.month,
				label,
				show_label: true,
				value: row.amount,
				height_pct: this.getPct(row.amount, this.invoiced_scale.max),
				value_label: row.amount > 0 ? this.formatShort(row.amount) : '',
				show_value: true,
				tooltip_title: label + ': $' + this.formatMoney(row.amount),
				tooltip_detail: 'Facturado'
			};
		});

		this.invoiced_total = rows.reduce((sum, row) => sum + row.amount, 0);
	}

	setProduction(production: ProductionSummary | null): void
	{
		this.has_production = !!production && production.areas.length > 0;

		if (!production || !this.has_production)
		{
			this.production_sales_bar_array = [];
			this.production_payment_bar_array = [];
			this.production_merma_bar_array = [];
			this.production_row_array = [];
			this.production_total_row = null;
			return;
		}

		const area_array = production.areas;
		const totals = production.totals;
		const max_sales = Math.max(0, ...area_array.map(area => area.sales));
		const max_payment = Math.max(0, ...area_array.map(area => area.payment));
		const max_merma = Math.max(0, ...area_array.map(area => area.merma_cost));

		this.production_sales_bar_array = area_array.map(area => ({
			key: 'sales-' + area.production_area_id,
			label: area.name,
			value: area.sales,
			count_display: area.margin_pct === null ? 'Sin ventas' : 'Margen ' + area.margin_pct.toFixed(1) + '%',
			width_pct: this.getPct(area.sales, max_sales),
			share_display: this.getShareDisplay(area.sales, totals.sales),
			title: area.name + ': $' + this.formatMoney(area.sales),
			link: null,
			link_query_params: null
		}));

		this.production_payment_bar_array = area_array.map(area => ({
			key: 'payment-' + area.production_area_id,
			label: area.name,
			value: area.payment,
			count_display: area.workers_count + ' ' + (area.workers_count === 1 ? 'persona' : 'personas'),
			width_pct: this.getPct(area.payment, max_payment),
			share_display: area.sales > 0 ? this.getShareDisplay(area.payment, area.sales) + ' de su venta' : 'Sin ventas',
			title: area.name + ': $' + this.formatMoney(area.payment),
			link: null,
			link_query_params: null
		}));

		this.production_merma_bar_array = area_array.map(area => ({
			key: 'merma-' + area.production_area_id,
			label: area.name,
			value: area.merma_cost,
			count_display: this.getMermaDetail(area),
			width_pct: this.getPct(area.merma_cost, max_merma),
			share_display: area.production_merma_pct === null ? 'Sin producción validada' : area.production_merma_pct.toFixed(1) + '% de lo producido',
			title: area.name + ': $' + this.formatMoney(area.merma_cost),
			link: null,
			link_query_params: null
		}));

		this.production_row_array = area_array.map(area => this.getProductionRow(area, 'area-' + area.production_area_id, area.name, area.store_name || ''));
		this.production_total_row = this.getProductionRow(totals, 'total', 'Total', '');
	}

	getProductionRow(area: ProductionArea, key: string, name: string, detail: string): ProductionRow
	{
		return {
			key,
			name,
			detail,
			sales: area.sales,
			cost_of_sold: area.cost_of_sold,
			payment: area.payment,
			payment_detail: area.workers_count + ' ' + (area.workers_count === 1 ? 'persona' : 'personas'),
			merma_cost: area.merma_cost,
			merma_detail: this.getMermaDetail(area),
			margin: area.margin,
			margin_pct_display: area.margin_pct === null ? '-' : area.margin_pct.toFixed(1) + '%',
			margin_class: area.margin < 0 ? 'text-danger' : 'text-success'
		};
	}

	getMermaDetail(area: ProductionArea): string
	{
		const format_qty = (qty: number) => qty.toLocaleString('es-MX', { maximumFractionDigits: 2 });

		return format_qty(area.production_merma_qty) + ' pzas en producción · ' + format_qty(area.store_merma_qty) + ' en sucursal';
	}

	// Escala "bonita": tope redondeado y 4 lineas guia
	getScale(max_value: number): ChartScale
	{
		if (max_value <= 0)
		{
			return { max: 0, tick_array: [] };
		}

		const raw_step = max_value / 4;
		const magnitude = Math.pow(10, Math.floor(Math.log10(raw_step)));
		const normalized = raw_step / magnitude;
		const nice_factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
		const step = nice_factor * magnitude;
		const max = step * Math.ceil(max_value / step);
		const tick_array: ChartTick[] = [];

		for (let value = step; value <= max + step / 2; value += step)
		{
			tick_array.push({ key: 'tick-' + value, label: this.formatShort(value), bottom_pct: value / max * 100 });
		}

		return { max, tick_array };
	}

	formatShort(value: number): string
	{
		const abs_value = Math.abs(value);
		const sign = value < 0 ? '-' : '';

		if (abs_value >= 1000000)
		{
			return sign + '$' + (abs_value / 1000000).toFixed(abs_value >= 10000000 ? 0 : 1) + 'M';
		}

		if (abs_value >= 1000)
		{
			return sign + '$' + (abs_value / 1000).toFixed(abs_value >= 100000 ? 0 : 1) + 'k';
		}

		return sign + '$' + Math.round(abs_value);
	}

	getPct(value: number, max_value: number): number
	{
		if (max_value <= 0 || value <= 0)
		{
			return 0;
		}

		// Minimo visible para que un valor chico no desaparezca
		return Math.max(1, Math.round(value / max_value * 1000) / 10);
	}

	getShareDisplay(value: number, total: number): string
	{
		return total > 0 ? (value / total * 100).toFixed(1) + '%' : '-';
	}

	formatMoney(value: number): string
	{
		return (value || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	}
}

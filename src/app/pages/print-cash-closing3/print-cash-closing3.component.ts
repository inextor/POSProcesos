import { Component, Injector, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Rest, RestResponse, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { Utils } from '../../modules/shared/Utils';
import { CashCloseInfo, PaymentInfo, ReturnsInfo } from '../../modules/shared/Models';
import { Bank_Movement, Billing_Data, Cash_Close, Currency_Rate, Fund, Payment, Printer, Returns, Store, Ticket, User, Withdrawal } from '../../modules/shared/RestModels';
import { CashCloseReportService } from '../../modules/shared/services/cash-close-report.service';
import { PrinterService } from '../../modules/shared/services/printer.service';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

interface ReturnsRequest extends Returns {
	order_id: number;
}

interface Equivalencia {
	total: number;
	currency_id: string | null;
	equivalencia: number;
}

interface CMovementEntry {
	key: string;
	total: number;
	currency_id: string | null;
	equivalencia: number;
	is_usd: boolean;
}

interface CExpensePayment extends Payment {
	concept_display: string;
}

interface CItemSale {
	name_display: string;
	qty: number;
	unitary_price: number;
	total: number;
	is_refund: boolean;
	total_value: number;
}

@Component({
	selector: 'app-print-cash-closing3',
	standalone: true,
	imports: [CommonModule, ShortDatePipe],
	templateUrl: './print-cash-closing3.component.html',
	styleUrl: './print-cash-closing3.component.css'
})
export class PrintCashClosing3Component extends BaseComponent implements OnInit
{

	cash_close_info: CashCloseInfo | null = null;
	current_date: Date = new Date();
	image_path: string = '';
	corte_title_display: string = 'CORTE DE CAJA';

	total_sales: number = 0;
	total_credit: number = 0;
	total_discount: number = 0;

	item_total: number = 0;
	currencies_total: number = 0;
	total_income_sales: number = 0;
	total_income_other: number = 0;
	total_income: number = 0;
	total_in_caja: number = 0;
	diferencia_caja: number = 0;
	ares_cash_held: number = 0;
	total_order_amount_paid: number = 0;
	order_counter: number = 0;
	total_caja: number = 0;
	total_funds: number = 0;
	total_expenses: number = 0;
	total_expenses_all: number = 0;
	total_withdrawals: number = 0;
	withdrawals_array: Withdrawal[] = [];
	expenses_payments_array: CExpensePayment[] = [];
	item_sale_array: CItemSale[] = [];
	print_and_close: boolean = true;
	store: Store = GetEmpty.store();
	user: User = GetEmpty.user();
	usb_enabled: boolean = false;
	printer_ticket_config: string = '';

	rest_cash_close_info: Rest<Cash_Close, CashCloseInfo> = this.rest.initRest<Cash_Close, CashCloseInfo>('cash_close_info');
	rest_billing_data: RestSimple<Billing_Data> = this.rest.initRestSimple<Billing_Data>('billing_data');
	rest_returns_info: Rest<ReturnsRequest, ReturnsInfo> = this.rest.initRest<ReturnsRequest, ReturnsInfo>('returns_info');
	rest_payment_info: Rest<Payment, PaymentInfo> = this.rest.initRest<Payment, PaymentInfo>('payment_info');
	rest_printer: RestSimple<Printer> = this.rest.initRestSimple<Printer>('printer');
	rest_ticket: RestSimple<Ticket> = this.rest.initRestSimple<Ticket>('ticket');

	printer_service: PrinterService;
	cash_close_report: CashCloseReportService;

	constructor(injector: Injector) {
		super(injector);
		this.printer_service = injector.get(PrinterService);
		this.cash_close_report = injector.get(CashCloseReportService);
	}

	returns_info_array: ReturnsInfo[] = [];
	total_returns: number = 0;

	beforeprint = () =>
	{
		console.log('beforeprint');
		console.log('CONFIG', this.printer_ticket_config);
		let element = document.getElementById('print-config');
		if (!element) {
			return;
		}
		if (this.printer_ticket_config)
		{
			element.innerHTML = this.printer_ticket_config;
			return;
		}

		element.innerHTML = '';
	};

	afterprint = () =>
	{
		console.log('afterprint');
		let element = document.getElementById('print-config');
		if (element) {
			element.innerHTML = '';
		}
	};

	d: number = Math.random();

	currency_rate: Currency_Rate = {
		id: 0,
		rate: 19,
		store_id: 0,
		currency_id: 'USD'
	}

	movements_qtys: Record<string, Equivalencia> = {
		'Tarjeta Crédito': { total: 0, currency_id: 'MXN', equivalencia: 0 },
		'Tarjeta Débito': { total: 0, currency_id: 'MXN', equivalencia: 0 },
		Transferencia: { total: 0, currency_id: 'MXN', equivalencia: 0 }
	};
	movement_entry_array: CMovementEntry[] = [];

	expense_movements_qtys: Record<string, Equivalencia> = {};
	expense_movement_entry_array: CMovementEntry[] = [];

	expense_legend: Record<string, string> = {
		'CASH': 'Efectivo',
		'CREDIT_CARD': 'Tarjeta Crédito',
		'DEBIT_CARD': 'Tarjeta Débito',
		'CHECK': 'Cheque',
		'TRANSFER': 'Transferencia',
		'DIGITAL_WALLET': 'Monedero',
		'PAYPAL': 'PayPal',
		'COUPON': 'Cupón',
		'RETURN_DISCOUNT': 'Devolución',
	}

	legend: Record<string, string> = {
		'CASH-MXN': 'Efectivo',
		'CASH-USD': 'Dolares',
		'CREDIT_CARD-MXN': 'Tarjeta Crédito',
		'DEBIT_CARD-MXN': 'Tarjeta Débito',
		'CHECK-MXN': 'Cheque',
		'TRANSFER-MXN': 'Transferencia',
		'DIGITAL_WALLET-MXN': 'Monedero',
	}

	payment_movements_array: Bank_Movement[] = [];
	payment_info_array: PaymentInfo[] = [];
	billing_data: Billing_Data | null = null;

	ngOnInit(): void
	{
		this.setTitle('Corte de caja');
		this.corte_title_display = this.rest.has_hades ? '*CORTE DE CAJA*' : 'CORTE DE CAJA';
		window.addEventListener('beforeprint', this.beforeprint);
		window.addEventListener('afterprint', this.afterprint);

		this.refreshUsbEnabled();

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.print_and_close = param_map.has('cerrar');
				return this.rest_cash_close_info.get(param_map.get('id'), this.rest.has_hades ? { hades: 1 } : undefined)
			})
			, mergeMap((response) =>
			{
				this.printer_ticket_config = response.store?.printer_ticket_config ?? '';

				let bill_data_obs = response.store?.default_billing_data_id
					? this.rest_billing_data.get(response.store.default_billing_data_id)
					: of(null);

				let order_ids = response.orders && response.orders.length > 0
					? response.orders.map(order => order.id)
					: [];

				let returns_search: Partial<SearchObject<ReturnsRequest>> = {
					csv: {
						order_id: order_ids
					}
				};

				// Legacy fired one returns search per order in a second,
				// racy subscription after rendering. Fold the same data into
				// this single forkJoin so total_returns is ready before the
				// totals and the auto-print below run.
				let obs_returns = order_ids.length > 0
					? this.rest_returns_info.searchAll(returns_search, 50, true)
					: of({ total: 0, data: [] } as RestResponse<ReturnsInfo>);

				// Only needed in normal mode to identify ares-linked payments
				// (backend payment_info is ares-filtered without hades=1).
				let since = response.cash_close.since as unknown;
				let since_date = typeof since === 'string' ? Utils.getDateFromUTCMysqlString(since) : (since as Date);
				let obs_payment_info = this.rest.has_hades
					? of({ total: 0, data: [] } as RestResponse<PaymentInfo>)
					: this.rest_payment_info.search({
						eq: { created_by_user_id: response.cash_close.created_by_user_id, status: 'ACTIVE' as ('ACTIVE' | 'DELETED') },
						ge: { created: since_date },
						le: { created: response.cash_close.created },
						limit: 99999999
					});

				return forkJoin
				({
					default_billing_data: bill_data_obs,
					cash_close_info: of(response),
					returns_data: obs_returns,
					payment_info: obs_payment_info
				})
			})
		)
		.subscribe({
			next: (response) =>
			{
				this.refreshUsbEnabled();
				this.payment_info_array = response.payment_info.data;
				this.billing_data = response.default_billing_data;
				this.returns_info_array = response.returns_data.data;
				this.total_returns = response.returns_data.data.reduce((sum, ret) => sum + ret.returns.total, 0);
				this.buildCashClose(response.cash_close_info);
			},
			error: (error) => this.showError(error)
		});
	}

	buildCashClose(response: CashCloseInfo)
	{
		this.current_date = new Date();
		this.cash_close_info = response;

		this.user = response.user ?? GetEmpty.user();

		this.total_sales = 0;
		this.total_credit = 0;
		this.total_discount = 0;

		this.order_counter = 0;
		this.item_total = 0;
		this.currencies_total = 0;
		this.total_expenses = 0;
		this.total_withdrawals = 0;

		this.total_income_sales = 0;
		this.total_income_other = 0;
		this.total_order_amount_paid = 0;
		this.expense_movements_qtys = {};
		this.movements_qtys = {
			'Tarjeta Crédito': { total: 0, currency_id: 'MXN', equivalencia: 0 },
			'Tarjeta Débito': { total: 0, currency_id: 'MXN', equivalencia: 0 },
			Transferencia: { total: 0, currency_id: 'MXN', equivalencia: 0 }
		};

		this.store = response.store ?? GetEmpty.store();
		this.image_path = this.store ? this.rest.getImagePath(this.store.ticket_image_id, this.rest.preferences.default_ticket_image_id) : '';

		let tmp_payments: Payment[] = [];

		let currency_rate = this.cash_close_info.currency_rates.find(i => i.currency_id == 'USD' && i.store_id == this.user.store_id)

		if (currency_rate)
			this.currency_rate = currency_rate;

		// Normal mode only: payments/movements linked to ares orders are not
		// shown in income. The removed ares CASH is included in total_funds
		// (added to total_funds below). In Hades mode every payment shows.
		let visible_payment_ids: Set<number> | null = null;
		let visible_movement_ids: Set<number> | null = null;
		if (!this.rest.has_hades) {
			visible_payment_ids = new Set(this.payment_info_array.map((payment_info) => payment_info.payment.id));
			visible_movement_ids = new Set<number>();
			for (let payment_info of this.payment_info_array) {
				for (let movement of payment_info.movements) {
					visible_movement_ids.add(movement.bank_movement.id);
				}
			}
		}
		let visible_payments = visible_payment_ids
			? this.cash_close_info.payments.filter((payment) => !payment.id || visible_payment_ids!.has(payment.id))
			: this.cash_close_info.payments;
		let visible_movements = visible_movement_ids
			? this.cash_close_info.movements.filter((bm) => !bm.id || visible_movement_ids!.has(bm.id))
			: this.cash_close_info.movements;

		this.ares_cash_held = 0;
		if (!this.rest.has_hades && visible_movement_ids) {
			let ares_withdrawal_transfer_ids = (this.cash_close_info.withdrawals || []).filter((w) => w.transfer_id).map((w) => w.transfer_id);
			for (let bm of this.cash_close_info.movements) {
				if (!bm.id || visible_movement_ids.has(bm.id)) continue;
				if (bm.transfer_id && ares_withdrawal_transfer_ids.includes(bm.transfer_id)) continue;
				if (bm.transaction_type != 'CASH') continue;
				let amount = bm.currency_id == 'USD' ? bm.total * this.currency_rate.rate : bm.total;
				this.ares_cash_held += bm.type == 'income' ? amount : -amount;
			}
		}

		visible_payments.forEach((payment) =>
		{
			if (payment.type == 'income')
			{
				if (payment.tag == 'SALE')
				{
					this.total_income_sales += payment.payment_amount;
				}
				else
				{
					this.total_income_other += payment.payment_amount;
				}
			}
			else
			{
				tmp_payments.push(payment);
			}
		})

		this.expenses_payments_array = tmp_payments.map((payment) => this.getCExpensePayment(payment));

		this.withdrawals_array = this.cash_close_info.withdrawals || [];
		this.total_withdrawals = this.withdrawals_array.reduce((sum: number, w: Withdrawal) =>
		{
			return sum + (w.amount || 0);
		}, 0);

		(this.cash_close_info.orders || []).forEach((order) =>
		{
			this.total_sales += order.total;
			this.total_discount -= order.discount;
			this.total_order_amount_paid += order.amount_paid;
			this.total_credit += ((order.total - order.discount) - order.amount_paid);
		});

		this.item_sale_array = this.cash_close_info.item_sales
			.filter((x) => x['unitary_price'] || x['type'] == 'REFUND')
			.map((x) => this.getCItemSale(x));

		this.cash_close_info.item_sales.forEach((x) => {
			if (x['type'] != 'REFUND')
				this.item_total += x['total'];
		});

		this.total_funds = this.cash_close_info.funds.reduce((prev: number, fund: Fund) =>
		{
			return prev + fund.amount;
		}, 0) + this.ares_cash_held;

		let expenses_excluded_types = ['CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER', 'CHECK', 'DIGITAL_WALLET', 'PAYPAL', 'COUPON'];

		// El traspaso bancario de un retiro ya se resta como retiro; no contarlo otra vez como movimiento
		visible_movements.filter((bm: Bank_Movement) => !(bm.transfer_id && this.withdrawals_array.some(w => w.transfer_id == bm.transfer_id))).forEach((bm: Bank_Movement) =>
		{
			if (bm.type == 'income')
			{
				let key = this.legend[bm.transaction_type + '-' + bm.currency_id]!;

				if (!(key in this.movements_qtys))
				{
					this.movements_qtys[key] = { total: 0, currency_id: bm.currency_id, equivalencia: 0 };
				}

				if (this.movements_qtys[key]!.currency_id == 'USD')
				{
					let total = bm.total * this.currency_rate.rate;

					this.movements_qtys[key]!.equivalencia += total;
					this.movements_qtys[key]!.total += bm.total;
					this.currencies_total += total;
				}
				else
				{
					this.movements_qtys[key]!.equivalencia += bm.total;
					this.movements_qtys[key]!.total += bm.total;
					this.currencies_total += bm.total;
				}
			}
			else
			{
				let key = this.expense_legend[bm.transaction_type] || bm.transaction_type;

				if (!(key in this.expense_movements_qtys))
				{
					this.expense_movements_qtys[key] = { total: 0, currency_id: bm.currency_id, equivalencia: 0 };
				}

				this.expense_movements_qtys[key]!.total += bm.total;
				this.expense_movements_qtys[key]!.equivalencia += bm.total;

				if (!expenses_excluded_types.includes(bm.transaction_type))
				{
					this.total_expenses += bm.total;
				}
			}
		});

		this.total_expenses_all = this.getExpensesTotal();
		this.movement_entry_array = this.getMovementEntryArray(this.movements_qtys);
		this.expense_movement_entry_array = this.getMovementEntryArray(this.expense_movements_qtys);
		this.total_income = this.total_income_sales + this.total_income_other - this.total_expenses - this.total_discount;

		this.total_in_caja =
			this.total_income_sales
			+ this.total_income_other
			+ this.total_funds
			- this.total_expenses
			- this.total_withdrawals
			- (this.movements_qtys['Tarjeta Crédito']?.total || 0)
			- (this.movements_qtys['Tarjeta Débito']?.total || 0)
			- (this.movements_qtys['Transferencia']?.total || 0)
			- (this.movements_qtys['Cheque']?.total || 0)
			- (this.movements_qtys['Monedero']?.total || 0)
			- this.total_returns;

		this.diferencia_caja = this.cash_close_info.cash_close.cash_on_hand - this.total_in_caja;

		if (this.print_and_close)
		{
			setTimeout(() => {
				console.log('Printing', this.d);
				window.print();
				this.rest.logout(false);
				window.close();
			}, 700);
		}
	}

	getCItemSale(item_sale: Record<string, any>): CItemSale
	{
		let is_refund = item_sale['type'] == 'REFUND';
		let name = this.rest.preferences.display_categories_on_items == 'YES' ? item_sale['name'] : item_sale['item_name'];
		// Legacy ticketString pipe with length 10 (End): truncate and pad.
		let name_display = (name === null || name === undefined ? '' : ('' + name).trim()).slice(0, 10).padEnd(10, ' ');
		return {
			name_display,
			qty: item_sale['qty'],
			unitary_price: item_sale['unitary_price'],
			total: item_sale['total'],
			is_refund,
			total_value: is_refund ? 0 : item_sale['total']
		};
	}

	getCExpensePayment(payment: Payment): CExpensePayment
	{
		return {
			...payment,
			concept_display: payment.concept || payment.tag || ''
		};
	}

	getMovementEntryArray(movements_qtys: Record<string, Equivalencia>): CMovementEntry[]
	{
		return Object.entries(movements_qtys).map(([key, value]) => ({
			key,
			total: value.total,
			currency_id: value.currency_id,
			equivalencia: value.equivalencia,
			is_usd: value.currency_id == 'USD'
		}));
	}

	override ngOnDestroy()
	{
		window.removeEventListener('beforeprint', this.beforeprint);
		window.removeEventListener('afterprint', this.afterprint);
		super.ngOnDestroy();
	}

	refreshUsbEnabled()
	{
		this.printer_service.autoSelectPrinter(this.rest.user);
		this.usb_enabled = this.printer_service.isUsbPrintingEnabled();
	}

	printDirect()
	{
		window.print();
	}

	async loadTicketForPosPrinter(): Promise<void>
	{
		let printer = this.printer_service.getPosPrinter();
		if (!printer) {
			return;
		}
		try {
			let ticket: Ticket | null = null;
			if (printer.ticket_id) {
				ticket = (await this.rest_ticket.get(printer.ticket_id).toPromise()) ?? null;
			} else {
				let response = await this.rest_ticket.search({ limit: 1, sort_order: ['id_ASC'] }).toPromise();
				ticket = response && response.data.length > 0 ? response.data[0] : null;
			}
			this.printer_service.setTicket(ticket);
		} catch {
			this.printer_service.setTicket(null);
		}
	}

	async printUsb(evt: Event): Promise<void>
	{
		try
		{
			if (this.printer_service.available_printers.length === 0)
			{
				const storeId = this.cash_close_info?.store?.id || this.rest.user?.store_id;
				if (storeId)
				{
					const response = await this.rest_printer.search({
						limit: 9999,
						eq: { store_id: storeId },
						sort_order: ['name_ASC']
					}).toPromise();
					this.printer_service.available_printers = response!.data;
				}
			}

			this.printer_service.autoSelectPrinter(this.rest.user);

			if (!this.printer_service.isUsbPrintingEnabled())
			{
				this.showError('No hay impresora USB configurada. Configure la impresora en ajustes.');
				return;
			}

			await this.loadTicketForPosPrinter();

			const report = (await this.cash_close_report.getReport(this.route.snapshot.paramMap.get('id')!).toPromise())!;
			const result = await this.printer_service.printCashClose(report.ticket_data, 1, evt);

			if (!result.success)
			{
				this.showError('Error al imprimir: ' + result.message);
				return;
			}

			this.showSuccess('Corte impreso correctamente');
		}
		catch (error: any)
		{
			console.error('USB print error:', error);
			this.showError('Error al imprimir: ' + (error?.message || 'Error desconocido'));
		}
	}

	getExpensesTotal(): number
	{
		return Object.keys(this.expense_movements_qtys).reduce((sum, key) =>
		{
			return sum + (this.expense_movements_qtys[key]?.total || 0);
		}, 0);
	}
}

import { Component, Injector, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { CashCloseReportService, groupCashCountReferences, sumExpenseMovements } from '../../modules/shared/services/cash-close-report.service';
import { PrinterService } from '../../modules/shared/services/printer.service';
import { CashCloseTicketData, CashCloseMovementTotal } from '../../classes/CashCloseTicketBuilder';
import { CashCloseInfo, PaymentInfo, ReturnsInfo } from '../../modules/shared/Models';
import { Bank_Movement, Billing_Data, Cash_Count, Currency_Rate, Payment, Printer, Store, Ticket, Withdrawal } from '../../modules/shared/RestModels';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';
import { GetEmpty } from '../../modules/shared/GetEmpty';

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

interface CCashCountRow extends Cash_Count {
	total_display: number;
}

interface CCashCountReference {
	type: string;
	type_display: string;
	total: number;
	currency_id: string | null;
}

@Component({
	selector: 'app-print-cash-closing2',
	standalone: true,
	imports: [CommonModule, ShortDatePipe],
	templateUrl: './print-cash-closing2.component.html',
	styleUrl: './print-cash-closing2.component.css'
})
export class PrintCashClosing2Component extends BaseComponent implements OnInit
{
	cash_close_info: CashCloseInfo | null = null;
	current_date: Date = new Date();
	image_path: string = '';
	corte_title_display: string = 'CORTE DE CAJA';

	total_sales: number = 0;
	total_credit: number = 0;
	total_order_discount: number = 0;
	total_item_discount: number = 0;
	item_total: number = 0;
	currencies_total: number = 0;
	total_income_sales: number = 0;
	total_income_other: number = 0;
	total_income: number = 0;
	total_order_amount_paid: number = 0;
	order_counter: number = 0;
	total_funds: number = 0;
	total_expenses: number = 0;
	total_expenses_all: number = 0;
	total_withdrawals: number = 0;
	withdrawals_array: Withdrawal[] = [];
	expenses_payments_array: CExpensePayment[] = [];
	print_and_close: boolean = false;

	returns_info_array: ReturnsInfo[] = [];
	total_returns: number = 0;
	total_change_amount: number = 0;
	payments_with_change_array: Payment[] = [];

	cash_count_mxn_bills_array: CCashCountRow[] = [];
	cash_count_usd_bills_array: CCashCountRow[] = [];
	cash_count_mxn_coins_array: CCashCountRow[] = [];
	cash_count_usd_coins_array: CCashCountRow[] = [];
	cash_count_mxn_bills_total: number = 0;
	cash_count_usd_bills_total: number = 0;
	cash_count_mxn_coins_total: number = 0;
	cash_count_usd_coins_total: number = 0;
	cash_count_reference_array: CCashCountReference[] = [];

	currency_rate: Currency_Rate = {
		id: 0,
		rate: 19,
		store_id: 0,
		currency_id: 'USD'
	};
	movements_qtys: Record<string, CashCloseMovementTotal> = {
		'Efectivo': { total: 0, currency_id: 'MXN', equivalencia: 0 },
		'Dolares': { total: 0, currency_id: 'USD', equivalencia: 0 },
		'Tarjeta Crédito': { total: 0, currency_id: 'MXN', equivalencia: 0 },
		'Tarjeta Débito': { total: 0, currency_id: 'MXN', equivalencia: 0 },
		Transferencia: { total: 0, currency_id: 'MXN', equivalencia: 0 },
		Cheque: { total: 0, currency_id: 'MXN', equivalencia: 0 }
	};
	movement_entry_array: CMovementEntry[] = [];
	expense_movement_entry_array: CMovementEntry[] = [];

	payment_movements_array: Bank_Movement[] = [];

	d: number = Math.random();
	billing_data: Billing_Data | null = null;
	store: Store = GetEmpty.store();
	payment_info_array: PaymentInfo[] = [];
	diferencia_caja: number = 0;
	ares_cash_held: number = 0;
	diferencia_display: number = 0;
	diferencia_label: string = 'Falta';
	total_in_caja: number = 0;
	show_negative_warning: boolean = false;
	usb_enabled: boolean = false;
	ticket_data: CashCloseTicketData | null = null;

	rest_printer: RestSimple<Printer> = this.rest.initRestSimple<Printer>('printer');
	rest_ticket: RestSimple<Ticket> = this.rest.initRestSimple<Ticket>('ticket');

	printer_service: PrinterService;
	cash_close_report: CashCloseReportService;

	constructor(injector: Injector) {
		super(injector);
		this.printer_service = injector.get(PrinterService);
		this.cash_close_report = injector.get(CashCloseReportService);
	}

	ngOnInit(): void
	{
		this.setTitle('Corte de caja');
		this.corte_title_display = this.rest.has_hades ? '*CORTE DE CAJA*' : 'CORTE DE CAJA';
		this.refreshUsbEnabled();

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.print_and_close = param_map.has('print') && param_map.get('print') == '1';
				return this.cash_close_report.getReport(param_map.get('id')!)
			})
		)
		.subscribe({
			next: (report) =>
			{
				this.refreshUsbEnabled();
				this.cash_close_info = report.inputs.cash_close_info;
				this.billing_data = report.inputs.billing_data;
				this.payment_info_array = report.inputs.payment_info_list;
				this.returns_info_array = report.inputs.returns_info_list;
				this.store = report.inputs.store ?? GetEmpty.store();
				this.current_date = report.inputs.current_date;
				this.ticket_data = report.ticket_data;
				// Every total below is computed by CashCloseReportService so the
				// browser receipt and the USB receipt share one source of truth.
				let totals = report.totals;
				this.total_sales = totals.total_sales;
				this.total_credit = totals.total_credit;
				this.total_order_discount = totals.total_order_discount;
				this.total_item_discount = totals.total_item_discount;
				this.item_total = totals.item_total;
				this.currencies_total = totals.currencies_total;
				this.total_income_sales = totals.total_income_sales;
				this.total_income_other = totals.total_income_other;
				this.total_income = totals.total_income_sales + totals.total_income_other - totals.total_expenses;
				this.total_order_amount_paid = totals.total_order_amount_paid;
				this.total_funds = totals.total_funds;
				this.total_expenses = totals.total_expenses;
				this.total_expenses_all = sumExpenseMovements(totals.expense_movements_qtys);
				this.total_withdrawals = totals.total_withdrawals;
				this.withdrawals_array = totals.withdrawals;
				this.expenses_payments_array = totals.expenses_paymens.map((payment) => this.getCExpensePayment(payment));
				this.movements_qtys = totals.movements_qtys;
				this.movement_entry_array = this.getMovementEntryArray(totals.movements_qtys);
				this.expense_movement_entry_array = this.getMovementEntryArray(totals.expense_movements_qtys);
				this.currency_rate = totals.currency_rate;
				this.total_returns = totals.total_returns;
				this.total_change_amount = totals.total_change_amount;
				this.payments_with_change_array = totals.payments_with_change;
				this.cash_count_mxn_bills_array = this.getCCashCountRowArray(totals.cash_count_mxn_bills);
				this.cash_count_usd_bills_array = this.getCCashCountRowArray(totals.cash_count_usd_bills);
				this.cash_count_mxn_coins_array = this.getCCashCountRowArray(totals.cash_count_mxn_coins);
				this.cash_count_usd_coins_array = this.getCCashCountRowArray(totals.cash_count_usd_coins);
				this.cash_count_mxn_bills_total = this.getCashCountTotal(totals.cash_count_mxn_bills);
				this.cash_count_usd_bills_total = this.getCashCountTotal(totals.cash_count_usd_bills);
				this.cash_count_mxn_coins_total = this.getCashCountTotal(totals.cash_count_mxn_coins);
				this.cash_count_usd_coins_total = this.getCashCountTotal(totals.cash_count_usd_coins);
				this.total_in_caja = totals.total_in_caja;
				this.diferencia_caja = totals.diferencia_caja;
				this.ares_cash_held = totals.ares_cash_held;
				this.diferencia_display = totals.diferencia_caja > 0 ? totals.diferencia_caja : -totals.diferencia_caja;
				this.diferencia_label = totals.diferencia_caja > 0 ? 'sobra' : 'Falta';
				this.show_negative_warning = totals.show_negative_warning;
				this.cash_count_reference_array = groupCashCountReferences(this.cash_close_info.cash_counts).map((reference) => this.getCCashCountReference(reference.type, reference.total, reference.currency_id));
				this.image_path = this.store ? this.rest.getImagePath(this.store.ticket_image_id, this.rest.preferences.default_ticket_image_id) : '';

				if (this.print_and_close)
				{
					setTimeout(() => {
						console.log('Printing', this.d);
						window.print();
						this.rest.logout(false);
						window.close();
					}, 500);
				}
			},
			error: (error) => this.showError(error)
		});
	}

	getCExpensePayment(payment: Payment): CExpensePayment
	{
		return {
			...payment,
			concept_display: payment.concept || payment.tag || ''
		};
	}

	getMovementEntryArray(movements_qtys: Record<string, CashCloseMovementTotal>): CMovementEntry[]
	{
		return Object.entries(movements_qtys).map(([key, value]) => ({
			key,
			total: value.total,
			currency_id: value.currency_id,
			equivalencia: value.equivalencia,
			is_usd: value.currency_id == 'USD'
		}));
	}

	getCCashCountRowArray(cash_counts: Cash_Count[]): CCashCountRow[]
	{
		return cash_counts.map((row) => ({
			...row,
			total_display: row.denomination * row.quantity
		}));
	}

	getCCashCountReference(type: string, total: number, currency_id: string | null): CCashCountReference
	{
		let type_display = type;
		if (type == 'CREDIT_CARD') type_display = 'Tarjeta Crédito';
		else if (type == 'DEBIT_CARD') type_display = 'Tarjeta Débito';
		else if (type == 'CHECK') type_display = 'Cheque';
		else if (type == 'TRANSFER') type_display = 'Transferencia';
		return { type, type_display, total, currency_id };
	}

	getCashCountTotal(arr: Cash_Count[]): number
	{
		return arr.reduce((sum, item) => sum + (item.denomination * item.quantity), 0);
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
				const storeId = this.cash_close_info?.store?.id;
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

			// Same obtaining flow as legacy: auto-select into localStorage
			// when this device has no POS printer yet. Never clears a
			// printer manually set on this device (weird page).
			this.printer_service.autoSelectPrinter(this.rest.user);

			if (!this.printer_service.isUsbPrintingEnabled())
			{
				this.showError('No hay impresora USB configurada. Configure la impresora en ajustes.');
				return;
			}

			await this.loadTicketForPosPrinter();

			const result = await this.printer_service.printCashClose(this.ticket_data!, 1, evt);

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

}

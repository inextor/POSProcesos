import { Component, EventEmitter, Injector, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable, forkJoin } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { ApplyProviderAdvancesRequest, BillInfo, PaymentInfo } from '../../modules/shared/Models';
import { Bank_Account, Payment, Store, Store_Bank_Account } from '../../modules/shared/RestModels';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { ApplyProviderAdvanceComponent, SelectedProviderAdvance } from '../apply-provider-advance/apply-provider-advance.component';
import { MoneyInputDirective } from '../../modules/shared/directives/money-input.directive';

interface CBank_Account extends Bank_Account
{
	label_display: string;
}

// Abono a facturas de proveedor (bill); con varias facturas se liquidan en el orden recibido
@Component({
	selector: 'app-add-bill-payment',
	standalone: true,
	imports: [CommonModule, FormsModule, ApplyProviderAdvanceComponent, MoneyInputDirective],
	templateUrl: './add-bill-payment.component.html',
	styleUrl: './add-bill-payment.component.css'
})
export class AddBillPaymentComponent extends BaseComponent implements OnInit
{
	@Input() bill_info_array: BillInfo[] = [];
	@Output() onPayment = new EventEmitter<PaymentInfo | null>();

	payment_amount: number = 0;
	total_to_pay: number = 0;
	currency_id: string = 'MXN';
	transaction_type: string | null = null;
	bank_account_id: number | null = null;
	provider_name: string = '';
	concept_display: string = '';
	title_display: string = '';
	provider_user_id: number | null = null;
	show_advances: boolean = false;
	selected_advances: SelectedProviderAdvance[] = [];
	advances_total: number = 0;
	remaining_to_pay: number = 0;

	store_bank_account_array: Store_Bank_Account[] = [];
	bank_account_array: CBank_Account[] = [];

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_store_bank_account: RestSimple<Store_Bank_Account> = this.rest.initRestSimple<Store_Bank_Account>('store_bank_account');
	rest_bank_account: RestSimple<Bank_Account> = this.rest.initRestSimple<Bank_Account>('bank_account');
	rest_payment_info: Rest<Payment, PaymentInfo> = this.rest.initRest<Payment, PaymentInfo>('payment_info');

	constructor(injector: Injector)
	{
		super(injector);
	}

	ngOnInit(): void
	{
		const store_id = this.rest.user?.store_id || 1;
		this.is_loading = true;

		this.subs.sink = forkJoin
		({
			store: this.rest_store.get(store_id),
			store_bank_accounts: this.rest_store_bank_account.search({ eq: { store_id }, limit: 9999 }),
			bank_accounts: this.rest_bank_account.search({ limit: 9999 })
		})
		.subscribe
		({
			next: (response) =>
			{
				const default_currency_id = response.store?.default_currency_id || 'MXN';
				const first_bill = this.bill_info_array[0]?.bill;

				this.currency_id = first_bill?.currency_id || default_currency_id;
				this.total_to_pay = this.bill_info_array.reduce((total, bill_info) => total + this.getBillBalance(bill_info), 0);
				this.total_to_pay = Math.round(this.total_to_pay * 100) / 100;
				this.onAdvancesChange([]);
				this.provider_user_id = first_bill?.provider_user_id || null;
				this.provider_name = this.bill_info_array[0]?.provider?.name || '';
				this.concept_display = this.getConcept();
				this.title_display = (this.bill_info_array.length === 1 ? 'Abonar a factura ' : 'Abonar a facturas ')
					+ this.bill_info_array.map(bill_info => '#' + (bill_info.bill.folio || bill_info.bill.id)).join(', ');

				this.store_bank_account_array = response.store_bank_accounts.data;
				this.bank_account_array = response.bank_accounts.data
					.filter(bank_account => !bank_account.currency || bank_account.currency.toUpperCase() === this.currency_id)
					.map(bank_account => ({ ...bank_account, label_display: `${bank_account.alias || bank_account.name} - ${bank_account.bank}` }));
				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	getBillBalance(bill_info: BillInfo): number
	{
		return bill_info.bill.total - (bill_info.bill.amount_paid || 0);
	}

	getConcept(): string
	{
		return 'Pago por orden de compra ' + this.bill_info_array.map(bill_info => '#' + bill_info.bill.id).join(', ');
	}

	// Propone la cuenta configurada en la sucursal para ese metodo
	onTransactionTypeChange(): void
	{
		const default_account = this.store_bank_account_array.find(sba => sba.default_transaction_type === this.transaction_type);

		if (this.transaction_type && default_account && this.bank_account_array.some(bank_account => bank_account.id === default_account.bank_account_id))
		{
			this.bank_account_id = default_account.bank_account_id;
		}
	}

	// Lo que no cubren los anticipos se paga con el metodo seleccionado
	onAdvancesChange(advance_array: SelectedProviderAdvance[]): void
	{
		this.selected_advances = advance_array;
		this.advances_total = advance_array.reduce((total, advance) => total + (advance.amount || 0), 0);
		this.remaining_to_pay = Math.round((this.total_to_pay - this.advances_total) * 100) / 100;
		this.payment_amount = Math.max(0, this.remaining_to_pay);
	}

	// Mensaje de error o cadena vacia si los anticipos son validos
	getAdvancesError(): string
	{
		if (this.remaining_to_pay < -0.01)
		{
			return 'Los anticipos son mayores a lo pendiente por pagar';
		}

		for (const advance of this.selected_advances)
		{
			if (!(advance.amount > 0) || advance.amount > advance.available_amount)
			{
				return 'El monto del anticipo debe ser mayor a 0 y no pasar de $' + advance.available_amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
			}
		}

		return '';
	}

	cancel(): void
	{
		this.onPayment.emit(null);
	}

	makePayment(): void
	{
		if (this.rest.is_offline)
		{
			this.showError('Opcion no soportada todavia');
			return;
		}

		const advances_error = this.getAdvancesError();

		if (advances_error)
		{
			this.showError(advances_error);
			return;
		}

		const has_payment = this.payment_amount > 0 || this.selected_advances.length === 0;

		if (has_payment && !this.transaction_type)
		{
			this.showError('Selecciona el método de pago');
			return;
		}

		if (has_payment && this.bank_account_array.length > 0 && !this.bank_account_id)
		{
			this.showError('Selecciona la cuenta de donde sale el dinero');
			return;
		}

		if (has_payment && (!(this.payment_amount > 0) || this.payment_amount > this.remaining_to_pay + 0.001))
		{
			this.showError('El monto debe ser mayor a 0 y no mayor al saldo de $' + this.remaining_to_pay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
			return;
		}

		const first_bill = this.bill_info_array[0].bill;
		let remaining = this.payment_amount;
		let advances_remaining = this.advances_total;
		const bank_movement_bills: any[] = [];

		for (const bill_info of this.bill_info_array)
		{
			if (remaining <= 0.003)
			{
				break;
			}

			// Los anticipos cubren primero, en el mismo orden que en el back
			const covered = Math.min(advances_remaining, this.getBillBalance(bill_info));
			const bill_balance = this.getBillBalance(bill_info) - covered;
			advances_remaining -= covered;

			if (bill_balance <= 0.01)
			{
				continue;
			}

			const amount = remaining < bill_balance ? remaining : bill_balance;

			bank_movement_bills.push({
				bill: bill_info.bill,
				bank_movement_bill: {
					id: null,
					amount,
					bill_id: bill_info.bill.id,
					currency_amount: amount,
					currency_id: bill_info.bill.currency_id || this.currency_id,
					exchange_rate: 1,
					status: 'ACTIVE'
				}
			});

			remaining -= amount;
		}

		const payment_info: any = {
			payment: {
				type: 'expense',
				tag: 'Compra',
				payment_amount: this.payment_amount,
				concept: this.concept_display,
				received_amount: this.payment_amount,
				facturado: 'NO',
				change_amount: 0,
				exchange_rate: 1,
				currency_id: this.currency_id,
				paid_by_user_id: this.rest.user?.id || 0,
				sat_pdf_attachment_id: null,
				sat_factura_id: null,
				sat_xml_attachment_id: null,
				sync_id: this.rest.getSyncId()
			},
			movements: [{
				bank_movement: {
					amount_received: this.payment_amount,
					bank_account_id: this.bank_account_id,
					card_ending: '',
					client_user_id: null,
					created: new Date(),
					currency_id: this.currency_id,
					id: null,
					invoice_attachment_id: null,
					note: '',
					origin_bank_name: '',
					paid_date: Utils.getMysqlStringFromLocalDate(new Date()).substring(0, 10),
					payment_id: null,
					provider_user_id: first_bill.provider_user_id || null,
					receipt_attachment_id: null,
					received_by_user_id: null,
					reference: '',
					status: 'ACTIVE',
					exchange_rate: 1,
					total: this.payment_amount,
					transaction_type: this.transaction_type,
					type: 'expense',
					updated: new Date()
				},
				bank_movement_bills
			}]
		};

		const provider_advances: ApplyProviderAdvancesRequest = {
			bill_ids: this.bill_info_array.map(bill_info => bill_info.bill.id),
			advances: this.selected_advances.map(advance => ({ bank_movement_id: advance.bank_movement_id, amount: advance.amount }))
		};

		if (this.selected_advances.length)
		{
			payment_info.provider_advances = provider_advances;
		}

		const request: Observable<any> = has_payment
			? this.rest_payment_info.create(payment_info)
			: this.rest.updatePath('apply_provider_advance', provider_advances);

		this.is_loading = true;

		this.subs.sink = request.subscribe
		({
			next: (response: PaymentInfo) =>
			{
				this.is_loading = false;
				this.showSuccess('El abono se registró correctamente');
				this.onPayment.emit(response);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}
}

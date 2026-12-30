import { Component, EventEmitter, Injector, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { ApplyProviderAdvancesRequest, BillInfo, PaymentInfo } from '../../modules/shared/Models';
import { Bank_Account, Payment, Store, Store_Bank_Account } from '../../modules/shared/RestModels';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { ApplyProviderAdvanceComponent, SelectedProviderAdvance } from '../apply-provider-advance/apply-provider-advance.component';
import { MoneyInputDirective } from '../../directives/money-input.directive';

interface StoreBankAccountInfo
{
	store_bank_account: Store_Bank_Account;
	bank_account: Bank_Account | null;
}

interface CStoreBankAccountInfo extends StoreBankAccountInfo
{
	label_display: string;
}

// Abono a facturas de proveedor (bill); con varias facturas se liquidan en el orden recibido
@Component({
	selector: 'app-add-bill-payment',
	standalone: true,
	imports: [CommonModule, FormsModule, MoneyInputDirective, ApplyProviderAdvanceComponent],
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
	provider_user_id: number | null = null;
	selected_advances: SelectedProviderAdvance[] = [];
	show_advances: boolean = false;
	transaction_type: string | null = null;
	bank_account_id: number | null = null;
	provider_name: string = '';
	concept_display: string = '';
	title_display: string = '';

	store_bank_account_array: CStoreBankAccountInfo[] = [];
	filtered_bank_account_array: CStoreBankAccountInfo[] = [];

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_store_bank_account: Rest<Store_Bank_Account, any> = this.rest.initRest<Store_Bank_Account, any>('store_bank_account');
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
			store_bank_accounts: this.rest_store_bank_account.searchWithRelations
			(
				{ eq: { store_id }, limit: 9999 },
				[this.rest_bank_account.getRelation('bank_account_id')]
			)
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
				this.payment_amount = this.total_to_pay;
				this.provider_user_id = first_bill?.provider_user_id || null;
				this.provider_name = this.bill_info_array[0]?.provider?.name || '';
				this.concept_display = this.getConcept();
				this.title_display = (this.bill_info_array.length === 1 ? 'Abonar a factura ' : 'Abonar a facturas ')
					+ this.bill_info_array.map(bill_info => '#' + (bill_info.bill.folio || bill_info.bill.id)).join(', ');

				this.store_bank_account_array = (response.store_bank_accounts.data || []).map((info: StoreBankAccountInfo) => ({
					...info,
					label_display: info.bank_account ? `${info.bank_account.name} - ${info.bank_account.bank}` : info.store_bank_account.name
				}));
				this.filterBankAccounts();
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

	// Cuentas sin metodo por default sirven para cualquiera
	filterBankAccounts(): void
	{
		this.filtered_bank_account_array = this.store_bank_account_array.filter(info =>
			info.store_bank_account.default_transaction_type == null || info.store_bank_account.default_transaction_type === this.transaction_type
		);

		if (this.bank_account_id && !this.filtered_bank_account_array.some(info => info.store_bank_account.bank_account_id === this.bank_account_id))
		{
			this.bank_account_id = null;
		}
	}

	cancel(): void
	{
		this.onPayment.emit(null);
	}

	setPaymentAmount(amount: number | null): void
	{
		this.payment_amount = amount ?? 0;
	}

	getAdvancesTotal(): number
	{
		return this.selected_advances.reduce((sum, advance) => sum + (advance.amount || 0), 0);
	}

	// El monto en efectivo se ajusta a lo que falta por cubrir tras los anticipos
	onAdvancesChange(advances: SelectedProviderAdvance[]): void
	{
		this.selected_advances = advances;
		this.payment_amount = Math.max(0, Math.round((this.total_to_pay - this.getAdvancesTotal()) * 100) / 100);
	}

	// Los anticipos cubren primero, en el mismo orden que en el back
	getPendingAfterAdvances(): { bill_info: BillInfo, pending: number }[]
	{
		let advances_remaining = this.getAdvancesTotal();

		return this.bill_info_array.map((bill_info) =>
		{
			const pending = Math.round(this.getBillBalance(bill_info) * 100) / 100;
			const covered = Math.min(advances_remaining, pending);
			advances_remaining = Math.round((advances_remaining - covered) * 100) / 100;

			return { bill_info, pending: Math.round((pending - covered) * 100) / 100 };
		});
	}

	makePayment(): void
	{
		if (this.rest.is_offline)
		{
			this.showError('Opcion no soportada todavia');
			return;
		}

		const advances_total = this.getAdvancesTotal();

		if (this.payment_amount + advances_total <= 0)
		{
			this.showError('El monto debe ser mayor a 0');
			return;
		}

		if (this.payment_amount + advances_total > this.total_to_pay + 0.01)
		{
			this.showError('El pago es mayor a lo pendiente');
			return;
		}

		for (const advance of this.selected_advances)
		{
			if (!advance.amount || advance.amount <= 0)
			{
				this.showError('El anticipo necesita un monto mayor a 0');
				return;
			}
			if (advance.amount > advance.available_amount)
			{
				this.showError('El anticipo solo tiene $' + advance.available_amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' disponibles');
				return;
			}
		}

		const provider_advances: ApplyProviderAdvancesRequest = {
			bill_ids: this.bill_info_array.map(bill_info => bill_info.bill.id),
			advances: this.selected_advances.map(advance => ({ bank_movement_id: advance.bank_movement_id, amount: advance.amount }))
		};

		// Solo anticipos: no hay pago en efectivo, se aplican directo
		if (!(this.payment_amount > 0) && this.selected_advances.length)
		{
			this.is_loading = true;

			this.subs.sink = this.rest.applyProviderAdvances(provider_advances).subscribe
			({
				next: (response: any) =>
				{
					this.is_loading = false;
					this.showSuccess('Los anticipos se aplicaron correctamente');
					this.onPayment.emit(response as PaymentInfo);
				},
				error: (error) =>
				{
					this.is_loading = false;
					this.showError(error);
				}
			});
			return;
		}

		if (!this.transaction_type)
		{
			this.showError('Selecciona el método de pago');
			return;
		}

		if (this.store_bank_account_array.length > 0 && !this.bank_account_id)
		{
			this.showError('Selecciona la cuenta de donde sale el dinero');
			return;
		}

		const first_bill = this.bill_info_array[0].bill;
		let remaining = this.payment_amount;
		const bank_movement_bills: any[] = [];

		for (const pending_bill of this.getPendingAfterAdvances())
		{
			if (remaining <= 0.003)
			{
				break;
			}

			const bill_info = pending_bill.bill_info;
			const bill_balance = pending_bill.pending;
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

		if (this.selected_advances.length)
		{
			payment_info.provider_advances = provider_advances;
		}

		this.is_loading = true;

		this.subs.sink = this.rest_payment_info.create(payment_info).subscribe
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

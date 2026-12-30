import { Component, Injector, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { filter, mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Order, Payment, User } from '../../modules/shared/RestModels';
import { MovementInfo, OrderInfo, PaymentInfo } from '../../modules/shared/Models';
import { Rest } from '../../modules/shared/services/Rest';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { SearchClientsComponent } from '../../components/search-clients/search-clients.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

interface CSelectableOrder extends OrderInfo
{
	selected: boolean;
	pending: number;
	manual_remaining?: number;
	total_net: number;
	client_display: string;
	store_display: string;
	cashier_display: string;
	price_display: string;
	status_display: string;
	status_class: string;
	date_value: Date;
}

interface CClientGroup
{
	client: User;
	order_array: CSelectableOrder[];
	selected_count: number;
	pending_total: number;
	currency_id: string;
	all_selected: boolean;
	is_payer: boolean;
}

type CTransactionType = 'CASH' | 'TRANSFER' | 'CHECK' | 'CREDIT_CARD' | 'DEBIT_CARD';

export type AllocationMode = 'SECUENCIAL' | 'SALDAR_PRIMERO' | 'MANUAL';

const TRANSACTION_LABEL: Record<CTransactionType, string> =
{
	CASH: 'Efectivo',
	TRANSFER: 'Transferencia',
	CHECK: 'Cheque',
	CREDIT_CARD: 'Tarjeta Crédito',
	DEBIT_CARD: 'Tarjeta Débito'
};

@Component({
	selector: 'app-multi-client-payment',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ModalComponent, SearchClientsComponent, ShortDatePipe],
	templateUrl: './multi-client-payment.component.html',
	styleUrl: './multi-client-payment.component.css'
})
export class MultiClientPaymentComponent extends BaseComponent implements OnInit
{
	rest_order_info: Rest<Order, OrderInfo> = this.rest.initRest<Order, OrderInfo>('order_info');
	rest_payment_info: Rest<Payment, PaymentInfo> = this.rest.initRest<Payment, PaymentInfo>('payment_info');

	client_group_array: CClientGroup[] = [];
	total_selected_count: number = 0;
	grand_total: number = 0;
	grand_currency_id: string = '';
	currency_mismatch: boolean = false;
	validation_error: string | null = null;
	can_pay: boolean = false;
	all_selected_global: boolean = false;
	payer_name: string = '';

	payer_user_id: number | null = null;
	transaction_type: CTransactionType = 'TRANSFER';
	receive_amount: number = 0;
	receive_edited: boolean = false;
	reference: string = '';
	origin_bank_name: string = '';
	card_ending: string = '';
	payment_amount: number = 0;
	change_amount: number = 0;
	remaining_amount: number = 0;
	status_label: string = 'Restan';
	status_amount: number = 0;

	created_payment_id: number | null = null;
	created_payment_amount: number = 0;
	created_payment_currency_id: string = '';
	load_error: string | null = null;
	show_payment: boolean = false;

	transaction_type_array: { value: CTransactionType; label: string }[] = [];

	allocation_mode: AllocationMode = 'SECUENCIAL';
	allocation_mode_array: { value: AllocationMode; label: string }[] = [];
	manual_amount_map: Record<number, number> = {};
	manual_order_array: CSelectableOrder[] = [];
	manual_total_display: number = 0;
	manual_remaining_display: number = 0;

	constructor(injector: Injector)
	{
		super(injector);
	}

	ngOnInit(): void
	{
		this.path = '/multi-client-payment';
		this.setTitle('Abono a Ordenes de Multiples Clientes');
		this.is_loading = false;
		this.transaction_type_array = (Object.keys(TRANSACTION_LABEL) as CTransactionType[])
			.map((value) => ({ value, label: TRANSACTION_LABEL[value] }));

		this.allocation_mode_array = [
			{ value: 'SECUENCIAL', label: 'Automático por creación (ID)' },
			{ value: 'SALDAR_PRIMERO', label: 'Saldar primero (menor saldo)' },
			{ value: 'MANUAL', label: 'Manual por orden' }
		];
	}

	pendingOf(order_info: OrderInfo): number
	{
		return Utils.truncate(Math.max(0, order_info.order.total - (order_info.order.amount_paid + order_info.order.discount) - (Number(order_info.returns_total) || 0)), 2);
	}

	getCSelectableOrder(user: User, order_info: OrderInfo): CSelectableOrder
	{
		let is_partial = order_info.order.paid_status === 'PARTIALLY_PAID';

		return {
			...order_info,
			selected: true,
			pending: this.pendingOf(order_info),
			total_net: Utils.truncate(order_info.order.total - order_info.order.discount, 2),
			client_display: user.name || order_info.order.client_name || 'Sin cliente',
			store_display: order_info.store?.name || '',
			cashier_display: order_info.cashier?.name || '',
			price_display: order_info.price_type?.name || '',
			status_display: is_partial ? 'Parcial' : 'Pendiente',
			status_class: is_partial ? 'badge bg-info' : 'badge bg-warning text-dark',
			date_value: order_info.order.closed_timestamp || order_info.order.created
		};
	}

	onClientSelected(user: User | null): void
	{
		if (!user || user.id == null)
			return;

		if (this.client_group_array.some((group) => group.client.id === user.id))
		{
			this.showError('El cliente ya esta agregado');
			return;
		}

		this.is_loading = true;
		this.load_error = null;

		let search = this.getEmptySearch();
		search.eq = { client_user_id: user.id } as Partial<Order>;
		search.different = { paid_status: 'PAID' } as Partial<Order>;
		search.sort_order = ['id_DESC'];
		search.limit = 5000;

		this.subs.sink = this.rest_order_info.search(search).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.addClientOrders(user, response.data || []);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.load_error = 'No se pudieron cargar las ordenes del cliente';
				this.showError(error);
			}
		});
	}

	addClientOrders(user: User, order_array: OrderInfo[]): void
	{
		let pending_array: CSelectableOrder[] = order_array
			.filter((order_info) => order_info.order.status === 'CLOSED' && this.pendingOf(order_info) > 0.009)
			.map((order_info) => this.getCSelectableOrder(user, order_info));

		if (pending_array.length === 0)
		{
			this.showError('El cliente no tiene ordenes pendientes');
			return;
		}

		for (let order of pending_array)
			this.manual_amount_map[order.order.id] = 0;

		this.client_group_array.push({
			client: user,
			order_array: pending_array,
			selected_count: 0,
			pending_total: 0,
			currency_id: '',
			all_selected: true,
			is_payer: false
		});
		this.recalc();
	}

	removeClient(group: CClientGroup): void
	{
		this.client_group_array = this.client_group_array.filter((item) => item !== group);
		this.recalc();
	}

	toggleOrder(group: CClientGroup, order: CSelectableOrder): void
	{
		order.selected = !order.selected;
		this.recalcGroup(group);
		this.recalcGlobal();
	}

	toggleAllGroup(group: CClientGroup, value: boolean): void
	{
		for (let order of group.order_array)
			order.selected = value;

		this.recalcGroup(group);
		this.recalcGlobal();
	}

	toggleAllOrders(value: boolean): void
	{
		for (let group of this.client_group_array)
		{
			for (let order of group.order_array)
				order.selected = value;

			this.recalcGroup(group);
		}

		this.recalcGlobal();
	}

	setPayer(group: CClientGroup): void
	{
		this.payer_user_id = group.client.id;
		this.recalcGlobal();
	}

	recalcGroup(group: CClientGroup): void
	{
		let selected_array = group.order_array.filter((order) => order.selected);
		group.selected_count = selected_array.length;
		group.pending_total = Utils.truncate(selected_array.reduce((sum, order) => sum + order.pending, 0), 2);
		group.currency_id = selected_array.length ? selected_array[0].order.currency_id : '';
		group.all_selected = group.order_array.length > 0 && selected_array.length === group.order_array.length;
	}

	recalc(): void
	{
		for (let group of this.client_group_array)
			this.recalcGroup(group);

		this.recalcGlobal();
	}

	recalcGlobal(): void
	{
		let selected_array: CSelectableOrder[] = [];
		for (let group of this.client_group_array)
			for (let order of group.order_array)
				if (order.selected)
					selected_array.push(order);

		this.total_selected_count = selected_array.length;
		this.grand_total = Utils.truncate(selected_array.reduce((sum, order) => sum + order.pending, 0), 2);
		this.grand_currency_id = selected_array.length ? selected_array[0].order.currency_id : '';

		let currency_set = new Set(selected_array.map((order) => order.order.currency_id));
		this.currency_mismatch = currency_set.size > 1;

		if (this.payer_user_id == null || !this.client_group_array.some((group) => group.client.id === this.payer_user_id))
		{
			this.payer_user_id = this.client_group_array.length ? this.client_group_array[0].client.id : null;
		}

		let payer_group = this.client_group_array.find((group) => group.client.id === this.payer_user_id) || null;
		this.payer_name = payer_group ? payer_group.client.name : '';

		for (let group of this.client_group_array)
			group.is_payer = group.client.id === this.payer_user_id;

		let total_orders = this.client_group_array.reduce((sum, group) => sum + group.order_array.length, 0);
		this.all_selected_global = total_orders > 0 && this.total_selected_count === total_orders;

		if (this.grand_total === 0)
		{
			this.receive_amount = 0;
			this.receive_edited = false;
		}
		else if (!this.receive_edited)
		{
			this.receive_amount = this.grand_total;
		}

		this.updatePaymentDerived();
		this.validateSelection();
	}

	validateSelection(): void
	{
		this.validation_error = null;
		this.can_pay = false;

		if (this.total_selected_count === 0)
		{
			this.validation_error = 'Seleccione al menos una orden';
			return;
		}

		if (this.currency_mismatch)
		{
			this.validation_error = 'Todas las ordenes seleccionadas deben ser de la misma moneda';
			return;
		}

		this.can_pay = true;
	}

	getSelectedOrders(): CSelectableOrder[]
	{
		let selected_array: CSelectableOrder[] = [];
		for (let group of this.client_group_array)
			for (let order of group.order_array)
				if (order.selected)
					selected_array.push(order);
		return selected_array;
	}

	getSortedOrdersForAllocation(selected_array: CSelectableOrder[]): CSelectableOrder[]
	{
		let list = selected_array.slice();

		if (this.allocation_mode == 'SALDAR_PRIMERO')
		{
			list.sort((a, b) =>
			{
				if (a.pending != b.pending)
					return a.pending - b.pending;

				return a.order.id - b.order.id;
			});
			return list;
		}

		list.sort((a, b) => a.order.id - b.order.id);
		return list;
	}

	getManualTotal(): number
	{
		let total = 0;
		for (let order of this.getSelectedOrders())
			total += Number(this.manual_amount_map[order.order.id]) || 0;
		return Utils.truncate(total, 2);
	}

	setAllocationMode(mode: AllocationMode): void
	{
		this.allocation_mode = mode;
		this.updatePaymentDerived();
	}

	onManualAmountChange(order: CSelectableOrder, value: any): void
	{
		let amount = Number(value) || 0;

		if (amount < 0)
			amount = 0;

		if (amount > order.pending)
			amount = Math.floor(order.pending * 100) / 100;

		this.manual_amount_map[order.order.id] = Math.floor(amount * 100) / 100;
		this.updatePaymentDerived();
	}

	fillManualAll(): void
	{
		for (let order of this.getSelectedOrders())
			this.manual_amount_map[order.order.id] = Math.floor(order.pending * 100) / 100;

		this.updatePaymentDerived();
	}

	clearManualAmounts(): void
	{
		for (let order of this.getSelectedOrders())
			this.manual_amount_map[order.order.id] = 0;

		this.updatePaymentDerived();
	}

	validateManualAmounts(): string | null
	{
		let manual_total = this.getManualTotal();

		if (manual_total < 0.01)
			return 'Ingrese el monto a abonar en al menos una orden';

		for (let order of this.getSelectedOrders())
		{
			let amount = Number(this.manual_amount_map[order.order.id]) || 0;

			if (amount < -0.009)
				return 'El monto de la orden ' + order.order.id + ' no puede ser negativo';

			if (amount - order.pending > 0.009)
				return 'El monto de la orden ' + order.order.id + ' supera su saldo de ' + order.pending;
		}

		if (manual_total - this.grand_total > 0.009)
			return 'La suma de los montos supera el total a pagar';

		return null;
	}

	updatePaymentDerived(): void
	{
		this.manual_order_array = this.getSelectedOrders()
			.map((order) => ({ ...order, manual_remaining: Utils.truncate(order.pending - (Number(this.manual_amount_map[order.order.id]) || 0), 2) }))
			.sort((a, b) => a.order.id - b.order.id);
		this.manual_total_display = this.getManualTotal();
		this.manual_remaining_display = Utils.truncate(this.grand_total - this.manual_total_display, 2);

		if (this.allocation_mode == 'MANUAL')
		{
			this.payment_amount = Utils.truncate(Math.min(this.manual_total_display, this.grand_total), 2);
			this.change_amount = 0;
			this.remaining_amount = Utils.truncate(Math.max(0, this.grand_total - this.payment_amount), 2);
			this.status_label = 'Restan';
			this.status_amount = this.remaining_amount;
			return;
		}

		let receive = Utils.truncate(Number(this.receive_amount) || 0, 2);

		if (receive >= this.grand_total)
		{
			this.payment_amount = this.grand_total;
			this.change_amount = Utils.truncate(receive - this.grand_total, 2);
			this.remaining_amount = 0;
			this.status_label = receive > this.grand_total ? 'Cambio' : 'Cubierto';
			this.status_amount = receive > this.grand_total ? this.change_amount : 0;
			return;
		}

		this.payment_amount = receive;
		this.change_amount = 0;
		this.remaining_amount = Utils.truncate(this.grand_total - receive, 2);
		this.status_label = 'Restan';
		this.status_amount = this.remaining_amount;
	}

	onReceiveChange(): void
	{
		this.receive_edited = true;
		this.updatePaymentDerived();
	}

	setExactAmount(): void
	{
		this.receive_amount = this.grand_total;
		this.receive_edited = false;
		this.updatePaymentDerived();
	}

	validatePaymentForm(): string | null
	{
		if (!this.can_pay)
			return this.validation_error || 'Seleccione ordenes de la misma moneda';

		if (this.payer_user_id == null)
			return 'Seleccione el cliente que paga';

		if (this.allocation_mode == 'MANUAL')
		{
			let manual_error = this.validateManualAmounts();
			if (manual_error)
				return manual_error;
		}
		else if (!(this.receive_amount > 0))
			return 'Capture el monto recibido';

		if (this.transaction_type === 'TRANSFER' || this.transaction_type === 'CHECK')
		{
			if (!this.reference.trim())
				return 'Capture la referencia del pago';
		}

		if (this.transaction_type === 'TRANSFER' && !this.origin_bank_name.trim())
			return 'Capture el banco de origen';

		if ((this.transaction_type === 'CREDIT_CARD' || this.transaction_type === 'DEBIT_CARD') && !this.card_ending.trim())
			return 'Capture la terminacion de la tarjeta';

		return null;
	}

	makePayment(evt: Event): void
	{
		evt.preventDefault();

		let form_error = this.validatePaymentForm();
		if (form_error)
		{
			this.showError(form_error);
			return;
		}

		let summary = this.client_group_array
			.filter((group) => group.selected_count > 0)
			.map((group) => `${group.client.name}: ${group.selected_count} ordenes`)
			.join(', ');

		this.subs.sink = this.confirmation
			.showConfirmAlert(
				{ total: this.payment_amount, currency: this.grand_currency_id },
				'Registrar pago multi-cliente',
				`Se registrara un solo pago de ${this.payment_amount} ${this.grand_currency_id} que cubre: ${summary}. Esta seguro?`
			)
			.pipe(
				filter((response) => response.accepted),
				mergeMap(() => this.rest_payment_info.create(this.buildPaymentInfo() as Partial<PaymentInfo>))
			)
			.subscribe({
				next: (response) =>
				{
					this.is_loading = false;
					this.show_payment = false;
					this.created_payment_id = response.payment.id;
					this.created_payment_amount = response.payment.payment_amount;
					this.created_payment_currency_id = response.payment.currency_id;
					this.showSuccess('El pago se registro correctamente');
					this.resetAfterPayment();
				},
				error: (error) => this.showError(error)
			});
	}

	buildPaymentInfo(): { movements: MovementInfo[]; payment: Partial<Payment> & { received_amount: number; payment_amount: number; change_amount: number } }
	{
		let is_manual = this.allocation_mode == 'MANUAL';
		let receive = is_manual ? this.getManualTotal() : Utils.truncate(Number(this.receive_amount) || 0, 2);
		let selected_array = this.getSelectedOrders();

		if (!is_manual)
			selected_array = this.getSortedOrdersForAllocation(selected_array);
		else
			selected_array.sort((a, b) => a.order.id - b.order.id);

		let bank_movement = GetEmpty.bank_movement();
		let remaining = receive;
		let order_entries = [];

		for (let order of selected_array)
		{
			let take: number;

			if (is_manual)
			{
				take = Number(this.manual_amount_map[order.order.id]) || 0;
				if (take > order.pending)
					take = order.pending;
				take = Math.floor(take * 100) / 100;

				if (take <= 0.003)
					continue;
			}
			else
			{
				if (remaining <= 0.003)
					break;

				take = Math.min(remaining, order.pending);
				take = Math.floor(take * 100) / 100;
				remaining = Utils.truncate(remaining - take, 2);
			}

			order_entries.push({
				order_id: order.order.id,
				currency_amount: take,
				amount: take,
				currency_id: order.order.currency_id,
				exchange_rate: 1,
				status: 'ACTIVE' as const
			});
		}

		let payment_amount = Utils.truncate(Math.min(receive, this.grand_total), 2);

		let movement: MovementInfo = {
			bank_movement: {
				...bank_movement,
				transaction_type: this.transaction_type,
				client_user_id: this.payer_user_id,
				currency_id: this.grand_currency_id,
				exchange_rate: 1,
				total: payment_amount,
				amount_received: receive,
				reference: this.reference.trim() || null,
				origin_bank_name: this.origin_bank_name.trim() || null,
				card_ending: this.card_ending.trim() || null,
				status: 'ACTIVE',
				type: 'income'
			},
			bank_movement_orders: order_entries as MovementInfo['bank_movement_orders'],
			bank_movement_bills: []
		};

		return {
			movements: [movement],
			payment: {
				type: 'income',
				tag: 'PAYMENT',
				currency_id: this.grand_currency_id,
				exchange_rate: 1,
				payment_amount,
				received_amount: receive,
				change_amount: is_manual ? 0 : Utils.truncate(Math.max(0, receive - this.grand_total), 2),
				paid_by_user_id: this.payer_user_id,
				facturado: 'NO',
				sync_id: this.rest.getSyncId(),
				sat_pdf_attachment_id: null,
				sat_factura_id: null,
				sat_xml_attachment_id: null
			}
		};
	}

	resetAfterPayment(): void
	{
		this.client_group_array = [];
		this.allocation_mode = 'SECUENCIAL';
		this.manual_amount_map = {};
		this.payer_user_id = null;
		this.receive_amount = 0;
		this.receive_edited = false;
		this.reference = '';
		this.origin_bank_name = '';
		this.card_ending = '';
		this.recalcGlobal();
	}

	startNewPayment(): void
	{
		this.created_payment_id = null;
		this.created_payment_amount = 0;
		this.created_payment_currency_id = '';
	}
}

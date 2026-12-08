import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

import { BaseComponent } from '../../modules/shared/base/base.component';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { Rest, SearchObject } from '../../modules/shared/services/Rest';
import { Billing_Data, Order, Price_Type, Store, User } from '../../modules/shared/RestModels';
import { OrderInfo, PaymentInfo } from '../../modules/shared/Models';
import { Utils } from '../../modules/shared/Utils';

export interface CustomOrderInfo extends OrderInfo
{
	checked: boolean;
	disabled: boolean;
	client_name: string;
	price_type_name: string;
	paid_cash: boolean;
	paid_card: boolean;
	paid_transfer: boolean;
	paid_check: boolean;
	link: (string|number)[];
}

@Component({
	selector: 'app-facturar-periodo-por-item',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ModalComponent],
	templateUrl: './facturar-periodo-por-item.component.html',
	styleUrl: './facturar-periodo-por-item.component.css'
})
export class FacturarPeriodoPorItemComponent extends BaseComponent implements OnInit
{
	order_search: SearchObject<Order> = this.getEmptySearch();
	order_info_array: CustomOrderInfo[] = [];
	store_array: Store[] = [];
	store_dictionary: Record<number, Store> = {};
	price_type_array: Price_Type[] = [];
	price_type_dictionary: Record<number, Price_Type> = {};
	cashier_user_array: User[] = [];
	billing_data_array: Billing_Data[] = [];
	payment_info_array: PaymentInfo[] = [];

	all_checked: boolean = true;
	order_total: number = 0;
	ieps_total: number = 0;
	iva_total: number = 0;
	total_facturacion: number = 0;
	ieps_seleccionado: number = 0;

	fecha_inicial: string = '';
	fecha_final: string = '';
	store_id: number = 1;

	show_facturar_periodo: boolean = false;
	selected_billing_data_id: number | '' = '';
	sat_serie: string = 'A';
	sat_forma_de_pago: string = '01';
	codigo_periocidad: string = '04';
	codigo_mes: string = '';
	anio: string = '';
	years_array: string[] = [];
	tax_percent: string = '';
	transaction: string = '';
	lugar_de_expedicion: string = '';

	rest_order_info: Rest<Order, OrderInfo> = this.rest.initRest<Order, OrderInfo>('order_info');
	rest_store: Rest<Store, Store> = this.rest.initRest<Store, Store>('store');
	rest_billing_data: Rest<Billing_Data, Billing_Data> = this.rest.initRest<Billing_Data, Billing_Data>('billing_data');
	rest_price_type: Rest<Price_Type, Price_Type> = this.rest.initRest<Price_Type, Price_Type>('price_type');
	rest_user: Rest<User, User> = this.rest.initRest<User, User>('user');
	rest_payment_info: Rest<any, PaymentInfo> = this.rest.initRest<any, PaymentInfo>('payment_info');

	ngOnInit(): void
	{
		this.path = '/facturar-periodo-por-item';
		this.setTitle('Facturación por Periodo por Ítem');

		let year_date = new Date();
		year_date.setFullYear(year_date.getFullYear() - 1);
		for (let i = 0; i < 3; i++)
		{
			this.years_array.push('' + (year_date.getFullYear() + i));
		}

		this.subs.sink = this.route.queryParamMap.pipe(
			mergeMap((query_params) =>
			{
				let fields = [
					'id', 'client_user_id', 'cashier_user_id', 'store_id', 'shipping_address_id',
					'price_type_id', 'status', 'type', 'client_name', 'total', 'subtotal', 'tax', 'amount_paid',
					'address', 'suburb', 'city', 'state', 'zipcode', 'name', 'created_by_user_id',
					'delivery_status', 'updated_by_user_id', 'closed_timestamp', 'updated', 'tax_percent', 'currency_id',
					'sat_factura_id', 'sat_ieps', 'discount', 'service_type', 'created'
				];
				let extra_keys = ['transaction_type', 'publico_general'];

				this.order_search = this.getSearch<Order>(query_params, fields, extra_keys);
				this.is_loading = true;
				this.current_page = 0;

				if (!this.order_search.ge.closed_timestamp)
				{
					let d = new Date();
					d.setHours(0, 0, 0, 0);
					this.order_search.ge.closed_timestamp = d;
				}

				if (this.order_search.eq.store_id)
				{
					this.store_id = this.order_search.eq.store_id;
				}

				this.fecha_inicial = Utils.getLocalMysqlStringFromDate(this.order_search.ge.closed_timestamp);

				if (!this.order_search.le.closed_timestamp)
				{
					let d = Utils.getEndOfMonth(this.order_search.ge.closed_timestamp);
					this.order_search.le.closed_timestamp = d;
				}

				this.fecha_final = Utils.getLocalMysqlStringFromDate(this.order_search.le.closed_timestamp);

				this.order_search.csv.status = ['CLOSED'];
				this.order_search.is_null = ['sat_factura_id'];
				this.order_search.eq.paid_status = 'PAID' as any;
				this.order_search.sort_order = ['id_DESC'];
				this.sat_serie = 'A';

				if (this.order_search.search_extra['publico_general'])
				{
					this.order_search.is_null = ['client_user_id', 'sat_factura_id'];
				}

				let store_obs = this.store_array.length > 0
					? of({ data: this.store_array, total: this.store_array.length })
					: this.rest_store.search({ limit: 999999, eq: { sales_enabled: 1 }, sort_order: ['name_ASC'] });

				let price_type_obs = this.price_type_array.length > 0
					? of({ data: this.price_type_array, total: this.price_type_array.length })
					: this.rest_price_type.search({ limit: 999999 });

				let user_obs = this.cashier_user_array.length > 0
					? of({ data: this.cashier_user_array, total: this.cashier_user_array.length })
					: this.rest_user.search({ limit: 9999, eq: { type: 'USER' }, sort_order: ['name_ASC'] });

				let billing_obs = this.billing_data_array.length > 0
					? of({ data: this.billing_data_array, total: this.billing_data_array.length })
					: this.rest_billing_data.search({ limit: 999999 });

				return forkJoin({
					orders: this.rest_order_info.searchAll(this.order_search, 100, true),
					store: store_obs,
					price_type: price_type_obs,
					users: user_obs,
					billing_data: billing_obs
				});
			}),
			mergeMap((response) =>
			{
				let ids = response.orders.data.map(i => i.order.id).sort((a, b) => a - b);
				let order_ids = ids.join(',');

				let payment_obs = ids.length == 0
					? of({ data: [], total: 0 })
					: this.rest_payment_info.searchAll({ limit: 100, search_extra: { order_id: order_ids }, page: 0 } as any, 100, true);

				return forkJoin({
					payments: payment_obs,
					orders: of(response.orders),
					store: of(response.store),
					price_type: of(response.price_type),
					users: of(response.users),
					billing_data: of(response.billing_data)
				});
			})
		).subscribe({
			next: (responses) =>
			{
				this.transaction = 'fg-' + Date.now();
				this.store_array = responses.store.data;
				this.store_array.forEach(store => this.store_dictionary[store.id] = store);
				this.price_type_array = responses.price_type.data;
				this.price_type_array.forEach(pt => this.price_type_dictionary[pt.id] = pt);
				this.billing_data_array = responses.billing_data.data;
				this.cashier_user_array = responses.users.data;
				this.payment_info_array = responses.payments.data;

				let store = this.store_array.find(s => s.id == (this.rest.user?.store_id || this.store_id)) || this.store_array[0];
				if (store)
				{
					this.store_id = store.id;
					this.sat_serie = (store as any).default_sat_serie || 'A';
					let billing_data = this.billing_data_array.find(bd => bd.id == (store as any).default_billing_data_id);
					if (billing_data) this.selected_billing_data_id = billing_data.id;
					else if (this.billing_data_array.length) this.selected_billing_data_id = this.billing_data_array[0].id;
				}

				let order_data = responses.orders.data;
				this.order_total = order_data.reduce((p, c) => p + (c.order.total - c.order.discount), 0);
				this.ieps_total = order_data.reduce((t, o) => t + (o.order.sat_ieps || 0), 0);
				this.iva_total = order_data.reduce((t, o) => t + (o.order.tax || 0), 0);

				this.order_info_array = order_data.map(oi => this.getCustomOrderInfo(oi));
				this.is_loading = false;
				this.updateSelectedTotal();
			},
			error: (error) => this.showError(error)
		});
	}

	getCustomOrderInfo(order_info: OrderInfo): CustomOrderInfo
	{
		let payments = this.payment_info_array.filter(payment =>
			payment.movements.some((bm: any) => bm.bank_movement_orders.some((bmo: any) => bmo.order_id == order_info.order.id))
		);
		let paid_cash = payments.some(pi => this.testPaymentMethod('CASH', pi, order_info.order.id));
		let paid_card = payments.some(pi => this.testPaymentMethod('CREDIT_CARD', pi, order_info.order.id)) ||
			payments.some(pi => this.testPaymentMethod('DEBIT_CARD', pi, order_info.order.id));
		let paid_transfer = payments.some(pi => this.testPaymentMethod('TRANSFER', pi, order_info.order.id));
		let paid_check = payments.some(pi => this.testPaymentMethod('CHECK', pi, order_info.order.id));

		let price_type = this.price_type_dictionary[order_info.order.price_type_id];
		return {
			...order_info,
			paid_cash,
			paid_card,
			paid_transfer,
			paid_check,
			disabled: false,
			checked: !(order_info.order.sat_factura_id != null),
			price_type_name: price_type?.name || '',
			client_name: (order_info.client?.name || order_info.order.client_name || '').toUpperCase(),
			link: order_info.order.status == 'CLOSED' || order_info.order.status == 'CANCELLED'
				? ['/view-order', order_info.order.id]
				: ['/view-order', order_info.order.id]
		};
	}

	testPaymentMethod(method: string, payment_info: PaymentInfo, order_id: number)
	{
		return payment_info.movements.some((bm: any) =>
		{
			if (bm.bank_movement_orders.some((bmo: any) => bmo.order_id == order_id))
			{
				return bm.bank_movement.transaction_type == method;
			}
			return false;
		});
	}

	togglePublicoGeneral(evt: Event)
	{
		let checkbox = evt.target as HTMLInputElement;
		this.order_search.search_extra['publico_general'] = checkbox.checked ? '1' : null;
	}

	toggleAll()
	{
		this.all_checked = !this.order_info_array.some(oi => !oi.checked);
		this.all_checked = !this.all_checked;
		for (let oi of this.order_info_array)
		{
			if (oi.disabled) continue;
			oi.checked = this.all_checked;
		}
		this.updateSelectedTotal();
	}

	clickedOnOrder(order_info: CustomOrderInfo)
	{
		order_info.checked = !order_info.checked;
		if (!order_info.checked)
		{
			this.all_checked = false;
		}
		else
		{
			this.all_checked = !this.order_info_array.some(oi => !oi.checked);
		}
		this.updateSelectedTotal();
	}

	updateSelectedTotal()
	{
		let total = 0;
		let ieps_total = 0;
		for (let oi of this.order_info_array)
		{
			if (oi.checked)
			{
				total += (oi.order.total - oi.order.discount);
				ieps_total += (oi.order.sat_ieps || 0);
			}
		}
		this.total_facturacion = total;
		this.ieps_seleccionado = ieps_total;
	}

	showFacturar()
	{
		this.show_facturar_periodo = true;
	}

	facturarPeriodo(evt: Event)
	{
		evt.preventDefault();

		let ids = this.order_info_array
			.filter(oi => !oi.disabled && oi.checked)
			.map(i => i.order.id)
			.join(',');

		let store = this.store_array.find(s => s.id == this.store_id) || null;
		if (!store)
		{
			this.showError('No se encontró la sucursal seleccionada');
			return;
		}
		if (!ids)
		{
			this.showError('Selecciona al menos una orden');
			return;
		}
		if (!this.selected_billing_data_id)
		{
			this.showError('Selecciona datos de facturación');
			return;
		}
		if (!this.sat_serie?.trim())
		{
			this.showError('La serie no puede ser vacía');
			return;
		}
		if (!this.codigo_periocidad || !this.codigo_mes || !this.anio)
		{
			this.showError('Completa periodicidad, mes y año');
			return;
		}

		this.is_loading = true;

		let payload: any = {
			order_ids: ids,
			store_id: store.id,
			billing_data_id: this.selected_billing_data_id,
			serie: this.sat_serie,
			codigo_mes: this.codigo_mes,
			codigo_periocidad: this.codigo_periocidad,
			currency_id: (this.order_search.eq.currency_id as any) || 'MXN',
			anio: this.anio,
			transaccion: this.transaction,
			forma_de_pago: this.sat_forma_de_pago,
			lugar_de_expedicion: this.lugar_de_expedicion || undefined
		};

		// tax_percent es opcional en el backend: si se omite, usa el tax_percent de la primera orden.
		// Enviar como porcentaje (ej. 16, no 0.16). No se usa para el cálculo por concepto (viene de order/item).
		if (this.tax_percent !== null && this.tax_percent !== undefined && this.tax_percent !== '')
		{
			let tax_percent_number = Number(this.tax_percent);
			if (!isNaN(tax_percent_number))
			{
				payload.tax_percent = tax_percent_number;
			}
		}

		this.subs.sink = this.rest.httpPost('facturar_periodo_por_item.php', payload).subscribe({
			next: () =>
			{
				this.is_loading = false;
				this.showSuccess('Se facturó correctamente por ítem');
				this.show_facturar_periodo = false;
				this.search(this.order_search);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Order, Payment, Store, User } from '../../modules/shared/RestModels';
import { OrderItemInfo, OrderInfo, PaymentInfo } from '../../modules/shared/Models';
import { Rest, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ExcelUtils } from '../../classes/ExcelUtils';

interface CustomItem extends OrderItemInfo
{
	delivered_qty: number;
	refunded_qty: number;
	refunded_amount: number;
	delivered_amount: number;
	net_delivered_amount: number;
}

interface CustomClientOrder
{
	client: User | null;
	total_sales: number;
	custom_item_array: CustomItem[];
	total_paid: number;
	total_refund: number;
	total_discount: number;
}

@Component({
	selector: 'app-report-client-refunds',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './report-client-refunds.component.html',
	styleUrl: './report-client-refunds.component.css'
})
export class ReportClientRefundsComponent extends BaseComponent implements OnInit
{
	custom_client_order_array: CustomClientOrder[] = [];
	store_array: Store[] = [];
	start_date: string = '';
	end_date: string = '';

	order_search: SearchObject<Order> = this.getEmptySearch();

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_order_info: Rest<Order, OrderInfo> = this.rest.initRest<Order, OrderInfo>('order_info');
	rest_payment_info: Rest<Payment, PaymentInfo> = this.rest.initRest<Payment, PaymentInfo>('payment_info');

	ngOnInit(): void
	{
		this.path = '/report-client-refunds';
		this.setTitle('Devoluciones Por Cliente');
		this.is_loading = true;

		let stores_obx = this.store_array.length
			? of({ data: this.store_array, total: this.store_array.length })
			: this.rest_store.search({ limit: 999999 });

		this.subs.sink = this.getQueryParamObservable().pipe
		(
			mergeMap((response) =>
			{
				let fields = ['user_id', 'store_id', 'created', 'system_activated'];
				let extra_fields: string[] = ['date', 'start', 'end'];

				let payment_search: SearchObject<Payment> = this.getEmptySearch();
				let order_search: SearchObject<Order> = this.getSearch(response[0], fields, extra_fields);

				if (!order_search.eq.store_id)
				{
					order_search.eq.store_id = this.rest.user?.store_id ?? undefined;
					payment_search.eq.store_id = this.rest.user?.store_id ?? undefined;
				}

				let start_date = new Date();
				let end_date = new Date();

				start_date.setHours(0, 0, 0, 0);

				if (order_search.search_extra['start'])
				{
					this.start_date = order_search.search_extra['start'] as string;
				}
				else
				{
					order_search.search_extra['start'] = Utils.getLocalMysqlStringFromDate(start_date).substring(0, 10);
					this.start_date = order_search.search_extra['start'];
				}

				if (order_search.search_extra['end'])
				{
					this.end_date = order_search.search_extra['end'] as string;
				}
				else
				{
					this.end_date = this.start_date;
					order_search.search_extra['end'] = Utils.getLocalMysqlStringFromDate(start_date).substring(0, 10);
				}

				start_date = Utils.getDateFromLocalMysqlString(this.start_date);
				start_date.setHours(0, 0, 0, 0);

				end_date = Utils.getDateFromLocalMysqlString(this.end_date);
				end_date.setHours(23, 59, 59, 999);

				this.order_search.search_extra['start'] = this.start_date;
				this.order_search.search_extra['end'] = this.end_date;

				order_search.limit = 999999;
				order_search.ge.created = start_date;
				order_search.le.created = end_date;
				order_search.eq.status = 'CLOSED';

				payment_search.ge.created = start_date;
				payment_search.le.created = end_date;
				payment_search.eq.store_id = order_search.eq.store_id;
				payment_search.limit = 99999;

				this.order_search = order_search;

				return forkJoin
				({
					orders: this.rest_order_info.search(order_search),
					payments: this.rest_payment_info.search(payment_search),
					stores: stores_obx
				});
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				this.store_array = response.stores.data;

				let clients: CustomClientOrder[] = [];

				for (let order_info of response.orders.data)
				{
					let client = clients.find((c) =>
					{
						if (c.client == null && order_info.client == null)
							return true;

						if (c.client == null)
							return false;

						return order_info.order.client_user_id == c.client.id;
					});

					if (client == undefined)
					{
						client =
						{
							client: order_info.client || null,
							total_sales: 0,
							custom_item_array: [],
							total_paid: 0,
							total_refund: 0,
							total_discount: 0
						};
						clients.push(client);
					}

					for (let order_item_info of order_info.items)
					{
						let custom_item = client.custom_item_array.find((i) => i.item.id == order_item_info.item.id);
						if (custom_item == undefined)
						{
							custom_item = { ...order_item_info, delivered_qty: 0, refunded_qty: 0, refunded_amount: 0, delivered_amount: 0, net_delivered_amount: 0 };
							client.custom_item_array.push(custom_item);
						}
						custom_item.delivered_qty += order_item_info.order_item.type == 'NORMAL' ? order_item_info.order_item.qty : 0;
						custom_item.refunded_qty += order_item_info.order_item.type == 'REFUND' ? order_item_info.order_item.qty : 0;

						custom_item.delivered_amount += order_item_info.order_item.type == 'NORMAL' ? order_item_info.order_item.total : 0;
						custom_item.refunded_amount += order_item_info.order_item.type == 'REFUND' ? order_item_info.order_item.total : 0;
						custom_item.net_delivered_amount = custom_item.delivered_amount - custom_item.refunded_amount;
						client.total_refund += order_item_info.order_item.type == 'REFUND' ? order_item_info.order_item.total : 0;
					}

					client.total_sales += order_info.order.total;
					client.total_discount += order_info.order.discount;
					client.total_paid += order_info.order.amount_paid;
				}

				this.custom_client_order_array = clients;
			},
			error: (error) => this.showError(error)
		});
	}

	searchReport(): void
	{
		this.search(this.order_search);
	}

	exportReport(): void
	{
		let headers = ['Cliente', 'Artículo', 'Entregado', 'Devoluciones', 'Subtotal Regresado', 'Subtotal Entregado', 'Total Descuentos', 'Total Devolucion', 'Total Pagado'];
		let rows: Object[] = [];

		for (let custom_client_order of this.custom_client_order_array)
		{
			let i = 0;
			for (let custom_item of custom_client_order.custom_item_array)
			{
				let name = '-';

				if (this.rest.preferences.display_categories_on_items == 'YES' && custom_client_order.custom_item_array[0].category)
				{
					name = custom_item.category?.name + ' - ' + custom_item.item.name;
				}
				else
				{
					name = custom_item.item.name;
				}

				if (i == 0)
				{
					rows.push
					({
						'Cliente': custom_client_order?.client?.name || 'PUBLICO GENERAL',
						'Artículo': name,
						'Entregado': custom_item.delivered_qty,
						'Devoluciones': custom_item.refunded_qty,
						'Subtotal Regresado': custom_item.refunded_amount,
						'Subtotal Entregado': custom_item.net_delivered_amount,
						'Total Descuentos': custom_client_order.total_discount,
						'Total Devolucion': custom_client_order.total_refund,
						'Total Pagado': custom_client_order.total_paid
					});
				}
				else
				{
					rows.push
					({
						'Cliente': custom_client_order?.client?.name || 'PUBLICO GENERAL',
						'Artículo': name,
						'Entregado': custom_item.delivered_qty,
						'Devoluciones': custom_item.refunded_qty,
						'Subtotal Regresado': custom_item.refunded_amount,
						'Subtotal Entregado': custom_item.net_delivered_amount,
						'Total Descuentos': '',
						'Total Devolucion': '',
						'Total Pagado': ''
					});
				}
				i++;
			}
		}
		ExcelUtils.array2xlsx(rows, 'reporte.xlsx', headers);
	}

	print(): void
	{
		this.rest.hideMenu();
		setTimeout(() => window.print(), 300);
	}
}

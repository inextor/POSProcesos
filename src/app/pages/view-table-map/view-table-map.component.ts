import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { filter, mergeMap } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Order, Table } from '../../modules/shared/RestModels';
import { TableInfo } from '../../modules/shared/Models';
import { Rest, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';

@Component({
	selector: 'app-view-table-map',
	standalone: true,
	imports: [CommonModule, RouterModule, LoadingComponent, ModalComponent],
	templateUrl: './view-table-map.component.html',
	styleUrl: './view-table-map.component.css'
})
export class ViewTableMapComponent extends BaseComponent implements OnInit
{
	table_info_array: TableInfo[] = [];
	external_base_url: string = this.rest.getExternalAppUrl();
	selected_table_info: TableInfo | null = null;
	show_orders: boolean = false;

	rest_table_info: Rest<Table, TableInfo> = this.rest.initRest<Table, TableInfo>('table_info');
	rest_order: RestSimple<Order> = this.rest.initRestSimple<Order>('order');

	ngOnInit(): void
	{
		this.setTitle('Mesas');

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap(() =>
			{
				this.is_loading = true;
				return this.getSearchObservable();
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				this.table_info_array = response.data;
			},
			error: (error) => this.showError(error)
		});

		this.subs.sink = this.rest.updates.pipe
		(
			filter((response) => response?.type == 'order'),
			mergeMap((response) => this.rest_order.get(response.id)),
			filter((order) => order.store_id == this.rest.user?.store_id && !!order.table_id),
			mergeMap(() => this.getSearchObservable())
		)
		.subscribe
		({
			next: (response) =>
			{
				this.table_info_array = response.data;
			},
			error: (error) => this.showError(error)
		});
	}

	getSearchObservable()
	{
		let table_search: SearchObject<Table> = this.getEmptySearch();

		if (!table_search.eq.store_id)
		{
			table_search.eq.store_id = this.rest.user?.store_id ?? undefined;
		}

		return this.rest_table_info.search(table_search);
	}

	showOrders(table_info: TableInfo): void
	{
		this.selected_table_info = table_info;
		this.show_orders = true;
	}
}

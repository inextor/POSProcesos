import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Store } from '../../modules/shared/RestModels';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';

interface BCSearch
{
	created: Date;
}

interface SalesByCategoryRow
{
	category_id: number | string | null;
	category_name: string;
	store_id?: number | string | null;
	store_name?: string | null;
	order_item_qty: number;
	order_item_total: number;
}

@Component({
	selector: 'app-report-sells-by-category',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './report-sells-by-category.component.html',
	styleUrl: './report-sells-by-category.component.css'
})
export class ReportSellsByCategoryComponent extends BaseComponent implements OnInit
{
	report_search: SearchObject<BCSearch> = this.getEmptySearch();
	report_array: SalesByCategoryRow[] = [];
	store_array: Store[] = [];

	start_date: string = '';
	end_date: string = '';
	total: number = 0;
	total_qty: number = 0;
	last_sort: string = '';
	store_id: string = '';

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');

	ngOnInit(): void
	{
		this.path = '/report-sells-by-category';
		this.setTitle('Reporte Ventas por categoría');
		this.is_loading = true;

		let stores_obx = this.store_array.length
			? of({ data: this.store_array, total: this.store_array.length })
			: this.rest_store.search({ limit: 999999 });

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map) => forkJoin
			({
				param_map: of(param_map),
				stores: stores_obx
			})),
			mergeMap((response) =>
			{
				this.store_array = response.stores.data;
				this.report_search = this.getSearch(response.param_map, ['created'], ['category_id', 'store_id', 'cashier_user_id', 'start', 'end']);
				this.report_search.search_extra['offset'] = 0;
				this.store_id = this.report_search.search_extra['store_id'] == null ? '' : '' + this.report_search.search_extra['store_id'];

				if (!this.report_search.ge.created)
				{
					let first_day = new Date();
					first_day.setHours(0, 0, 0, 0);
					first_day.setDate(1);
					this.report_search.ge.created = first_day;
				}

				if (!this.report_search.le.created)
				{
					let end_of_month = Utils.getEndOfMonth(new Date());
					end_of_month.setHours(23, 59, 59, 0);
					this.report_search.le.created = end_of_month;
				}

				this.start_date = this.getInputValue(this.report_search.ge.created as Date);
				this.end_date = this.getInputValue(this.report_search.le.created as Date);
				this.report_search.search_extra['start'] = this.report_search.ge.created;
				this.report_search.search_extra['end'] = this.report_search.le.created;

				if (this.rest.has_hades)
				{
					this.report_search.search_extra['hades'] = 1;
				}
				else
				{
					this.report_search.search_extra['hades'] = null;
				}

				return this.rest.getReport('getSalesByCategory', this.report_search.search_extra);
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				let rows: SalesByCategoryRow[] = Array.isArray(response) ? response : (response?.data ?? []);
				this.report_array = rows;
				this.total = this.report_array.reduce((acc, row) => acc + Number(row.order_item_total ?? 0), 0);
				this.total_qty = this.report_array.reduce((acc, row) => acc + Number(row.order_item_qty ?? 0), 0);
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});
	}

	getInputValue(date: Date): string
	{
		let pad = (value: number) => ('' + value).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}

	searchReport(): void
	{
		this.report_search.search_extra['store_id'] = this.store_id === '' ? null : this.store_id;
		this.search(this.report_search);
	}

	print(): void
	{
		this.rest.hideMenu();
		setTimeout(() => window.print(), 500);
	}

	sortByCategory(): void
	{
		if (this.last_sort == 'category_name')
		{
			this.report_array.sort((a, b) => ('' + b.category_name).localeCompare('' + a.category_name));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => ('' + a.category_name).localeCompare('' + b.category_name));
		this.last_sort = 'category_name';
	}

	sortByQty(): void
	{
		if (this.last_sort == 'order_item_qty')
		{
			this.report_array.sort((a, b) => Number(a.order_item_qty) - Number(b.order_item_qty));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => Number(b.order_item_qty) - Number(a.order_item_qty));
		this.last_sort = 'order_item_qty';
	}

	sortByTotal(): void
	{
		if (this.last_sort == 'order_item_total')
		{
			this.report_array.sort((a, b) => Number(b.order_item_total) - Number(a.order_item_total));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => Number(a.order_item_total) - Number(b.order_item_total));
		this.last_sort = 'order_item_total';
	}
}

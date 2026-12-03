import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Category, Store } from '../../modules/shared/RestModels';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ExcelUtils } from '../../classes/ExcelUtils';

interface BCSearch
{
	item_id: number;
	store_id: number | '' | null;
	category_id: number | '' | null;
	cashier_user_id: number | null;
	created: Date;
	compound_name: string;
	hades: number | '' | null;
	ares: number;
	end: Date;
	start: Date;
}

interface SalesByItemRow
{
	item_id: number | string | null;
	category_id: number | string | null;
	category_name: string | null;
	item_name: string;
	item_code: string | null;
	order_item_qty: number;
	order_item_total: number;
}

@Component({
	selector: 'app-report-sells-by-item',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './report-sells-by-item.component.html',
	styleUrl: './report-sells-by-item.component.css'
})
export class ReportSellsByItemComponent extends BaseComponent implements OnInit
{
	report_search: SearchObject<BCSearch> = this.getEmptySearch();
	report_array: SalesByItemRow[] = [];
	store_array: Store[] = [];
	category_array: Category[] = [];

	start_date: string = '';
	end_date: string = '';
	last_sort: string = '';
	total: number = 0;
	total_qty: number = 0;
	total_skus: number = 0;
	total_order_discount: number = 0;
	total_neto: number = 0;

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_category: RestSimple<Category> = this.rest.initRestSimple<Category>('category');

	ngOnInit(): void
	{
		this.path = '/report-sells-by-item';
		this.setTitle('Reporte Ventas por artículo');
		this.is_loading = true;

		let stores_obx = this.store_array.length
			? of({ data: this.store_array, total: this.store_array.length })
			: this.rest_store.search({ limit: 999999 });

		let categories_obx = this.category_array.length
			? of({ data: this.category_array, total: this.category_array.length })
			: this.rest_category.search({ limit: 99999 });

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map) => forkJoin
			({
				param_map: of(param_map),
				stores: stores_obx,
				categories: categories_obx
			})),
			mergeMap((response) =>
			{
				this.store_array = response.stores.data;
				this.category_array = response.categories.data;

				let headers = ['item_id', 'store_id', 'category_id', 'cashier_user_id', 'created', 'compound_name'];
				this.report_search = this.getSearch(response.param_map, headers, []);

				if (this.rest.has_hades)
				{
					this.report_search.eq.hades = 1;
				}
				else
				{
					this.report_search.eq.hades = null;
				}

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
					end_of_month.setHours(23, 59, 0, 0);
					this.report_search.le.created = end_of_month;
				}

				if (!this.report_search.eq.store_id)
				{
					this.report_search.eq.store_id = '';
				}

				this.end_date = this.getInputValue(this.report_search.le.created as Date);
				this.start_date = this.getInputValue(this.report_search.ge.created as Date);

				this.report_search.le.created.setSeconds(59);
				this.report_search.eq.start = this.report_search.ge.created;
				this.report_search.eq.end = this.report_search.le.created;
				return this.rest.getReport('getSalesByItem', this.report_search.eq);
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				let rows: SalesByItemRow[] = response?.items ?? [];
				this.report_array = rows;
				this.total_order_discount = Number(response?.total_order_discount ?? 0);
				this.total = this.report_array.reduce((acc, row) => acc + Number(row.order_item_total ?? 0), 0);
				this.total_qty = this.report_array.reduce((acc, row) => acc + Number(row.order_item_qty ?? 0), 0);
				this.total_skus = this.report_array.length;
				this.total_neto = this.total - this.total_order_discount;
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
		this.report_search.search_extra['start'] = null;
		this.report_search.search_extra['end'] = null;
		this.search(this.report_search);
	}

	print(): void
	{
		this.rest.hideMenu();
		setTimeout(() => window.print(), 500);
	}

	exportReport(): void
	{
		let rows = [];
		for (let row of this.report_array)
		{
			let category = row.category_name || '';
			rows.push
			({
				'Id Artículo': row.item_id,
				'Id Categoría': row.category_id,
				'Categoría': category,
				'Artículo': row.item_name,
				'Código': row.item_code,
				'Cantidad': row.order_item_qty,
				'Total': row.order_item_total
			});
		}
		let headers = ['Id Categoría', 'Categoría', 'Id Artículo', 'Artículo', 'Código', 'Cantidad', 'Total'];
		ExcelUtils.array2xlsx(rows, 'VentasXArticulos.xlsx', headers);
	}

	sortByName(): void
	{
		if (this.last_sort == 'item_name')
		{
			this.report_array.sort((a, b) => ('' + b.item_name).localeCompare('' + a.item_name));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => ('' + a.item_name).localeCompare('' + b.item_name));
		this.last_sort = 'item_name';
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

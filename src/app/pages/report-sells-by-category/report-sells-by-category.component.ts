import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Item, Store } from '../../modules/shared/RestModels';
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

interface ItemSalesRow
{
	item_id: number | string | null;
	category_id: number | string | null;
	order_item_qty: number;
	order_item_total: number;
}

interface CategoryTaxRow extends SalesByCategoryRow
{
	subtotal_estimate: number;
	iva_estimate: number;
	ieps_estimate: number;
}

interface TaxBucket
{
	iva: number;
	ieps: number;
	matched_total: number;
	unmatched_total: number;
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
	report_array: CategoryTaxRow[] = [];
	store_array: Store[] = [];
	item_array: Item[] = [];

	start_date: string = '';
	end_date: string = '';
	total: number = 0;
	total_qty: number = 0;
	total_subtotal: number = 0;
	total_iva: number = 0;
	total_ieps: number = 0;
	last_sort: string = '';
	store_id: string = '';

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_item: RestSimple<Item> = this.rest.initRestSimple<Item>('item');

	ngOnInit(): void
	{
		this.path = '/report-sells-by-category';
		this.setTitle('Reporte Ventas por categoría');
		this.is_loading = true;

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map) => forkJoin
			({
				param_map: of(param_map),
				stores: this.store_array.length
					? of({ data: this.store_array, total: this.store_array.length })
					: this.rest_store.search({ limit: 999999 }),
				items: this.item_array.length
					? of({ data: this.item_array, total: this.item_array.length })
					: this.rest_item.search({ limit: 50000, eq: { status: 'ACTIVE' } as Partial<Item> })
			})),
			mergeMap((response) =>
			{
				this.store_array = response.stores.data;
				this.item_array = response.items.data;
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

				let end = this.report_search.le.created as Date;
				end.setSeconds(59);

				let item_eq: Record<string, Date | string | number | null> = {
					start: this.report_search.ge.created as Date,
					end: end
				};

				if (this.rest.has_hades)
				{
					this.report_search.search_extra['hades'] = 1;
					item_eq['hades'] = 1;
				}
				else
				{
					this.report_search.search_extra['hades'] = null;
				}

				this.report_search.search_extra['start'] = this.report_search.ge.created;
				this.report_search.search_extra['end'] = this.report_search.le.created;

				let store_scope = this.getStoreScope();
				let sales_calls: Record<string, ReturnType<RestSimple<Store>['search']>> = {};

				for (let store of store_scope)
				{
					let key = '' + store.id;
					sales_calls[key] = this.rest.getReport('getSalesByItem', { ...item_eq, store_id: store.id === '' ? '' : store.id });
				}

				return forkJoin
				({
					report: this.rest.getReport('getSalesByCategory', this.report_search.search_extra),
					per_store: forkJoin(sales_calls)
				});
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				let rows: SalesByCategoryRow[] = Array.isArray(response.report) ? response.report : (response.report?.data ?? []);
				this.report_array = this.buildTaxRows(rows, response.per_store);
				this.total = this.report_array.reduce((acc, row) => acc + Number(row.order_item_total ?? 0), 0);
				this.total_qty = this.report_array.reduce((acc, row) => acc + Number(row.order_item_qty ?? 0), 0);
				this.total_subtotal = this.report_array.reduce((acc, row) => acc + Number(row.subtotal_estimate ?? 0), 0);
				this.total_iva = this.report_array.reduce((acc, row) => acc + Number(row.iva_estimate ?? 0), 0);
				this.total_ieps = this.report_array.reduce((acc, row) => acc + Number(row.ieps_estimate ?? 0), 0);
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});
	}

	getStoreScope(): { id: number | string }[]
	{
		if (this.store_id !== '')
		{
			let store = this.store_array.find((item) => '' + item.id === '' + this.store_id);
			return [{ id: store ? store.id : this.store_id }];
		}
		if (this.store_array.length)
			return this.store_array.map((item) => ({ id: item.id }));
		return [{ id: '' }];
	}

	getStoreTaxPercent(store_id: number | string | null | undefined): number
	{
		let key = store_id == null || store_id === '' ? this.store_id : '' + store_id;

		if (key !== '')
		{
			let store = this.store_array.find((item) => '' + item.id === '' + key);
			if (store)
				return Number(store.tax_percent ?? 16);
		}

		if (this.store_array.length)
		{
			let sum = this.store_array.reduce((acc, item) => acc + Number(item.tax_percent ?? 16), 0);
			return sum / this.store_array.length;
		}
		return 16;
	}

	getItemRate(item: Item, store_tax: number): number
	{
		if (item.applicable_tax === 'EXEMPT')
			return 0;
		if (item.applicable_tax === 'PERCENT')
			return Number(item.tax_percent ?? 0);
		return store_tax;
	}

	buildTaxRows(rows: SalesByCategoryRow[], per_store: Record<string, unknown>): CategoryTaxRow[]
	{
		let catalog = new Map<string, Item>();
		for (let item of this.item_array)
			catalog.set('' + item.id, item);

		let buckets = new Map<string, TaxBucket>();
		let getBucket = (key: string) =>
		{
			let bucket = buckets.get(key);
			if (!bucket)
			{
				bucket = { iva: 0, ieps: 0, matched_total: 0, unmatched_total: 0 };
				buckets.set(key, bucket);
			}
			return bucket;
		};

		for (let store_key of Object.keys(per_store))
		{
			let payload = per_store[store_key] as { items?: ItemSalesRow[] } | ItemSalesRow[] | null;
			let sold: ItemSalesRow[] = Array.isArray(payload) ? payload : (payload?.items ?? []);
			let store_tax = this.getStoreTaxPercent(store_key);

			for (let sale of sold)
			{
				let total = Number(sale.order_item_total ?? 0);
				let bucket = getBucket('' + (sale.category_id ?? '') + '|' + store_key);
				let item = sale.item_id == null ? undefined : catalog.get('' + sale.item_id);

				if (!item)
				{
					bucket.unmatched_total += total;
					continue;
				}

				let rate = this.getItemRate(item, store_tax);
				let iva = rate > 0 ? total - total / (1 + rate / 100) : 0;
				let base = total - iva;
				bucket.iva += iva;
				bucket.matched_total += total;

				if (item.ieps_type === 'RATE')
					bucket.ieps += base * Number(item.ieps_value ?? 0) / 100;
				else if (Number(item.ieps_value ?? 0) > 0)
					bucket.ieps += Number(sale.order_item_qty ?? 0) * Number(item.ieps_value ?? 0);
			}
		}

		return rows.map((row) => this.applyTaxEstimate(row, buckets));
	}

	applyTaxEstimate(row: SalesByCategoryRow, buckets: Map<string, TaxBucket>): CategoryTaxRow
	{
		let total = Number(row.order_item_total ?? 0);
		let store_key = row.store_id == null || row.store_id === '' ? '' : '' + row.store_id;
		let category_key = '' + (row.category_id ?? '');
		let store_tax = this.getStoreTaxPercent(row.store_id);
		let iva = 0;
		let ieps = 0;
		let matched_total = 0;
		let unmatched_total = 0;

		let absorb = (bucket: TaxBucket) =>
		{
			iva += bucket.iva;
			ieps += bucket.ieps;
			matched_total += bucket.matched_total;
			unmatched_total += bucket.unmatched_total;
		};

		if (store_key !== '')
		{
			let bucket = buckets.get(category_key + '|' + store_key);
			if (bucket)
				absorb(bucket);
		}
		else
		{
			buckets.forEach((bucket, key) =>
			{
				if (key === category_key + '|' || key.startsWith(category_key + '|'))
					absorb(bucket);
			});
		}

		if (unmatched_total !== 0)
		{
			let fallback_rate = matched_total !== 0 ? iva / (matched_total - iva) * 100 : store_tax;
			if (!(fallback_rate > 0))
				fallback_rate = 0;
			iva += unmatched_total - unmatched_total / (1 + fallback_rate / 100);
		}

		let subtotal = total - iva;

		return {
			...row,
			subtotal_estimate: this.round2(subtotal),
			iva_estimate: this.round2(iva),
			ieps_estimate: this.round2(ieps)
		};
	}

	round2(value: number): number
	{
		return Math.round(value * 100) / 100;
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
			this.report_array.sort((a, b) => Number(a.order_item_total) - Number(b.order_item_total));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => Number(a.order_item_total) - Number(b.order_item_total));
		this.last_sort = 'order_item_total';
	}

	sortBySubtotal(): void
	{
		if (this.last_sort == 'subtotal_estimate')
		{
			this.report_array.sort((a, b) => Number(b.subtotal_estimate) - Number(a.subtotal_estimate));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => Number(b.subtotal_estimate) - Number(a.subtotal_estimate));
		this.last_sort = 'subtotal_estimate';
	}

	sortByIva(): void
	{
		if (this.last_sort == 'iva_estimate')
		{
			this.report_array.sort((a, b) => Number(b.iva_estimate) - Number(a.iva_estimate));
			this.last_sort = '';
			return;
		}
		this.report_array.sort((a, b) => Number(b.iva_estimate) - Number(a.iva_estimate));
		this.last_sort = 'iva_estimate';
	}
}

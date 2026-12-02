import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Store, Table } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

interface CTable extends Table
{
	store: Store;
}

@Component({
	selector: 'app-list-table',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-table.component.html',
	styleUrl: './list-table.component.css'
})
export class ListTableComponent extends BaseComponent implements OnInit
{
	rest_table: RestSimple<Table> = this.rest.initRestSimple<Table>('table', ['name', 'capacity', 'store_id', 'created', 'updated', 'attended_by_user_id']);
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');

	table_search: SearchObject<Table> = this.rest_table.getEmptySearch();
	table_array: CTable[] = [];
	store_array: Store[] = [];

	ngOnInit(): void
	{
		this.path = '/list-table';
		this.setTitle('Mesas');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_params) =>
			{
				this.is_loading = true;
				this.table_search = this.rest_table.getSearchObject(query_params);
				this.table_search.limit = this.page_size;
				this.current_page = this.table_search.page;

				let stores_ob = this.store_array.length
					? of({ total: this.store_array.length, data: this.store_array })
					: this.rest_store.search({ limit: 999999, sort_order: ['name_ASC'] });

				return forkJoin
				({
					tables: this.rest_table.search(this.table_search),
					stores: stores_ob
				});
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.store_array = response.stores.data;
				this.table_array = response.tables.data.map((t) =>
				{
					let store = this.store_array.find((s) => t.store_id == s.id) as Store;
					return { ...t, store };
				});
				this.setPages(this.current_page, response.tables.total);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}

	custom_search(search_object: SearchObject<Table>)
	{
		this.search(search_object);
	}
}

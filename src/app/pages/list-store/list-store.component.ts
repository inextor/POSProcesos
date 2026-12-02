import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Store } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-store',
	imports: [CommonModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-store.component.html',
	styleUrl: './list-store.component.css'
})
export class ListStoreComponent extends BaseComponent implements OnInit {
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store', ['id', 'name', 'tax_percent', 'created_by_user_id', 'updated_by_user_id', 'created', 'updated']);
	store_search: SearchObject<Store> = this.rest_store.getEmptySearch();
	store_array: Store[] = [];

	ngOnInit()
	{
		this.path = '/list-store';
		this.setTitle('Sucursales');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_params) =>
			{
				this.store_search = this.rest_store.getSearchObject(query_params);
				this.store_search.limit = 999999;

				if (this.store_search.sort_order.length == 0)
				{
					this.store_search.sort_order = ['name_ASC'];
				}

				this.current_page = this.store_search.page;
				this.is_loading = true;

				return this.rest_store.search(this.store_search);
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.store_array = response.data;
				this.setPages(this.current_page, response.total);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestResponse, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Commanda, Store } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';

interface CCommanda extends Commanda
{
	store_name: string;
}

@Component({
	selector: 'app-list-commanda',
	standalone: true,
	imports: [
		CommonModule,
		RouterModule,
		LoadingComponent,
		PaginationComponent,
	],
	templateUrl: './list-commanda.component.html',
	styleUrl: './list-commanda.component.css'
})
export class ListCommandaComponent extends BaseComponent implements OnInit
{
	rest_commanda: RestSimple<Commanda> = this.rest.initRestSimple<Commanda>('commanda');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	commanda_search: SearchObject<Commanda> = this.rest_commanda.getEmptySearch();
	commanda_array: CCommanda[] = [];
	store_array: Store[] = [];

	ngOnInit(): void
	{
		this.path = '/list-commanda';
		this.setTitle('Comandas');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;
				this.commanda_search.limit = this.page_size;
				this.commanda_search = this.getSearch<Commanda>(param_map, ['id', 'name', 'store_id'], []);
				this.current_page = this.commanda_search.page;

				let store_obs = this.store_array.length > 0
					? of({ total: this.store_array.length, data: this.store_array } as RestResponse<Store>)
					: this.rest_store.search({ limit: 9999, sort_order: ['name_ASC'] });

				return forkJoin
				({
					commanda: this.rest_commanda.search(this.commanda_search),
					stores: store_obs
				});
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.store_array = response.stores.data;
				let store_dict: Record<number, string> = {};
				for (let store of this.store_array)
				{
					if (store?.name)
					{
						store_dict[store.id] = store.name;
					}
				}
				this.commanda_array = response.commanda.data.map((commanda) => this.getCCommanda(commanda, store_dict));
				this.setPages(this.commanda_search.page, response.commanda.total);
			},
			error: (error) => this.showError(error)
		});
	}

	getCCommanda(commanda: Commanda, store_dict: Record<number, string>): CCommanda
	{
		return {
			...commanda,
			store_name: store_dict[commanda.store_id] || ''
		};
	}
}

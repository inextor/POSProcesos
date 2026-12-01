import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Item, Price_List, Price_Log, Price_Type, User } from '../../modules/shared/RestModels';
import { PriceLogInfo } from '../../modules/shared/Models';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

interface CUser extends User
{
	show_username: boolean;
}

@Component({
	selector: 'app-list-price-log',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-price-log.component.html',
	styleUrl: './list-price-log.component.css'
})
export class ListPriceLogComponent extends BaseComponent implements OnInit
{
	rest_price_log:RestSimple<Price_Log> = this.rest.initRestSimple<Price_Log>('price_log');
	rest_item:RestSimple<Item> = this.rest.initRestSimple<Item>('item');
	rest_user:RestSimple<User> = this.rest.initRestSimple<User>('user');
	rest_price_list:RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');
	rest_price_type:RestSimple<Price_Type> = this.rest.initRestSimple<Price_Type>('price_type');
	price_log_search:SearchObject<Price_Log> = this.rest_price_log.getEmptySearch();
	price_log_array:PriceLogInfo[] = [];
	price_list_array:Price_List[] = [];
	price_type_array:Price_Type[] = [];
	user_array:CUser[] = [];

	ngOnInit():void
	{
		this.path = '/list-price-log';
		this.setTitle('Log de precios');
		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_param_map) =>
			{
				this.price_log_search = this.getSearch(query_param_map, ['id', 'item_id', 'price_type_id', 'price_list_id'], []);
				this.price_log_search.sort_order = ['id_DESC'];
				this.price_log_search.limit = this.page_size;
				this.current_page = this.price_log_search.page;
				this.is_loading = true;
				return forkJoin
				({
					price_log: this.rest_price_log.search(this.price_log_search),
					user_list: this.rest_user.search({ limit: 9999, eq: { type: 'USER' } as Partial<User>, search_extra: { 'user_permission.is_provider': 0 } }),
					price_list_list: this.rest_price_list.search({ limit: 999999 }),
					price_type_list: this.rest_price_type.search({ limit: 999999 })
				});
			})
		).subscribe
		({
			next: (responses) =>
			{
				this.setPages(this.current_page, responses.price_log.total);
				this.price_log_array = responses.price_log.data as unknown as PriceLogInfo[];
				this.price_list_array = responses.price_list_list.data;
				this.price_type_array = responses.price_type_list.data;
				this.user_array = responses.user_list.data.map((user) => this.getCUser(user));
			},
			error: (error) => this.showError(error)
		});
	}

	getCUser(user:User):CUser
	{
		return {
			...user,
			show_username: !!user.username && !!user.name && user.username.toLowerCase() != user.name.toLowerCase()
		};
	}
}

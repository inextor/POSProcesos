import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Price_List } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-price-list',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-price-list.component.html',
	styleUrl: './list-price-list.component.css'
})
export class ListPriceListComponent extends BaseComponent implements OnInit
{
	rest_price_list:RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');
	price_list_search:SearchObject<Price_List> = this.rest_price_list.getEmptySearch();
	price_list_array:Price_List[] = [];

	ngOnInit():void
	{
		this.path = '/list-price-list';
		this.setTitle('Lista de precios');
		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_param_map) =>
			{
				this.price_list_search = this.getSearch(query_param_map, ['id', 'name'], []);
				this.price_list_search.limit = this.page_size;
				this.current_page = this.price_list_search.page;
				this.is_loading = true;
				return this.rest_price_list.search(this.price_list_search);
			})
		).subscribe
		({
			next: (response) =>
			{
				this.setPages(this.current_page, response.total);
				this.price_list_array = response.data;
			},
			error: (error) => this.showError(error)
		});
	}
}

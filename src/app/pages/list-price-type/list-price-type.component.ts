import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Price_Type } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-price-type',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-price-type.component.html',
	styleUrl: './list-price-type.component.css'
})
export class ListPriceTypeComponent extends BaseComponent implements OnInit
{
	rest_price_type:RestSimple<Price_Type> = this.rest.initRestSimple<Price_Type>('price_type');
	price_type_search:SearchObject<Price_Type> = this.rest_price_type.getEmptySearch();
	price_type_array:Price_Type[] = [];

	ngOnInit():void
	{
		this.path = '/list-price-type';
		this.setTitle('Tipos de consumo');
		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_param_map) =>
			{
				this.price_type_search = this.getSearch(query_param_map, ['id', 'name'], []);
				this.price_type_search.limit = this.page_size;
				this.current_page = this.price_type_search.page;
				this.is_loading = true;
				return this.rest_price_type.search(this.price_type_search);
			})
		).subscribe
		({
			next: (response) =>
			{
				this.setPages(this.current_page, response.total);
				this.price_type_array = response.data;
			},
			error: (error) => this.showError(error)
		});
	}
}

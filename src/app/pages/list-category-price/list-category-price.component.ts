import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Category, Price_List, Price_Type } from '../../modules/shared/RestModels';
import { CategoryInfo } from '../../modules/shared/Models';
import { Rest, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';

interface CPriceType extends Price_Type
{
	tax_display: string;
}

@Component({
	selector: 'app-list-category-price',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './list-category-price.component.html',
	styleUrl: './list-category-price.component.css'
})
export class ListCategoryPriceComponent extends BaseComponent implements OnInit
{
	category_info_search: SearchObject<Category> = this.getEmptySearch();
	category_info_array: CategoryInfo[] = [];
	price_list: Price_List | null = null;
	price_type_array: CPriceType[] = [];
	price_of: Record<string, number> = {};
	model_of: Record<string, 'YES' | 'NO'> = {};
	search_subject = new Subject<string>();

	rest_category_info: Rest<Category, CategoryInfo> = this.rest.initRest<Category, CategoryInfo>('category_info');
	rest_price_list: RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');

	ngOnInit(): void
	{
		this.setTitle('Precios por categoría');
		this.is_loading = true;

		this.subs.sink = this.getQueryParamObservable().pipe
		(
			mergeMap((response) =>
			{
				let query_map = response[0];
				let param_map = response[1];
				this.path = '/list-category-price/' + param_map.get('price_list_id');
				this.category_info_search = this.getSearch(param_map, ['id', 'name'], []);
				this.category_info_search.sort_order = ['name_ASC'];

				this.category_info_search.lk.name = query_map.get('lk.name') || '';

				return forkJoin
				({
					category_info: this.rest_category_info.search(this.category_info_search),
					price_types: this.rest.getPriceTypes(true),
					price_list: '' + (this.price_list?.id || '') == param_map.get('price_list_id')
						? of(this.price_list)
						: this.rest_price_list.get(param_map.get('price_list_id'))
				});
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				if (!response.price_list)
				{
					this.showError('No se encontró la lista de precios');
					return;
				}
				this.price_list = response.price_list;

				for (let category_info of response.category_info.data)
				{
					for (let price_type of response.price_types.data)
					{
						if (price_type.tax_model == 'TAX_INCLUDED')
						{
							this.model_of[this.price_list.id + '-' + category_info.category.id + '-' + price_type.id] = 'YES';
						}
						else
						{
							this.model_of[this.price_list.id + '-' + category_info.category.id + '-' + price_type.id] = 'NO';
						}
					}
				}

				this.price_type_array = response.price_types.data.map((price_type) => (
				{
					...price_type,
					tax_display: price_type.tax_model == 'PLUS_TAX' ? 'Mas IVA' : 'IVA Incluido'
				}));
				this.category_info_array = response.category_info.data;
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});

		this.subs.sink = this.search_subject.pipe(debounceTime(300)).subscribe
		({
			next: (search: string) =>
			{
				this.category_info_search.page = 0;
				this.category_info_search.lk.name = search;
				this.searchNoForceReload(this.category_info_search);
			},
			error: (error) => this.showError(error)
		});
	}

	priceChange(price_list: Price_List, category_info: CategoryInfo, price_type: Price_Type, price: number): void
	{
		let id = price_list.id + '-' + category_info.category.id + '-' + price_type.id;
		let model = this.model_of[id];

		this.subs.sink = this.rest.update('updateCategoryPrices',
		{
			category_id: category_info.category.id,
			price_list_id: this.price_list?.id,
			price_type_id: price_type.id,
			price: price,
			tax_included: model,
			currency_id: 'MXN'
		})
		.subscribe
		({
			next: () =>
			{
				this.showSuccess('El precio se actualizo correctamente');
			},
			error: (error) => this.showError(error)
		});
	}

	modelChange(price_list: Price_List, category_info: CategoryInfo, price_type: Price_Type, model: 'YES' | 'NO'): void
	{
		let id = price_list.id + '-' + category_info.category.id + '-' + price_type.id;
		let price = this.price_of[id];

		this.subs.sink = this.rest.update('updateCategoryPrices',
		{
			category_id: category_info.category.id,
			price_list_id: this.price_list?.id,
			price_type_id: price_type.id,
			price: price,
			tax_included: model,
			currency_id: 'MXN'
		})
		.subscribe
		({
			next: () =>
			{
				this.showSuccess('El precio se actualizo correctamente');
			},
			error: (error) => this.showError(error)
		});
	}

	onSearch(evt: Event): void
	{
		let search: string = (evt.target as HTMLInputElement).value;
		this.search_subject.next(search);
	}

	searchReport(): void
	{
		this.search(this.category_info_search);
	}
}

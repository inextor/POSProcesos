import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Currency, Item, Price, Price_List, Price_Type } from '../../modules/shared/RestModels';
import { ItemInfo } from '../../modules/shared/Models';
import { Rest, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';

interface CPrice extends Price
{
	computed_display: number;
	tax_included_display: string;
}

interface CPriceType extends Price_Type
{
	tax_display: string;
}

interface CItemInfo extends ItemInfo
{
	prices: CPrice[];
}

@Component({
	selector: 'app-list-price',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent],
	templateUrl: './list-price.component.html',
	styleUrl: './list-price.component.css'
})
export class ListPriceComponent extends BaseComponent implements OnInit
{
	item_search: SearchObject<Item> = this.getEmptySearch();
	item_info_array: CItemInfo[] = [];
	price_list: Price_List | null = null;
	price_type_array: CPriceType[] = [];
	currency_array: Currency[] = [];
	search_subject = new Subject<string>();

	rest_item_info: Rest<Item, ItemInfo> = this.rest.initRest<Item, ItemInfo>('item_info');
	rest_price: RestSimple<Price> = this.rest.initRestSimple<Price>('price');
	rest_price_list: RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');
	rest_currency: RestSimple<Currency> = this.rest.initRestSimple<Currency>('currency');

	ngOnInit(): void
	{
		this.path = '/list-price';
		this.setTitle('Editar Precios');
		this.is_loading = true;

		this.subs.sink = this.getQueryParamObservable().pipe
		(
			mergeMap((response) =>
			{
				let query_map = response[0];
				let param_map = response[1];

				this.item_search = this.getSearch(query_map, ['id', 'name', 'code', 'type'], []);
				this.item_search.eq.on_sale = 'YES';
				this.item_search.eq.status = 'ACTIVE';

				this.item_search.search_extra['category_name'] = query_map.get('search_extra.category_name') || '';

				this.path = '/list-price/' + param_map.get('price_list_id');

				if (this.item_search.search_extra['category_name'])
				{
					this.item_search.limit = 9999;
				}
				else
				{
					this.item_search.limit = 50;
				}

				let currencies_obx = this.currency_array.length
					? of({ total: this.currency_array.length, data: this.currency_array })
					: this.rest_currency.search({ limit: 99999, sort_order: ['name_ASC'] });

				return forkJoin
				({
					items: this.rest_item_info.search(this.item_search),
					price_types: this.rest.getPriceTypes(false),
					price_list: '' + (this.price_list?.id || '') == param_map.get('price_list_id')
						? of(this.price_list)
						: this.rest_price_list.get(param_map.get('price_list_id')),
					currencies: currencies_obx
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
				let price_list: Price_List = response.price_list;
				this.currency_array = response.currencies.data;
				this.price_type_array = response.price_types.data.map((price_type) => this.getCPriceType(price_type));

				for (let item_info of response.items.data)
				{
					let prices: CPrice[] = item_info.prices
						.filter((price) => price.price_list_id == price_list.id)
						.map((price) => this.getCPrice(price, item_info));

					for (let price_type of this.price_type_array)
					{
						if (!prices.some((p) => p.price_type_id == price_type.id))
						{
							prices.push
							({
								id: 0,
								item_id: item_info.item.id,
								price_list_id: price_list.id,
								price_type_id: price_type.id,
								currency_id: 'MXN',
								price: 0,
								updated: new Date(),
								percent: 0,
								created: new Date(),
								created_by_user_id: null,
								tax_included: price_type.tax_model == 'ALL' || price_type.tax_model == 'TAX_INCLUDED' ? 'YES' : 'NO',
								updated_by_user_id: null,
								computed_display: this.getComputedDisplay(item_info, 0),
								tax_included_display: price_type.tax_model == 'ALL' || price_type.tax_model == 'TAX_INCLUDED' ? 'IVA Incluido' : 'Más IVA'
							});
						}
					}

					prices.sort((a, b) =>
					{
						let a_index = this.price_type_array.findIndex((price_type) => price_type.id == a.price_type_id);
						let b_index = this.price_type_array.findIndex((price_type) => price_type.id == b.price_type_id);
						return a_index > b_index ? 1 : -1;
					});
					item_info.prices = prices;
				}

				this.setPages(this.item_search.page, response.items.total);
				this.item_info_array = response.items.data as CItemInfo[];
			},
			error: (error) => this.showError(error)
		});

		this.subs.sink = this.search_subject.pipe(debounceTime(300)).subscribe
		({
			next: (search: string) =>
			{
				this.item_search.search_extra['category_name'] = search;
				this.item_search.page = 0;
				this.searchNoForceReload(this.item_search);
			},
			error: (error) => this.showError(error)
		});
	}

	getCPriceType(price_type: Price_Type): CPriceType
	{
		return {
			...price_type,
			tax_display: price_type.tax_model == 'PLUS_TAX' ? 'Mas IVA' : 'IVA Incluido'
		};
	}

	getCPrice(price: Price, item_info: ItemInfo): CPrice
	{
		return {
			...price,
			computed_display: this.getComputedDisplay(item_info, price.percent),
			tax_included_display: price.tax_included == 'YES' ? 'IVA Incluido' : 'Más IVA'
		};
	}

	getComputedDisplay(item_info: ItemInfo, percent: number): number
	{
		let reference_price = item_info.item.reference_price ?? 0;
		return reference_price * (1 + (percent / 100));
	}

	updatePrice(price: Price): void
	{
		this.subs.sink = this.rest_price.create(price).subscribe
		({
			next: () =>
			{
				this.showSuccess('El precio se actualizo correctamente');
			},
			error: (error) => this.showError(error)
		});
	}

	percentChange(value: number, price: CPrice, item_info: ItemInfo): void
	{
		let oprice = item_info.item.reference_price || 1;
		price.percent = value;
		price.price = Math.round(oprice * (1 + value / 100) * 100) / 100;
		price.computed_display = this.getComputedDisplay(item_info, value);
		this.updatePrice(price);
	}

	priceChange(value: number, price: CPrice): void
	{
		price.price = value;
		this.updatePrice(price);
	}

	currencyChange(value: string, price: CPrice): void
	{
		price.currency_id = value;
		this.updatePrice(price);
	}

	taxModelChange(value: 'YES' | 'NO', price: CPrice): void
	{
		price.tax_included = value;
		price.tax_included_display = value == 'YES' ? 'IVA Incluido' : 'Más IVA';
		this.updatePrice(price);
	}

	onSearch(evt: Event): void
	{
		let search: string = (evt.target as HTMLInputElement).value;
		this.search_subject.next(search);
	}
}

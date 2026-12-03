import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, mergeMap } from 'rxjs';
import { ParamMap } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Currency, Item, Price, Price_List, Price_Type } from '../../modules/shared/RestModels';
import { ItemInfo } from '../../modules/shared/Models';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ItemNamePipe } from '../../modules/shared/pipes/item-name.pipe';

interface CPrice extends Price
{
	computed_display: number;
	tax_included_display: string;
}

interface CPriceType extends Price_Type
{
	tax_display: string;
}

interface CSuperPrice
{
	price_list: Price_List;
	price_types: CPriceType[];
	prices: CPrice[];
}

@Component({
	selector: 'app-edit-prices',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent, ItemNamePipe],
	templateUrl: './edit-prices.component.html',
	styleUrl: './edit-prices.component.css'
})
export class EditPricesComponent extends BaseComponent implements OnInit
{
	item_info: ItemInfo | null = null;
	super_price_array: CSuperPrice[] = [];
	currency_array: Currency[] = [];

	rest_item_info: Rest<Item, ItemInfo> = this.rest.initRest<Item, ItemInfo>('item_info');
	rest_price: RestSimple<Price> = this.rest.initRestSimple<Price>('price');
	rest_price_list: RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');
	rest_currency: RestSimple<Currency> = this.rest.initRestSimple<Currency>('currency');

	get canEditPrices(): boolean
	{
		return !!(this.rest.user_permission.global_prices || this.rest.user_permission.store_prices);
	}

	ngOnInit(): void
	{
		this.setTitle('Editar Precios');
		this.is_loading = true;

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map: ParamMap) =>
			{
				this.item_info = null;
				this.super_price_array = [];
				let id = parseInt(param_map.get('item_id') ?? '', 10);

				return forkJoin
				({
					item_info: this.rest_item_info.get(id),
					price_lists: this.rest_price_list.search({ limit: 99999 }),
					price_types: this.rest.getPriceTypes(false),
					prices: this.rest_price.search({ eq: { item_id: id }, limit: 999999 }),
					currencies: this.rest_currency.search({ limit: 999999 })
				});
			})
		)
		.subscribe
		({
			next: (responses) =>
			{
				for (let price_list of responses.price_lists.data)
				{
					let super_price: CSuperPrice =
					{
						price_list: price_list,
						price_types: responses.price_types.data.map((price_type) => this.getCPriceType(price_type)),
						prices: []
					};
					for (let price_type of responses.price_types.data)
					{
						let price = responses.prices.data.find((p) =>
						{
							return p.price_type_id == price_type.id && p.price_list_id == price_list.id;
						});

						let cprice: CPrice;
						if (price === undefined)
						{
							cprice =
							{
								id: 0,
								item_id: responses.item_info.item.id,
								price_list_id: price_list.id,
								price_type_id: price_type.id,
								currency_id: 'MXN',
								price: 0,
								updated: new Date(),
								percent: 0,
								created: new Date(),
								created_by_user_id: null,
								tax_included: 'NO',
								updated_by_user_id: null,
								computed_display: 0,
								tax_included_display: 'Más IVA'
							};
						}
						else
						{
							cprice = this.getCPrice(price, responses.item_info);
						}
						super_price.prices.push(cprice);
					}
					this.super_price_array.push(super_price);
				}

				this.item_info = responses.item_info;
				this.currency_array = responses.currencies.data;
				this.is_loading = false;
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
}

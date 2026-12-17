import { Component, OnInit } from '@angular/core';

import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Category, Commission_Rule, Item, Price_Type, Store, User } from '../../modules/shared/RestModels';
import { filter, forkJoin, mergeMap, of } from 'rxjs';
import { RouterModule } from '@angular/router';
import { ShortDatePipe } from "../../modules/shared/pipes/short-date.pipe";
import { ConfirmationResult } from '../../modules/shared/services/confirmation.service';

interface CCommissionRule extends Commission_Rule
{
	item_name_display: string;
	category_name_display: string;
	store_name_display: string;
	price_type_name_display: string;
	updated_by_user_name_display: string;
}

@Component({
	selector: 'app-list-commission-rule',
	imports: [RouterModule, ShortDatePipe],
	templateUrl: './list-commission-rule.component.html',
	styleUrl: './list-commission-rule.component.css'
})
export class ListCommissionRuleComponent extends BaseComponent implements OnInit {
	rest_commission_rule: RestSimple<Commission_Rule> = this.rest.initRestSimple('commission_rule', ['id', 'base_percent', 'discount_reduction_per_percent', 'formula', 'price_type_id', 'status', 'store_id', 'item_id', 'category_id', 'created_by_user_id', 'updated_by_user_id', 'created', 'updated']);
	rest_store: RestSimple<Store> = this.rest.initRestSimple('store', ['id', 'name']);
	rest_price_type: RestSimple<Price_Type> = this.rest.initRestSimple('price_type', ['id', 'name']);
	rest_category: RestSimple<Category> = this.rest.initRestSimple('category', ['id', 'name']);
	rest_item: RestSimple<Item> = this.rest.initRestSimple('item', ['id', 'name']);
	rest_user: RestSimple<User> = this.rest.initRestSimple('user', ['id', 'name']);
	search_commission_rule: SearchObject<Commission_Rule> = this.rest_commission_rule.getEmptySearch();
	commission_rule_array: CCommissionRule[] = [];
	store_array: Store[] = [];
	price_type_array: Price_Type[] = [];
	category_array: Category[] = [];

	ngOnInit()
	{
		this.path = '/list-commission-rule';
		this.setTitle('Reglas de Comisión');
		this.is_loading = true;

		this.sink = this.route.paramMap.pipe
		(
			mergeMap((paramMap) =>
			{
				this.search_commission_rule = this.rest_commission_rule.getSearchObject(paramMap);
				this.search_commission_rule.limit = this.page_size;
				this.current_page = this.search_commission_rule.page;

				let stores_obx = this.store_array.length
					? of({ total: this.store_array.length, data: this.store_array })
					: this.rest_store.search({ limit: 999999, sort_order: ['name_ASC'] });
				let price_types_obx = this.price_type_array.length
					? of({ total: this.price_type_array.length, data: this.price_type_array })
					: this.rest_price_type.search({ limit: 999999 });
				let categories_obx = this.category_array.length
					? of({ total: this.category_array.length, data: this.category_array })
					: this.rest_category.search({ limit: 999999, sort_order: ['name_ASC'] });

				return forkJoin({
					commission_rule: this.rest_commission_rule.search(this.search_commission_rule),
					stores: stores_obx,
					price_types: price_types_obx,
					categories: categories_obx
				});
			}),
			mergeMap((response) =>
			{
				let item_ids: number[] = [];
				let user_ids: number[] = [];

				response.commission_rule.data.forEach((rule) =>
				{
					if (rule.item_id && !item_ids.includes(rule.item_id))
					{
						item_ids.push(rule.item_id);
					}

					if (rule.updated_by_user_id && !user_ids.includes(rule.updated_by_user_id))
					{
						user_ids.push(rule.updated_by_user_id);
					}
				});

				return forkJoin({
					commission_rule: of(response.commission_rule),
					stores: of(response.stores),
					price_types: of(response.price_types),
					categories: of(response.categories),
					items: item_ids.length
						? this.rest_item.search({ csv: { id: item_ids }, limit: item_ids.length })
						: of({ total: 0, data: [] }),
					users: user_ids.length
						? this.rest_user.search({ csv: { id: user_ids }, limit: user_ids.length })
						: of({ total: 0, data: [] })
				});
			})
		).subscribe({
			next: (responses) =>
			{
				this.store_array = responses.stores.data;
				this.price_type_array = responses.price_types.data;
				this.category_array = responses.categories.data;
				this.commission_rule_array = responses.commission_rule.data.map((rule) => this.getCCommissionRule(rule, responses.items.data, responses.users.data));
				this.setPages(this.current_page, responses.commission_rule.total);
				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}

	getCCommissionRule(rule: Commission_Rule, item_array: Item[], user_array: User[]): CCommissionRule
	{
		let item_name_display = 'Todos';
		if (rule.item_id)
		{
			let item = item_array.find((item) => item.id == rule.item_id);
			item_name_display = item?.name || ('#' + rule.item_id);
		}

		let category_name_display = 'Todas';
		if (rule.category_id)
		{
			let category = this.category_array.find((category) => category.id == rule.category_id);
			category_name_display = category?.name || ('#' + rule.category_id);
		}

		let store_name_display = 'Todas';
		if (rule.store_id)
		{
			let store = this.store_array.find((store) => store.id == rule.store_id);
			store_name_display = store?.name || ('#' + rule.store_id);
		}

		let price_type_name_display = 'Todos';
		if (rule.price_type_id)
		{
			let price_type = this.price_type_array.find((price_type) => price_type.id == rule.price_type_id);
			price_type_name_display = price_type?.name || ('#' + rule.price_type_id);
		}

		let user = user_array.find((user) => user.id == rule.updated_by_user_id);
		let updated_by_user_name_display = user?.name || '';

		return {
			...rule,
			item_name_display,
			category_name_display,
			store_name_display,
			price_type_name_display,
			updated_by_user_name_display
		};
	}

	delete(rule: CCommissionRule)
	{
		this.sink = this.confirmation.showConfirmAlert(null, 'Confirmación', '¿Estás seguro de que quieres eliminar esta regla de comisión?', 'Sí', 'No').pipe
		(
			filter((x: ConfirmationResult) => x.accepted),
			mergeMap(() => this.rest_commission_rule.delete(rule))
		)
		.subscribe({
			next: () =>
			{
				this.commission_rule_array = this.commission_rule_array.filter(r => r.id !== rule.id);
			},
			error: (error: any) =>
			{
				this.rest.showError(error);
			}
		});
	}
}

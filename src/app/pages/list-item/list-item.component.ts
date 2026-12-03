import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Subject, forkJoin, mergeMap, of, Observable } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Rest, RestResponse, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Category, Item, Item_Exception, Item_Option, Item_Option_Value, Price, Price_List, Price_Type, Store } from '../../modules/shared/RestModels';
import { ItemInfo, ItemOptionInfo, ItemOptionValueInfo } from '../../modules/shared/Models';
import { ExcelUtils } from '../../classes/ExcelUtils';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';

interface CodePriceOption
{
	price_id: number;
	price_list_id: number;
	price_type_id: number;
	currency_id: string;
	amount: number;
	price_list_name: string;
	price_type_name: string;
}

@Component({
	selector: 'app-list-item',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ModalComponent, PaginationComponent],
	templateUrl: './list-item.component.html',
	styleUrl: './list-item.component.css'
})
export class ListItemComponent extends BaseComponent implements OnInit
{
	rest_item_info: Rest<Item, ItemInfo> = this.rest.initRest<Item, ItemInfo>('item_info');
	rest_price: RestSimple<Price> = this.rest.initRestSimple<Price>('price');
	rest_price_list: RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');

	item_search: SearchObject<Item> = this.rest_item_info.getEmptySearch();
	item_info_array: ItemInfo[] = [];
	search_subject = new Subject<string>();
	category: Category | null = null;
	item_to_copy: ItemInfo | null = null;
	new_item_name: string = '';
	show_copy_item: boolean = false;
	selected_item: ItemInfo | null = null;
	show_image: boolean = false;
	show_print_codes: boolean = false;
	format: string = 'CODE128';
	width: string = '2';
	height: string = '100';
	print_format: string = 'single';
	qr_options: string = 'fast';
	code_quantity: number = 1;
	code_array: number[] = [0];
	show_item_name: boolean = false;
	show_item_price: boolean = false;
	selected_price_id: number | null = null;
	code_price_options: CodePriceOption[] = [];
	loading_code_prices: boolean = false;
	//12px deja el texto dentro del ancho del codigo. Con la letra por default de
	//JsBarcode (20) la etiqueta se ensancha ~44% y caben menos por hoja en 'Multiples'.
	code_font_size: string = '12';
	code_text: string = '';

	legacyUrl(path: string): string
	{
		const l = window.location;
		const host = l.port === '4001' ? l.hostname + ':4200' : l.host;
		return l.protocol + '//' + host + '/#' + path;
	}

	ngOnInit()
	{
		this.path = '/list-item';
		this.setTitle('Artículos');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_params) =>
			{
				let fields = ["id", "image_id", "category_id", "on_sale",
					"name", "description", "reference_price",
					"applicable_tax",
					"code", "created_by_user_id", "updated_by_user_id", "created", "updated"
				];
				let extra_keys: Array<string> = ['category_name'];
				this.item_search = this.rest_item_info.getSearchObject(query_params, fields, extra_keys);

				this.is_loading = true;
				this.item_search.limit = this.page_size;
				this.current_page = this.item_search.page;

				if (this.item_search.sort_order.length == 0)
				{
					this.item_search.sort_order = ['category_name_ASC'];
				}

				this.item_search.eq.status = 'ACTIVE';
				this.item_search.search_extra['for_listings'] = 1;
				this.item_search.search_extra['broad_search'] = 1;

				return this.rest_item_info.search(this.item_search);
			})
		).subscribe({
			next: (response) =>
			{
				if (this.item_search.eq.category_id)
				{
					if (response.data.length)
						this.category = response.data[0].category;
				}
				else
				{
					this.category = null;
				}

				this.item_info_array = response.data;
				this.setPages(this.current_page, response.total);
				this.is_loading = false;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});

		this.subs.sink = this.search_subject.pipe
		(
			debounceTime(300)
		).subscribe((search: string) =>
		{
			this.item_search.search_extra['category_name'] = search;
			this.item_search.page = 0;
			this.searchNoForceReload(this.item_search);
		}, (error) => this.rest.showError(error));
	}

	onSearch(evt: Event)
	{
		let search: string = (evt.target as HTMLInputElement).value;
		this.search_subject.next(search);
	}

	custom_search(search_object: SearchObject<Item>)
	{
		if (search_object.csv?.id)
		{
			search_object.csv.id = [];
		}
		this.search(search_object);
	}

	showCopyItem(item_info: ItemInfo)
	{
		this.item_to_copy = item_info;
		this.show_copy_item = true;
	}

	copyItem()
	{
		if (!this.item_to_copy?.item.id)
		{
			return;
		}

		this.is_loading = true;
		this.subs.sink = this.rest_item_info.get(this.item_to_copy.item.id)
		.subscribe({
			next: (response) =>
			{
				this.item_to_copy = response;
				this.copyCallback();
			},
			error: (_error) =>
			{
				this.is_loading = false;
				this.rest.showError('Ocurrio un error al cargar la informacion por favor intente de nuevo');
			}
		});
	}

	copyCallback()
	{
		if (!this.item_to_copy)
		{
			this.is_loading = false;
			return;
		}

		this.is_loading = true;
		let item = { ...this.item_to_copy.item, name: this.new_item_name };

		item.id = 0;
		item.code = '';

		let new_item: ItemInfo = {
			item: item,
			category: this.item_to_copy.category,
			exceptions: [],
			prices: [],
			records: [],
			serials: [],
			options: [],
			item_options: []
		};

		new_item.exceptions = this.item_to_copy.exceptions.map((ie: Item_Exception) =>
		{
			return { ...ie, id: 0 };
		});

		new_item.options = this.item_to_copy.options.map((item_option_info: ItemOptionInfo) =>
		{
			let option_values: ItemOptionValueInfo[] = item_option_info.values.map((item_option_value_info: ItemOptionValueInfo) =>
			{
				let iovi: ItemOptionValueInfo = {
					item: item_option_value_info.item,
					item_option_value:
					{
						id: 0,
						item_id: item_option_value_info.item_option_value.item_id,
						item_option_id: null,
						max_extra_qty: item_option_value_info.item_option_value.max_extra_qty,
						extra_price: item_option_value_info.item_option_value.extra_price,
						charge_type: item_option_value_info.item_option_value.charge_type,
						price: item_option_value_info.item_option_value.price,
						portion_amount: item_option_value_info.item_option_value.portion_amount ?? 0,
						status: 'ACTIVE'
					}
				};
				return iovi;
			});

			let item_option: Item_Option = {
				id: 0,
				item_id: item_option_info.item_option.item_id,
				name: item_option_info.item_option.name,
				included_options: item_option_info.item_option.included_options,
				max_options: item_option_info.item_option.max_options,
				min_options: item_option_info.item_option.min_options,
				min_selections: item_option_info.item_option.min_selections,
				included_extra_qty: item_option_info.item_option.included_extra_qty,
				max_extra_qty: item_option_info.item_option.max_extra_qty,
				status: 'ACTIVE'
			};

			let ioi: ItemOptionInfo = {
				item_option,
				values: option_values
			};
			return ioi;
		});

		this.subs.sink = this.rest_item_info.create(new_item).subscribe({
			next: (item) =>
			{
				this.rest.showSuccess('El artículo se copio con exito');
				let prices: Price[] = (this.item_to_copy?.prices || []).map((p: Price) =>
				{
					let np: Price = {
						id: 0,
						item_id: item.item.id,
						price_list_id: p.price_list_id,
						price_type_id: p.price_type_id,
						tax_included: p.tax_included,
						percent: 0,
						price: p.price,
						currency_id: p.currency_id,
						created: new Date(),
						created_by_user_id: null,
						updated: new Date(),
						updated_by_user_id: null
					};
					return np;
				});

				this.subs.sink = this.rest_price
				.batchCreate(prices)
				.subscribe({
					next: () =>
					{
						this.rest.showSuccess('Los precios se copiaron exitosamente al nuevo artículo');
						this.is_loading = false;
						this.show_copy_item = false;
						this.search(this.item_search);
					},
					error: (error) =>
					{
						this.rest.showError('El artículo se guardó exitosamente, Los precios no puediron guardarse. ' + error);
						this.search(this.item_search);
						this.is_loading = false;
						this.show_copy_item = false;
					}
				});
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}

	showConfirmDelete(item_info: ItemInfo)
	{
		this.subs.sink = this.confirmation
		.showConfirmAlert(item_info, "Eliminar Artículo", "Esta seguro de querer eliminar el articulo?")
		.pipe
		(
			filter((response) => response.accepted),
			mergeMap(() => this.rest_item_info.delete(item_info.item))
		).subscribe({
			next: () =>
			{
				this.item_info_array = this.item_info_array.filter((item) =>
				{
					return item.item.id != item_info.item.id;
				});
				this.rest.showSuccess('El artículo se elimino con exito');
			},
			error: (error) =>
			{
				this.rest.showError(error);
			}
		});
	}

	showImage(item_info: ItemInfo)
	{
		this.selected_item = item_info;
		this.show_image = true;
	}

	showPrintCodes(item_info: ItemInfo)
	{
		this.selected_item = item_info;
		this.show_print_codes = true;
		this.show_item_name = false;
		this.show_item_price = false;
		this.selected_price_id = null;
		this.code_price_options = [];
		this.code_text = '';
		this.code_quantity = 1;
		this.code_array = [0];
		this.loadCodePrices(item_info);
	}

	//El listado usa for_listings, que en el backend omite los precios, asi que
	//item_info.prices llega vacio. Se pide el articulo aparte para el selector.
	loadCodePrices(item_info: ItemInfo)
	{
		if (!item_info.item.id)
			return;

		this.loading_code_prices = true;

		this.subs.sink = forkJoin
		({
			item: this.rest_item_info.get(item_info.item.id),
			price_list: this.rest_price_list.search({ limit: 999999 }),
			price_type: this.rest.getPriceTypes(false),
			store: this.rest_store.search({ limit: 999999 })
		})
		.subscribe({
			next: (response) =>
			{
				let reference_price = response.item.item.reference_price || 0;
				let options: CodePriceOption[] = [];

				for (let price of (response.item.prices || []))
				{
					let price_list = response.price_list.data.find(pl => pl.id == price.price_list_id);
					let price_type = response.price_type.data.find(pt => pt.id == price.price_type_id);

					options.push
					({
						price_id: price.id,
						price_list_id: price.price_list_id,
						price_type_id: price.price_type_id,
						currency_id: price.currency_id || '',
						//Los tipos PERCENT no guardan el monto, se deriva del costo
						amount: price_type && price_type.model == 'PERCENT'
							? reference_price * (1 + price.percent)
							: price.price,
						price_list_name: price_list?.name || 'Lista ' + price.price_list_id,
						price_type_name: price_type?.name || 'Tipo ' + price.price_type_id
					});
				}

				this.code_price_options = options;
				this.selected_price_id = this.getPreferredPriceId(options, response.price_type.data, response.store.data);
				this.loading_code_prices = false;
				this.updateCodeText();
			},
			error: (error) =>
			{
				this.loading_code_prices = false;
				this.rest.showError(error);
			}
		});
	}

	//El precio de la lista de la sucursal del usuario. getPriceTypes ya devuelve los
	//tipos ordenados por sort_priority, asi que el primero que coincide es el principal.
	getPreferredPriceId(options: CodePriceOption[], price_type_list: Price_Type[], store_list: Store[]): number | null
	{
		let store = store_list.find(s => s.id == this.rest.user?.store_id);

		if (store)
		{
			for (let price_type of price_type_list)
			{
				let match = options.find(o => o.price_list_id == store.price_list_id && o.price_type_id == price_type.id);

				if (match)
					return match.price_id;
			}
		}

		return options.length ? options[0].price_id : null;
	}

	formatCodePrice(amount: number, currency_id: string): string
	{
		try
		{
			let formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: currency_id || 'USD', currencyDisplay: 'narrowSymbol' });
			return formatter.format(amount || 0);
		}
		catch (e)
		{
			return '$' + (amount || 0).toFixed(2);
		}
	}

	//Se cachea porque el form lo repite por cada copia a imprimir. Cuando queda
	//vacio no se manda y JsBarcode imprime el codigo crudo, como siempre.
	updateCodeText()
	{
		let parts: string[] = [];

		if (this.show_item_name && this.selected_item)
			parts.push(this.selected_item.item.name);

		if (this.show_item_price)
		{
			let option = this.code_price_options.find(o => o.price_id == this.selected_price_id);

			if (option)
				parts.push(this.formatCodePrice(option.amount, option.currency_id));
		}

		this.code_text = parts.join('  ');
	}

	onCodeQuantityChange(quantity: number)
	{
		this.code_quantity = quantity || 1;
		this.code_array = Array(this.code_quantity).fill(0);
	}

	generateCodes()
	{
		const formElement = document.getElementById('form_barcodes') as HTMLFormElement;
		if (formElement && this.selected_item)
		{
			const inputPrintFormat = document.createElement('input');
			inputPrintFormat.type = 'hidden';
			inputPrintFormat.name = 'printFormat';
			inputPrintFormat.value = this.print_format;
			formElement.appendChild(inputPrintFormat);

			formElement.submit();
		}
	}

	exportFile()
	{
		let SEARCH_LIMIT = 100;

		// Usar los filtros actuales en lugar de crear una búsqueda vacía
		// Se clona para no ensuciar la búsqueda de la pantalla y para pedir
		// precios e inventario, que for_listings omite en el backend
		let search: SearchObject<Item> = { ...this.item_search, search_extra: { ...this.item_search.search_extra } };
		search.search_extra['for_export'] = 1;
		search.limit = SEARCH_LIMIT;
		search.page = 0;

		this.subs.sink = this.rest_item_info
		.search(search)
		.pipe
		(
			mergeMap((response) =>
			{
				let observables = [of(response)];

				let items_promises: Observable<RestResponse<ItemInfo>>[] = [];
				let pages_needed = Math.ceil(response.total / SEARCH_LIMIT);

				for (let i = 1; i < pages_needed; i++)
				{
					// Clonar la búsqueda con filtros para cada página
					let s: SearchObject<Item> = { ...search, search_extra: { ...search.search_extra } };
					s.limit = SEARCH_LIMIT;
					s.page = i;
					observables.push(this.rest_item_info.search(s));
				}

				return forkJoin(observables);
			}),
			mergeMap((response) =>
			{
				let items = response.reduce((p, c) =>
				{
					p.push(...c.data);
					return p;
				}, [] as ItemInfo[]);

				let item_response: RestResponse<ItemInfo> = {
					total: items.length,
					data: items
				};

				return forkJoin
				({
					items: of(item_response),
					price_type: this.rest.getPriceTypes(false),
					price_list: this.rest_price_list.search({ limit: 999999 }),
					store: this.rest_store.search({ limit: 999999 })
				});
			})
		)
		.subscribe({
			next: (response) =>
			{
				let data: Record<string, string | number>[] = [];

				let headers = [
					'Id', 'Artículo',
					'Id Categoría',
					'Categoría',
					'Precio Referencia',
					'Porcentaje IEPS',
					'Porcentaje IVA',
					'Fecha Creación', 'Última Actualización'
				];
				let pl_list = response.price_list.data;
				let pt_list = response.price_type.data;
				let store_list = response.store.data;

				for (let price_list of pl_list)
				{
					for (let price_type of pt_list)
					{
						let name = 'Precio ' + price_list.name + ' - ' + price_type.name;
						headers.push(name);
					}
				}

				for (let s of store_list)
				{
					headers.push('Inventario ' + s.name);
				}


				for (let item_info of response.items.data)
				{
					let category_id = '';
					let category_name = '';

					if (item_info.category)
					{
						category_id = '';
						category_name = item_info.category.name;
					}

					let porcentaje_iva = item_info.item.applicable_tax === 'EXEMPT' ? 'Exento' :
						item_info.item.applicable_tax === 'DEFAULT' ? 'Por defecto' :
						item_info.item.applicable_tax === 'PERCENT' ? item_info.item.tax_percent : '';

					let obj: Record<string, string | number> =
					{
						'Id': item_info.item.id,
						'Artículo': item_info.item.name,
						'Código': item_info.item.code || '',
						'Id Categoría': category_id,
						'Categoría': category_name,
						'Precio Referencia': item_info.item.reference_price,
						'Porcentaje IEPS': item_info.item.ieps_value,
						'Porcentaje IVA': porcentaje_iva,
						'Fecha Creación': Utils.getLocalMysqlStringFromDate(item_info.item.created),
						'Última Actualización': Utils.getLocalMysqlStringFromDate(item_info.item.updated),
						'Tags': item_info?.item?.json_tags?.join(',') || ''
					};

					for (let pl of pl_list)
					{
						for (let pt of pt_list)
						{
							let p = item_info.prices.find(p => p.price_list_id == pl.id && pt.id == p.price_type_id);
							let name = 'Precio ' + pl.name + ' - ' + pt.name;
							let price = p ? p.price : '';
							obj[name] = price;
						}
					}

					for (let s of store_list)
					{
						let record = item_info.records.find(sr => sr.store_id == s.id);

						obj['Inventario ' + s.name] = record ? record.qty : 0;
					}
					data.push(obj);
				}

				ExcelUtils.array2xlsx(data, 'Artículos.xlsx', headers);
			},
			error: (error) => this.rest.showError(error)
		});
	}
}

import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { ParamMap, RouterModule } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { LoadingComponent } from '../../components/loading/loading.component';
import { SearchItemsComponent } from '../../components/search-items/search-items.component';
import { Store } from '../../modules/shared/RestModels';
import { ItemInfo } from '../../modules/shared/Models';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';

interface ItemSalesByClientRow
{
	order_id: number;
	order_hash_id: string;
	client_name: string;
	client_display: string;
	store_display: string;
	qty: number;
	item_total: number;
	order_total: number;
}

interface ItemSalesByClientTotals
{
	qty: number;
	item_total: number;
	order_total: number;
}

@Component({
	selector: 'app-item-sales-by-client',
	templateUrl: './item-sales-by-client.component.html',
	styleUrls: [],
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, SearchItemsComponent]
})
export class ItemSalesByClientComponent extends BaseComponent
{
	rest_store: RestSimple<Store> = this.rest.initRest('store', ['id', 'name', 'created', 'updated']);
	report_search: SearchObject<any> = this.getEmptySearch();
	store_array: Store[] = [];
	item_sales_by_client_array: ItemSalesByClientRow[] = [];
	totals: ItemSalesByClientTotals = { qty: 0, item_total: 0, order_total: 0 };
	start_date: string = '';
	end_date: string = '';
	selected_item_id: number | null = null;
	item_display: string = '';

	ngOnInit(): void
	{
		this.path = '/item-sales-by-client';
		this.setTitle('Ventas de Artículo por Cliente');

		this.subs.sink = this.route.queryParamMap.pipe(
			mergeMap((param_map: ParamMap) => {
				this.is_loading = true;
				this.report_search = this.getSearch(param_map, ['store_id'], ['item_id', 'start_timestamp', 'end_timestamp']);

				// Las fechas viajan en la url como UTC (ver BaseComponent.search),
				// por eso hay que leerlas como UTC y no con new Date().
				let start_param = this.report_search.search_extra['start_timestamp'];
				let start: Date;
				if (start_param instanceof Date)
				{
					start = start_param;
				}
				else if (start_param)
				{
					start = Utils.getDateFromUTCMysqlString(start_param as string);
				}
				else
				{
					start = new Date();
					start.setDate(1);
					start.setHours(0, 0, 0, 0);
				}
				this.report_search.search_extra['start_timestamp'] = start;

				let end_param = this.report_search.search_extra['end_timestamp'];
				let end: Date;
				if (end_param instanceof Date)
				{
					end = end_param;
				}
				else if (end_param)
				{
					end = Utils.getDateFromUTCMysqlString(end_param as string);
				}
				else
				{
					end = Utils.getEndOfMonth(new Date());
				}
				this.report_search.search_extra['end_timestamp'] = end;

				this.start_date = Utils.getLocalMysqlStringFromDate(start).replace(' ', 'T').substring(0, 16);
				this.end_date = Utils.getLocalMysqlStringFromDate(end).replace(' ', 'T').substring(0, 16);

				let item_id_param = this.report_search.search_extra['item_id'];
				this.selected_item_id = item_id_param ? Number(item_id_param) : null;
				if (!this.selected_item_id)
				{
					this.item_display = '';
				}

				let store_obs = this.store_array.length > 0
					? of({ data: this.store_array, total: this.store_array.length })
					: this.rest_store.search({ limit: 999999, eq: { status: 'ACTIVE' } });

				// Sin artículo seleccionado solo se cargan las sucursales;
				// el reporte requiere item_id (getItemSalesByClient.php).
				let report_obs = this.selected_item_id
					? this.rest.getReportByPath('getItemSalesByClient', {
						item_id: this.selected_item_id,
						store_id: this.report_search.eq['store_id'],
						start_timestamp: start,
						end_timestamp: end
					})
					: of(null);

				return forkJoin({ stores: store_obs, report: report_obs });
			}),
		).subscribe({
			next: (response) => {
				this.store_array = response.stores.data;
				this.item_sales_by_client_array = [];
				this.totals = { qty: 0, item_total: 0, order_total: 0 };

				if (response.report)
				{
					let row_array = Array.isArray(response.report.data) ? response.report.data : [];
					this.item_sales_by_client_array = row_array.map((row: any) => {
						let order_id = Number(row.order_id || 0);
						return {
							order_id: order_id,
							order_hash_id: Utils.getHashId(order_id),
							client_name: row.client_name || '',
							client_display: (row.client_name || '').trim() || 'Sin cliente',
							store_display: (row.store_name || '').trim() || 'Sin tienda',
							qty: Number(row.qty || 0),
							item_total: Number(row.item_total || 0),
							order_total: Number(row.order_total || 0)
						};
					});

					if (response.report.totals)
					{
						this.totals = {
							qty: Number(response.report.totals.qty || 0),
							item_total: Number(response.report.totals.item_total || 0),
							order_total: Number(response.report.totals.order_total || 0)
						};
					}
					else
					{
						for (let row of this.item_sales_by_client_array)
						{
							this.totals.qty += row.qty;
							this.totals.item_total += row.item_total;
							this.totals.order_total += row.order_total;
						}
					}

					let item_name = response.report.item_name || '';
					let item_code = response.report.item_code || '';
					this.item_display = (item_code ? item_code + ' - ' : '') + item_name;
				}

				this.is_loading = false;
			},
			error: (error) => {
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	onItemSelected(item_info: ItemInfo)
	{
		this.report_search.search_extra['item_id'] = item_info.item.id;
		this.selected_item_id = item_info.item.id;
		this.item_display = (item_info.item.code ? item_info.item.code + ' - ' : '') + item_info.item.name;
		this.performSearch();
	}

	performSearch()
	{
		if (!this.report_search.search_extra['item_id'])
		{
			this.showError('Selecciona un artículo');
			return;
		}
		super.search(this.report_search);
	}
}

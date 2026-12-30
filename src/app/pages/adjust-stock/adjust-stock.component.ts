import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, forkJoin, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Batch_Record, Item, Stock_Record, Store } from '../../modules/shared/RestModels';
import { ItemInfo, ItemStockInfo } from '../../modules/shared/Models';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { TransformStockComponent } from '../../components/transform-stock/transform-stock.component';

interface CBatchRow
{
	batch: string;
	expiration_date: string;
	current_qty: number;
	new_qty: number;
	input_name: string;
}

interface CNewBatchRow
{
	batch: string;
	expiration_date: string;
	qty: number;
	batch_input_name: string;
	expiration_input_name: string;
	qty_input_name: string;
}

interface CStoreStock
{
	store: Store;
	stock_record: Stock_Record;
	stock_input_name: string;
	batch_rows: CBatchRow[];
	new_rows: CNewBatchRow[];
	has_batches: boolean;
	total_qty: number;
}

@Component({
	selector: 'app-adjust-stock',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent, ModalComponent, TransformStockComponent],
	templateUrl: './adjust-stock.component.html',
	styleUrl: './adjust-stock.component.css'
})
export class AdjustStockComponent extends BaseComponent implements OnInit
{
	item_stock_info: ItemStockInfo | null = null;
	store_array: Store[] = [];
	store_stock_array: CStoreStock[] = [];
	stock_record_dictionary: Record<number, Stock_Record> = {};

	needs_batch_info: boolean = false;
	needs_batch: boolean = false;
	needs_expiration: boolean = false;
	new_row_counter: number = 0;

	current_item_id: number = 0;
	load_subscription: Subscription | null = null;
	show_transform_modal: boolean = false;
	transform_item_info: ItemInfo | null = null;
	transform_store_id: number = 0;

	rest_item_stock_info: Rest<Item, ItemStockInfo> = this.rest.initRest<Item, ItemStockInfo>('stock_by_item');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_batch_record: RestSimple<Batch_Record> = this.rest.initRestSimple<Batch_Record>('batch_record');

	ngOnInit(): void
	{
		this.setTitle('Ajustar Inventario');
		this.is_loading = true;
		this.stock_record_dictionary = {};

		this.subs.sink = this.route.paramMap.subscribe((param_map) =>
		{
			this.current_item_id = parseInt(param_map.get('item_id') ?? '', 10);
			this.loadItemStock(this.current_item_id);
		});
	}

	loadItemStock(item_id: number): void
	{
		this.is_loading = true;
		this.stock_record_dictionary = {};

		let stores_obx = this.store_array.length > 0
			? of({ data: this.store_array, total: this.store_array.length })
			: this.rest_store.search({ limit: 999999, sort_order: ['name_ASC'] });

		if (this.load_subscription)
			this.load_subscription.unsubscribe();

		this.load_subscription = forkJoin
		({
			stock_info: this.rest_item_stock_info.get(item_id),
			stores: stores_obx
		})
		.subscribe
		({
			next: (response) =>
			{
				for (let stock_record of response.stock_info.records)
				{
					this.stock_record_dictionary[stock_record.store_id] = stock_record;
				}

				for (let store of response.stores.data)
				{
					if (!(store.id in this.stock_record_dictionary))
					{
						this.stock_record_dictionary[store.id] =
						{
							created: new Date(),
							created_by_user_id: this.rest.user?.id ?? 0,
							description: '',
							id: 0,
							is_current: null,
							item_id: response.stock_info.item.id,
							movement_qty: 0,
							movement_type: 'ADJUSTMENT',
							order_item_id: null,
							previous_qty: 0,
							production_item_id: null,
							purchase_detail_id: null,
							qty: 0,
							serial_number_record_id: null,
							shipping_item_id: null,
							store_id: store.id,
							updated: new Date(),
							updated_by_user_id: this.rest.user?.id ?? 0
						};
					}
				}

				this.store_array = response.stores.data;
				this.item_stock_info = response.stock_info;
				this.transform_item_info = this.item_stock_info?.item ? { item: this.item_stock_info.item } as unknown as ItemInfo : null;

				let batch_option = this.item_stock_info?.item?.batch_option;
				this.needs_batch_info = !!batch_option && batch_option !== 'NONE';
				this.needs_batch = batch_option === 'BATCH_ONLY' || batch_option === 'BATCH_AND_EXPIRATION';
				this.needs_expiration = batch_option === 'EXPIRATION_ONLY' || batch_option === 'BATCH_AND_EXPIRATION';

				this.store_stock_array = this.store_array.map((store) => (
				{
					store: store,
					stock_record: this.stock_record_dictionary[store.id],
					stock_input_name: 'stock_record_' + store.id,
					batch_rows: [],
					new_rows: [],
					has_batches: false,
					total_qty: 0
				}));

				this.is_loading = false;

				if (this.needs_batch_info)
				{
					this.loadAllBatchRecords();
				}
			},
			error: (error) => this.showError(error)
		});
		this.subs.sink = this.load_subscription;
	}

	openTransformModal(view: CStoreStock): void
	{
		this.transform_store_id = view.store.id;
		this.show_transform_modal = true;
	}

	onStockTransformed(): void
	{
		this.show_transform_modal = false;
		this.loadItemStock(this.current_item_id);
	}

	updateStoreTotal(view: CStoreStock): void
	{
		view.total_qty = view.batch_rows.reduce((sum, row) => sum + Number(row.new_qty), 0);
	}

	loadAllBatchRecords(): void
	{
		let item_id = this.item_stock_info?.item?.id;
		if (!item_id) return;

		let loaders = this.store_array.map((store) => this.rest_batch_record.search
		({
			eq:
			{
				item_id: item_id,
				store_id: store.id,
				is_current: 1
			},
			gt: { qty: 0 },
			limit: 1000
		}));

		this.subs.sink = forkJoin(loaders).subscribe
		({
			next: (responses) =>
			{
				responses.forEach((response, index) =>
				{
					let view = this.store_stock_array[index];
					view.batch_rows = response.data.map((b) => (
					{
						batch: b.batch,
						expiration_date: b.expiration_date || '',
						current_qty: b.qty,
						new_qty: b.qty,
						input_name: 'qty_' + view.store.id + '_' + b.batch
					}));
					view.has_batches = view.batch_rows.length > 0;
					this.updateStoreTotal(view);
				});
			},
			error: (error) => this.showError(error)
		});
	}

	addNewBatchRow(view: CStoreStock): void
	{
		let i = this.new_row_counter++;
		view.new_rows.push
		({
			batch: '',
			expiration_date: '',
			qty: 0,
			batch_input_name: 'new_batch_' + view.store.id + '_' + i,
			expiration_input_name: 'new_exp_' + view.store.id + '_' + i,
			qty_input_name: 'new_qty_' + view.store.id + '_' + i
		});
	}

	removeNewBatchRow(view: CStoreStock, index: number): void
	{
		view.new_rows.splice(index, 1);
	}

	save(): void
	{
		if (this.needs_batch_info)
		{
			this.saveBatchMode();
		}
		else
		{
			this.saveSimpleMode();
		}
	}

	saveSimpleMode(): void
	{
		let info: Stock_Record[] = Object.values(this.stock_record_dictionary);
		this.subs.sink = this.rest.updatePath('stock_adjust', info).subscribe
		({
			next: () =>
			{
				this.showSuccess('Se ajustó el inventario exitosamente');
				this.location.back();
			},
			error: (error) => this.showError(error)
		});
	}

	saveBatchMode(): void
	{
		let has_changes = false;
		let records: Record<string, number | string | null | undefined>[] = [];

		for (let view of this.store_stock_array)
		{
			for (let row of view.batch_rows)
			{
				if (row.new_qty !== row.current_qty)
				{
					has_changes = true;
					let record: Record<string, number | string | null | undefined> =
					{
						item_id: this.item_stock_info?.item?.id,
						store_id: view.store.id,
						qty: row.new_qty,
						comment: 'Ajuste de inventario'
					};
					if (this.needs_batch)
					{
						record['batch'] = row.batch;
					}
					if (this.needs_expiration)
					{
						record['expiration_date'] = row.expiration_date;
					}
					records.push(record);
				}
			}

			for (let new_batch of view.new_rows)
			{
				if (new_batch.qty > 0 && (this.needs_batch ? new_batch.batch.trim() !== '' : true))
				{
					has_changes = true;
					let record: Record<string, number | string | null | undefined> =
					{
						item_id: this.item_stock_info?.item?.id,
						store_id: view.store.id,
						qty: new_batch.qty,
						comment: 'Nuevo lote agregado'
					};
					if (this.needs_batch)
					{
						record['batch'] = new_batch.batch;
					}
					if (this.needs_expiration)
					{
						record['expiration_date'] = new_batch.expiration_date;
					}
					records.push(record);
				}
			}
		}

		if (!has_changes)
		{
			this.showSuccess('No hay cambios por guardar');
			return;
		}

		this.subs.sink = this.rest.updatePath('stock_adjust', records).subscribe
		({
			next: () =>
			{
				this.showSuccess('Se ajustó el inventario exitosamente');
				this.location.back();
			},
			error: (error) => this.showError(error)
		});
	}
}

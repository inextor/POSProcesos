import { Component, EventEmitter, Injector, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable, map } from 'rxjs';
import { ItemInfo } from '../../modules/shared/Models';
import { Batch_Record, Item, Stock_Record } from '../../modules/shared/RestModels';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { LoadingComponent } from '../loading/loading.component';
import { SearchItemsComponent } from '../search-items/search-items.component';

interface StockRow
{
	batch: string | null;
	expiration_date: string | null;
	qty: number;
}

interface CStockRecordInfo
{
	stock_record: Stock_Record;
}

export interface TransformedStock
{
	source_item_id: number;
	target_item_id: number;
}

@Component({
	selector: 'app-transform-stock',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent, SearchItemsComponent],
	templateUrl: './transform-stock.component.html',
	styleUrl: './transform-stock.component.css'
})
export class TransformStockComponent extends BaseComponent implements OnInit
{
	@Input() item_info: ItemInfo | null = null;
	@Input() store_id: number = 0;
	@Output() transformed = new EventEmitter<TransformedStock>();
	@Output() cancelled = new EventEmitter<void>();

	source_row_array: StockRow[] = [];
	source_row: StockRow | null = null;
	target_item_info: ItemInfo | null = null;
	target_row_array: StockRow[] = [];

	source_uses_batch: boolean = false;
	source_image_url: string = '';
	target_image_url: string = '';
	target_unit_display: string = '-';

	qty: number | null = null;
	target_qty: number | null = null;
	is_target_qty_edited: boolean = false;
	reason: string = '';
	expiration_date: string = '';
	is_saving: boolean = false;

	rest_batch_record: RestSimple<Batch_Record> = this.rest.initRestSimple<Batch_Record>('batch_record');
	rest_stock_record_info: Rest<Stock_Record, CStockRecordInfo> = this.rest.initRest<Stock_Record, CStockRecordInfo>('stock_record_info');

	constructor(injector: Injector)
	{
		super(injector);
	}

	ngOnInit(): void
	{
		if (!this.item_info?.item)
			return;

		this.source_uses_batch = this.usesBatch(this.item_info.item);
		this.source_image_url = this.item_info.item.image_id ? this.rest.getImagePath(this.item_info.item.image_id) : '';
		this.is_loading = true;

		this.subs.sink = this.getStockRows(this.item_info.item).subscribe
		({
			next: (rows) =>
			{
				this.is_loading = false;
				this.source_row_array = rows.filter(row => row.qty > 0);
				this.source_row = this.source_row_array.length == 1 ? this.source_row_array[0] : null;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	onQtyChange(qty: number | null): void
	{
		this.qty = qty;
		this.suggestTargetQty();
	}

	onTargetQtyChange(target_qty: number | null): void
	{
		this.target_qty = target_qty;
		this.is_target_qty_edited = true;
	}

	// Con la misma unidad se sugiere la misma cantidad; con otra unidad se debe capturar lo que salio
	suggestTargetQty(): void
	{
		if (this.is_target_qty_edited || !this.item_info)
			return;

		this.target_qty = this.target_item_info && this.getUnit(this.item_info.item) == this.getUnit(this.target_item_info.item)
			? this.qty
			: null;
	}

	getUnit(item: Item): string
	{
		return (item.measurement_unit || '').trim().toLowerCase();
	}

	changeTarget(): void
	{
		this.target_item_info = null;
		this.target_row_array = [];
		this.target_image_url = '';
		this.target_unit_display = '-';
		this.target_qty = null;
		this.is_target_qty_edited = false;
	}

	usesBatch(item: Item): boolean
	{
		return !!item.batch_option && item.batch_option != 'NONE';
	}

	getStockRows(item: Item): Observable<StockRow[]>
	{
		let search = { eq: { item_id: item.id, store_id: this.store_id, is_current: 1 }, limit: 9999 };

		if (this.usesBatch(item))
		{
			return this.rest_batch_record.search(search).pipe
			(
				map(response => response.data.map(record => ({
					batch: record.batch,
					expiration_date: record.expiration_date || null,
					qty: Number(record.qty)
				})))
			);
		}

		return this.rest_stock_record_info.search(search).pipe
		(
			map(response => response.data.map(info => ({
				batch: null,
				expiration_date: null,
				qty: Number(info.stock_record.qty)
			})))
		);
	}

	onTargetSelected(target: ItemInfo): void
	{
		if (!this.item_info)
			return;

		let source_item = this.item_info.item;

		if (target.item.id == source_item.id)
		{
			this.showError('Selecciona un artículo diferente al de origen');
			return;
		}

		if (target.item.has_serial_number == 'YES')
		{
			this.showError('No se puede transformar a un artículo con números de serie');
			return;
		}

		let same_batch_use = this.usesBatch(source_item) == this.usesBatch(target.item);
		let same_expiration_use = (source_item.batch_option == 'EXPIRATION_ONLY') == (target.item.batch_option == 'EXPIRATION_ONLY');

		if (!same_batch_use || !same_expiration_use)
		{
			this.showError('"' + source_item.name + '" y "' + target.item.name + '" no manejan el lote de la misma forma');
			return;
		}

		this.is_loading = true;

		this.subs.sink = this.getStockRows(target.item).subscribe
		({
			next: (rows) =>
			{
				this.is_loading = false;
				this.target_item_info = target;
				this.target_image_url = target.item.image_id ? this.rest.getImagePath(target.item.image_id) : '';
				this.target_unit_display = target.item.measurement_unit || '-';
				this.target_row_array = rows;
				this.suggestTargetQty();
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		});
	}

	get source_stock(): number
	{
		return this.source_row_array.reduce((sum, row) => sum + row.qty, 0);
	}

	get target_stock(): number
	{
		return this.target_row_array.reduce((sum, row) => sum + row.qty, 0);
	}

	get target_row(): StockRow | undefined
	{
		return this.target_row_array.find(row => row.batch == this.source_row?.batch);
	}

	get needs_expiration(): boolean
	{
		return this.target_item_info?.item.batch_option == 'BATCH_AND_EXPIRATION'
			&& !!this.source_row
			&& !this.source_row.expiration_date
			&& !this.target_row?.expiration_date;
	}

	get exceeds_stock(): boolean
	{
		return !!this.source_row && !!this.qty && this.qty > this.source_row.qty;
	}

	get can_save(): boolean
	{
		return !!this.source_row
			&& !!this.target_item_info
			&& !!this.qty && this.qty > 0
			&& !!this.target_qty && this.target_qty > 0
			&& !this.exceeds_stock
			&& (!this.needs_expiration || !!this.expiration_date)
			&& !this.is_saving
			&& !this.is_loading;
	}

	save(): void
	{
		if (!this.can_save || !this.item_info || !this.target_item_info || !this.source_row)
			return;

		let ids: TransformedStock =
		{
			source_item_id: this.item_info.item.id,
			target_item_id: this.target_item_info.item.id
		};

		this.is_saving = true;

		this.subs.sink = this.rest.stockTransform
		({
			...ids,
			store_id: this.store_id,
			qty: this.qty as number,
			target_qty: this.target_qty as number,
			reason: this.reason.trim(),
			batch: this.source_row.batch || undefined,
			expiration_date: this.needs_expiration ? this.expiration_date : undefined
		})
		.subscribe
		({
			next: () =>
			{
				this.is_saving = false;
				this.showSuccess('La transformación se guardó correctamente');
				this.transformed.emit(ids);
			},
			error: (error) =>
			{
				this.is_saving = false;
				this.showError(error);
			}
		});
	}
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Store, Table } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-table',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './save-table.component.html',
	styleUrl: './save-table.component.css'
})
export class SaveTableComponent extends BaseComponent implements OnInit
{
	table: Table = GetEmpty.table();
	store_array: Store[] = [];

	rest_table: RestSimple<Table> = this.rest.initRestSimple<Table>('table');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');

	ngOnInit(): void
	{
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.setTitle(param_map.has('id') ? 'Actualizar Mesa' : 'Agregar Mesa');
				this.is_loading = true;

				return forkJoin
				({
					table: param_map.has('id') ? this.rest_table.get(param_map.get('id')) : of(GetEmpty.table()),
					stores: this.rest_store.search({ limit: 999999, sort_order: ['name_ASC'] })
				});
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.table = response.table;
				this.store_array = response.stores.data;
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}

	save()
	{
		this.is_loading = true;

		let on_response = {
			next: () =>
			{
				this.is_loading = false;
				this.rest.showSuccess(this.table.id ? 'Las mesa se actualizo exitosamente' : 'La mesa se guardo exitosamente');
				this.location.back();
			},
			error: (error: any) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		};

		this.subs.sink = this.table.id
			? this.rest_table.update(this.table).subscribe(on_response)
			: this.rest_table.create(this.table).subscribe(on_response);
	}
}

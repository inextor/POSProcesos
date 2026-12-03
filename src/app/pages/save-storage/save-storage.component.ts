import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Storage, Storage_Type, Store } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ImageUploaderComponent } from '../../components/image-uploader/image-uploader.component';

@Component({
	selector: 'app-save-storage',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ImageUploaderComponent],
	templateUrl: './save-storage.component.html',
	styleUrl: './save-storage.component.css'
})
export class SaveStorageComponent extends BaseComponent implements OnInit {
	storage: Storage = GetEmpty.storage();

	store_array: Store[] = [];
	storage_type_array: Storage_Type[] = [];

	rest_storage: RestSimple<Storage> = this.rest.initRestSimple<Storage>('storage');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_storage_type: RestSimple<Storage_Type> = this.rest.initRestSimple<Storage_Type>('storage_type');

	ngOnInit()
	{
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.setTitle(param_map.has('id') ? 'Actualizar Almacenaje' : 'Agregar Almacenaje');
				this.is_loading = true;

				return forkJoin
				({
					storage: param_map.has('id') ? this.rest_storage.get(param_map.get('id')) : of(GetEmpty.storage()),
					store: this.rest_store.search({ limit: 9999, sort_order: ['name_ASC'] }),
					storage_type: this.rest_storage_type.search({ limit: 9999 })
				});
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.storage = response.storage;
				this.store_array = response.store.data;
				this.storage_type_array = response.storage_type.data;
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

		this.storage.parent_storage_id = null;
		this.storage.level = 1;
		this.storage.storage_type_name = this.storage_type_array.find((type) => type.id == this.storage.storage_type_id)?.name ?? null;

		let on_response =
		{
			next: () =>
			{
				this.is_loading = false;
				this.rest.showSuccess(this.storage.id ? 'Sección de almacén se actualizó exitosamente' : 'Sección de almacén se guardó exitosamente');
				this.location.back();
			},
			error: (error: any) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		};

		this.subs.sink = this.storage.id
			? this.rest_storage.update(this.storage).subscribe(on_response)
			: this.rest_storage.create(this.storage).subscribe(on_response);
	}
}

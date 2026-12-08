import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Billing_Data, Price_List, Store } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ImageUploaderComponent } from '../../components/image-uploader/image-uploader.component';

@Component({
	selector: 'app-save-store',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ImageUploaderComponent],
	templateUrl: './save-store.component.html',
	styleUrl: './save-store.component.css'
})
export class SaveStoreComponent extends BaseComponent implements OnInit {
	store: Store = { ...GetEmpty.store(), status: 'ACTIVE', tax_percent: 8 };

	price_list_array: Price_List[] = [];
	billing_data_array: Billing_Data[] = [];
	print_receipt: string = '';
	coordinates: string = '';

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_price_list: RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');
	rest_billing_data: RestSimple<Billing_Data> = this.rest.initRestSimple<Billing_Data>('billing_data');

	ngOnInit()
	{
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.setTitle(param_map.has('id') ? 'Actualizar Sucursal' : 'Nueva Sucursal');
				this.is_loading = true;

				return forkJoin
				({
					store: param_map.has('id') ? this.rest_store.get(param_map.get('id')) : of({ ...GetEmpty.store(), status: 'ACTIVE', tax_percent: 8 } as Store),
					price_list: this.rest_price_list.search({ limit: 9999, sort_order: ['name_ASC'] }),
					billing_data: this.rest_billing_data.search({ limit: 9999 })
				});
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.store = response.store;
				this.print_receipt = this.store.print_receipt ? '' + this.store.print_receipt : '';
				this.coordinates = this.store.lat != null && this.store.lng != null ? this.store.lat + ',' + this.store.lng : '';

				this.price_list_array = response.price_list.data;
				this.billing_data_array = response.billing_data.data;

				if (this.price_list_array.length == 1)
				{
					this.store.price_list_id = this.price_list_array[0].id;
				}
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
		if (!this.extractCoordinates())
		{
			return;
		}
		this.is_loading = true;
		let obs = this.store.id
			? this.rest_store.update(this.store)
			: this.rest_store.create(this.store);

		this.subs.sink = obs.subscribe
		({
			next: (store) =>
			{
				this.store = store;
				this.rest.showSuccess('La informacion de la sucursal se guardo exitosamente');
				this.is_loading = false;
				this.router.navigate(['/list-store']);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}

	extractCoordinates(): boolean
	{
		let coordinates_trimmed = this.coordinates.trim();
		if (coordinates_trimmed == '')
		{
			this.store.lat = null;
			this.store.lng = null;
			return true;
		}
		let coordinates_parts = coordinates_trimmed.split(',');
		if (coordinates_parts.length != 2)
		{
			this.showError('Las coordenadas deben tener el formato latitud, longitud (ej: 31.8491003, -116.6093099)');
			return false;
		}
		let lat = parseFloat(coordinates_parts[0]);
		let lng = parseFloat(coordinates_parts[1]);
		if (isNaN(lat) || isNaN(lng))
		{
			this.showError('Las coordenadas deben tener el formato latitud, longitud (ej: 31.8491003, -116.6093099)');
			return false;
		}
		if (lat < -90 || lat > 90 || lng < -180 || lng > 180)
		{
			this.showError('La latitud debe estar entre -90 y 90 y la longitud entre -180 y 180');
			return false;
		}
		this.store.lat = lat;
		this.store.lng = lng;
		return true;
	}

	printReceiptChange(str_val: string)
	{
		this.print_receipt = str_val;
		if (str_val == '')
		{
			this.store.print_receipt = null;
			return;
		}
		this.store.print_receipt = parseInt(str_val);
	}
}

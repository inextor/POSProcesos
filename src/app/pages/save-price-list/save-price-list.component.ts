import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap, of } from 'rxjs';
import { ParamMap } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Price_List } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-price-list',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './save-price-list.component.html',
	styleUrl: './save-price-list.component.css'
})
export class SavePriceListComponent extends BaseComponent implements OnInit
{
	price_list:Price_List = GetEmpty.price_list();
	rest_price_list:RestSimple<Price_List> = this.rest.initRestSimple<Price_List>('price_list');

	ngOnInit():void
	{
		this.path = '/list-price-list';
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map:ParamMap) =>
			{
				if( param_map.has('id') )
				{
					this.is_loading = true;
					return this.rest_price_list.get(param_map.get('id'));
				}
				this.setTitle('Agregar lista de precios');
				return of(this.price_list);
			})
		).subscribe
		({
			next: (price_list:Price_List) =>
			{
				this.is_loading = false;
				this.price_list = price_list;
				if( price_list.id )
				{
					this.setTitle('Actualizar ' + price_list.name);
				}
			},
			error: (error) => this.showError(error)
		});
	}

	save():void
	{
		this.is_loading = true;
		this.subs.sink = (this.price_list.id ? this.rest_price_list.update(this.price_list) : this.rest_price_list.create(this.price_list)).subscribe
		({
			next: () =>
			{
				this.is_loading = false;
				this.showSuccess(this.price_list.id ? 'La lista de precios se actualizó exitosamente' : 'La lista de precios se guardó exitosamente');
				this.router.navigate(['/list-price-list']);
			},
			error: (error) => this.showError(error)
		});
	}
}

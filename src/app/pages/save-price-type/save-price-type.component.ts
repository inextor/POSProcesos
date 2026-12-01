import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { filter, mergeMap, of } from 'rxjs';
import { ParamMap } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Price_Type } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-price-type',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './save-price-type.component.html',
	styleUrl: './save-price-type.component.css'
})
export class SavePriceTypeComponent extends BaseComponent implements OnInit
{
	title = 'Agregar Tipo de consumo';
	price_type:Price_Type = this.getNewPriceType();
	rest_price_type:RestSimple<Price_Type> = this.rest.initRestSimple<Price_Type>('price_type');

	getNewPriceType():Price_Type
	{
		let price_type = GetEmpty.price_type();
		price_type.pv_bar_background_color = this.rest.preferences.pv_bar_background_color;
		price_type.pv_bar_text_color = this.rest.preferences.pv_bar_text_color;
		price_type.pv_bar_total_color = this.rest.preferences.pv_bar_total_color;
		if( !price_type.json_tags )
		{
			price_type.json_tags = [];
		}
		return price_type;
	}

	ngOnInit():void
	{
		this.path = '/list-price-type';
		this.setTitle(this.title);
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map:ParamMap) =>
			{
				if( param_map.has('id') )
				{
					this.is_loading = true;
					return this.rest_price_type.get(param_map.get('id'));
				}
				return of(this.price_type);
			})
		).subscribe
		({
			next: (price_type:Price_Type) =>
			{
				this.is_loading = false;
				if( !price_type.json_tags )
				{
					price_type.json_tags = [];
				}
				this.price_type = price_type;
				if( price_type.id )
				{
					this.title = 'Editar Tipo de Consumo ' + price_type.name;
					this.setTitle(this.title);
				}
			},
			error: (error) => this.showError(error)
		});
	}

	save():void
	{
		this.is_loading = true;
		this.subs.sink = (this.price_type.id ? this.rest_price_type.update(this.price_type) : this.rest_price_type.create(this.price_type)).subscribe
		({
			next: () =>
			{
				this.is_loading = false;
				this.showSuccess(this.price_type.id ? 'El tipo de consumo se actualizo exitosamente' : 'El tipo de consumo se guardo exitosamente');
				this.router.navigate(['/list-price-type']);
			},
			error: (error) => this.showError(error)
		});
	}

	confirmSave():void
	{
		let message = 'El modelo seleccionado modificara para que todos los precios de este tipo de consumo sean con el iva incluido,\n	seguro que desea continuar?';
		if( this.price_type.tax_model == 'PLUS_TAX' )
		{
			message = 'El modelo seleccionado modificara para que todos los precios de este tipo de consumo sean mas IVA,	seguro que desea continuar?';
		}
		this.subs.sink = this.confirmation.showConfirmAlert(this.price_type, 'Guardar tipo de consumo', message).pipe
		(
			filter((result) => result.accepted)
		).subscribe
		({
			next: () => this.save(),
			error: (error) => this.showError(error)
		});
	}

	addTag(tag:string):void
	{
		if( !this.price_type.json_tags )
		{
			this.price_type.json_tags = [];
		}
		if( this.price_type.json_tags.includes(tag.toLowerCase()) )
		{
			return;
		}
		this.price_type.json_tags.push(tag.toLowerCase());
	}
}

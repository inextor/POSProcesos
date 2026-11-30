import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { mergeMap, of } from 'rxjs';
import { ParamMap, RouterModule } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Billing_Data } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-billing-data',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent],
	templateUrl: './save-billing-data.component.html',
	styleUrl: './save-billing-data.component.css'
})
export class SaveBillingDataComponent extends BaseComponent implements OnInit
{
	billing_data:Billing_Data = GetEmpty.billing_data();
	rest_billing_data:RestSimple<Billing_Data> = this.rest.initRestSimple<Billing_Data>('billing_data');

	ngOnInit():void
	{
		this.path = '/list-billing-data';
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map:ParamMap) =>
			{
				this.is_loading = true;
				this.billing_data = GetEmpty.billing_data();
				if( param_map.has('id') )
				{
					this.setTitle('Editar datos De Facturación');
					return this.rest_billing_data.get(param_map.get('id'));
				}
				this.setTitle('Nuevos Datos De Facturación');
				return of(this.billing_data);
			})
		).subscribe
		({
			next: (billing_data:Billing_Data) =>
			{
				this.is_loading = false;
				this.billing_data = billing_data;
				if( this.billing_data.regimen_capital == null )
				{
					this.billing_data.regimen_capital = '';
				}
			},
			error: (error) => this.showError(error)
		});
	}

	save():void
	{
		this.is_loading = true;
		let success_message = this.billing_data.id ? 'La información de facturación se actualizó exitosamente' : 'La información de facturación se guardó exitosamente';
		let on_response =
		{
			next: () =>
			{
				this.is_loading = false;
				this.showSuccess(success_message);
				this.router.navigate(['/list-billing-data']);
			},
			error: (error:unknown) =>
			{
				this.is_loading = false;
				this.showError(error);
			}
		};
		this.subs.sink = this.billing_data.id
			? this.rest_billing_data.update(this.billing_data).subscribe(on_response)
			: this.rest_billing_data.create(this.billing_data).subscribe(on_response);
	}
}

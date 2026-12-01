import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, mergeMap } from 'rxjs';
import { ParamMap } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Currency, Currency_Rate, Store } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';

interface StoreCurrencyRate
{
	store:Store;
	currency_rate:Currency_Rate[];
}

@Component({
	selector: 'app-save-currency-rate',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './save-currency-rate.component.html',
	styleUrl: './save-currency-rate.component.css'
})
export class SaveCurrencyRateComponent extends BaseComponent implements OnInit
{
	rest_store:RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	rest_currency:RestSimple<Currency> = this.rest.initRestSimple<Currency>('currency');
	rest_currency_rate:RestSimple<Currency_Rate> = this.rest.initRestSimple<Currency_Rate>('currency_rate');
	store_currency_array:StoreCurrencyRate[] = [];

	ngOnInit():void
	{
		this.path = '/list-currency-rates';
		this.setTitle('Tipos de Cambio');
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((_param_map:ParamMap) =>
			{
				this.is_loading = true;
				return forkJoin
				({
					store_list: this.rest_store.search({ limit: 999999 }),
					currency_rate_list: this.rest_currency_rate.search({ limit: 999999 }),
					currency_list: this.rest_currency.search({ limit: 999999 })
				});
			})
		).subscribe
		({
			next: (responses) =>
			{
				this.is_loading = false;
				responses.store_list.data.forEach((store) =>
				{
					let store_currencies:Currency_Rate[] = [];
					responses.currency_list.data.forEach((currency) =>
					{
						if( currency.id != store.default_currency_id )
						{
							if( this.rest.user_permission.add_user == 1 || this.rest.user_permission.global_pos == 1 || store.id == this.rest.user?.store_id )
							{
								let currency_rate = responses.currency_rate_list.data.find((rate) => rate.store_id == store.id && rate.currency_id == currency.id);
								store_currencies.push
								({
									store_id: store.id,
									currency_id: currency.id,
									rate: currency_rate ? currency_rate.rate : 0,
									id: currency_rate ? currency_rate.id : 0
								});
							}
						}
					});
					if( store_currencies.length != 0 )
					{
						this.store_currency_array.push({ store: store, currency_rate: store_currencies });
					}
				});
			},
			error: (error) => this.showError(error)
		});
	}

	updateCurrencyRate(currency_id:string, id:number, rate:number, store_id:number):void
	{
		let store_currency = this.store_currency_array.find((item) => item.store.id == store_id);
		let currency_rate = store_currency?.currency_rate.find((item) => item.currency_id == currency_id);
		if( currency_rate )
		{
			currency_rate.rate = rate;
		}
		if( isNaN(rate) || rate <= 0 )
		{
			this.showError('Error, el valor de la moneda debe ser un número mayor a 0.');
			return;
		}
		this.subs.sink = this.rest_currency_rate.update({ currency_id: currency_id, id: id, rate: rate, store_id: store_id }).subscribe
		({
			next: () =>
			{
				this.showSuccess('Tipo de cambio actualizado para la sucursal ' + store_currency?.store.name);
			},
			error: (error) => this.showError(error)
		});
	}
}

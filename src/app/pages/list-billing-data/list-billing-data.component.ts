import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Billing_Data } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-billing-data',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-billing-data.component.html',
	styleUrl: './list-billing-data.component.css'
})
export class ListBillingDataComponent extends BaseComponent implements OnInit
{
	rest_billing_data:RestSimple<Billing_Data> = this.rest.initRestSimple<Billing_Data>('billing_data');
	billing_data_search:SearchObject<Billing_Data> = this.rest_billing_data.getEmptySearch();
	billing_data_array:Billing_Data[] = [];

	ngOnInit():void
	{
		this.path = '/list-billing-data';
		this.setTitle('Datos de facturación');
		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_param_map) =>
			{
				this.billing_data_search = this.getSearch(query_param_map, ['id', 'rfc', 'razon_social'], []);
				this.is_loading = true;
				this.current_page = this.billing_data_search.page;
				return this.rest_billing_data.search(this.billing_data_search);
			})
		).subscribe
		({
			next: (response) =>
			{
				this.setPages(this.current_page, response.total);
				this.billing_data_array = response.data;
			},
			error: (error) => this.showError(error)
		});
	}
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Pharos_Credentials } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-pharos-credentials',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		RouterModule,
		LoadingComponent,
		PaginationComponent,
		ShortDatePipe,
	],
	templateUrl: './list-pharos-credentials.component.html',
	styleUrl: './list-pharos-credentials.component.css'
})
export class ListPharosCredentialsComponent extends BaseComponent implements OnInit
{
	rest_pharos_credentials: RestSimple<Pharos_Credentials> = this.rest.initRestSimple<Pharos_Credentials>('pharos_credentials');
	pharos_credentials_search: SearchObject<Pharos_Credentials> = this.rest_pharos_credentials.getEmptySearch();
	pharos_credentials_array: Pharos_Credentials[] = [];

	ngOnInit(): void
	{
		this.path = '/list-pharos-credentials';
		this.setTitle('Pharos Credentials');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;
				this.pharos_credentials_search.limit = this.page_size;
				this.pharos_credentials_search = this.getSearch<Pharos_Credentials>(param_map, ['name', 'user', 'merchant_code', 'terminal_code'], []);
				this.current_page = this.pharos_credentials_search.page;
				return this.rest_pharos_credentials.search(this.pharos_credentials_search);
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.pharos_credentials_array = response.data;
				this.setPages(this.pharos_credentials_search.page, response.total);
			},
			error: (error) => this.showError(error)
		});
	}

	searchReport(): void
	{
		this.search(this.pharos_credentials_search);
	}
}

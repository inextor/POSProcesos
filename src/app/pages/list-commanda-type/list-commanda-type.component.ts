import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Commanda_Type } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-commanda-type',
	standalone: true,
	imports: [
		CommonModule,
		RouterModule,
		LoadingComponent,
		PaginationComponent,
		ShortDatePipe,
	],
	templateUrl: './list-commanda-type.component.html',
	styleUrl: './list-commanda-type.component.css'
})
export class ListCommandaTypeComponent extends BaseComponent implements OnInit
{
	rest_commanda_type: RestSimple<Commanda_Type> = this.rest.initRestSimple<Commanda_Type>('commanda_type');
	commanda_type_search: SearchObject<Commanda_Type> = this.rest_commanda_type.getEmptySearch();
	commanda_type_array: Commanda_Type[] = [];

	ngOnInit(): void
	{
		this.path = '/list-commanda-type';
		this.setTitle('Tipos de comanda');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;
				this.commanda_type_search.limit = this.page_size;
				this.commanda_type_search = this.getSearch<Commanda_Type>(param_map, ['id', 'name', 'created', 'updated'], []);
				this.current_page = this.commanda_type_search.page;
				return this.rest_commanda_type.search(this.commanda_type_search);
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.commanda_type_array = response.data;
				this.setPages(this.commanda_type_search.page, response.total);
			},
			error: (error) => this.showError(error)
		});
	}
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Subject, mergeMap } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Category } from '../../modules/shared/RestModels';
import { ExcelUtils } from '../../classes/ExcelUtils';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

@Component({
	selector: 'app-list-category',
	imports: [CommonModule, FormsModule, RouterModule, ShortDatePipe, LoadingComponent, ModalComponent, PaginationComponent],
	templateUrl: './list-category.component.html',
	styleUrl: './list-category.component.css'
})
export class ListCategoryComponent extends BaseComponent implements OnInit {
	rest_category: RestSimple<Category> = this.rest.initRestSimple<Category>('category', ['id', 'image_id', 'name', 'created_by_user_id', 'updated_by_user_id', 'code', 'created', 'updated'], ['parent_category_id']);
	search_category: SearchObject<Category> = this.rest_category.getEmptySearch();
	category_array: Category[] = [];
	search_subject = new Subject<string>();
	category_type: string = 'PRODUCT';
	show_image: boolean = false;
	selected_category: Category | null = null;

	ngOnInit()
	{
		this.path = '/list-category';
		this.setTitle('Categorías');

		this.subs.sink = this.getQueryParamObservable().pipe
		(
			mergeMap(([query_params, param_map]) =>
			{
				this.is_loading = true;
				this.category_type = param_map.get('type') || 'PRODUCT';
				this.path = param_map.get('type') ? '/list-category/' + this.category_type : '/list-category';
				this.search_category = this.rest_category.getSearchObject(query_params);
				this.search_category.limit = this.page_size;
				this.current_page = this.search_category.page;
				this.search_category.sort_order = ['name_ASC'];
				return this.rest_category.search(this.search_category);
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.category_array = response.data;
				this.setPages(this.current_page, response.total);
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});

		this.subs.sink = this.search_subject.pipe
		(
			debounceTime(300)
		).subscribe((search: string) =>
		{
			this.search_category.lk.name = search;
			this.search_category.page = 0;
			this.searchNoForceReload(this.search_category);
		});
	}

	onSearch(evt: Event)
	{
		let search: string = (evt.target as HTMLInputElement).value;
		this.search_subject.next(search);
	}

	deleteCategory(category: Category)
	{
		this.subs.sink = this.confirmation.showConfirmAlert
		(
			category,
			'Eliminar Categoría',
			'¿Esta seguro de eliminar la categoria "' + category.name + '"?'
		).pipe
		(
			filter((response) => response.accepted),
			mergeMap(() => this.rest_category.delete(category))
		).subscribe({
			next: () =>
			{
				this.rest.showSuccess('categoria eliminada');
				this.category_array = this.category_array.filter((i) => i.id != category.id);
			},
			error: (error) => this.rest.showError(error)
		});
	}

	showImage(category: Category)
	{
		this.selected_category = category;
		this.show_image = true;
	}

	export_categories()
	{
		this.subs.sink = this.rest_category.search({ limit: 9999999 }).subscribe({
			next: (response) =>
			{
				let headers = ['Id', 'Categoría', 'Fecha Creación', 'Última Actualización'];
				let rows = response.data.map((c) => ({
					'Id': c.id,
					'Categoría': c.name,
					'Fecha Creación': Utils.getLocalMysqlStringFromDate(c.created),
					'Última Actualización': Utils.getLocalMysqlStringFromDate(c.updated)
				}));
				ExcelUtils.array2xlsx(rows, 'Categorías.xlsx', headers);
			},
			error: (error) => this.rest.showError(error)
		});
	}
}

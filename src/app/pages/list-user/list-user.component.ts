import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { filter, forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { ConfirmationResult } from '../../modules/shared/services/confirmation.service';
import { Store, User } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

interface CUser extends User
{
	store_name_display: string | null;
	image_path: string | null;
}

@Component({
	selector: 'app-list-user',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-user.component.html',
	styleUrl: './list-user.component.css'
})
export class ListUserComponent extends BaseComponent implements OnInit
{
	rest_user: RestSimple<User> = this.rest.initRestSimple('user', [
		'id', 'default_billing_address_id', 'default_shipping_address_id', 'price_type_id',
		'store_id', 'credit_limit', 'name', 'username', 'email', 'phone', 'type', 'password',
		'image_id', 'created_by_user_id', 'updated_by_user_id', 'created', 'updated'
	]);
	rest_store: RestSimple<Store> = this.rest.initRestSimple('store');

	user_search: SearchObject<User> = this.rest_user.getEmptySearch();
	user_array: CUser[] = [];
	store_array: Store[] = [];
	list_user_title: string = '';

	ngOnInit()
	{
		this.path = '/list-user';
		this.setTitle('Usuarios');

		this.subs.sink = this.route.queryParamMap.pipe(
			mergeMap((query_param_map) =>
			{
				this.user_search = this.rest_user.getSearchObject(query_param_map);
				this.user_search.eq.type = 'USER';
				this.user_search.search_extra['user_permission.is_provider'] = 0;
				this.user_search.limit = this.page_size;
				this.current_page = this.user_search.page;
				this.is_loading = true;

				let stores_obx = this.store_array.length
					? of({ total: this.store_array.length, data: this.store_array })
					: this.rest_store.search({ limit: 99999, sort_order: ['name_ASC'] });

				return forkJoin({
					users: this.rest_user.search(this.user_search),
					stores: stores_obx
				});
			})
		).subscribe({
			next: (responses) =>
			{
				this.store_array = responses.stores.data;
				this.user_array = responses.users.data.map((user) => this.getCUser(user));

				if (this.user_search.lk?.name?.trim())
				{
					this.list_user_title = 'Búsqueda de usuario: ' + this.user_search.lk.name;
				}
				else
				{
					this.list_user_title = 'Usuarios';
				}

				this.setPages(this.user_search.page, responses.users.total);
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});
	}

	getCUser(user: User): CUser
	{
		let store = this.store_array.find((store) => user.store_id == store.id);

		return {
			...user,
			store_name_display: store?.name ?? null,
			image_path: user.image_id ? this.rest.getImagePath(user.image_id) : null
		};
	}

	deleteUser(user: CUser)
	{
		this.sink = this.confirmation.showConfirmAlert(
			user,
			'Eliminar usuario',
			'¿Estás seguro de eliminar este usuario?',
			'Eliminar',
			'Cancelar'
		).pipe(
			filter((result: ConfirmationResult) => result.accepted),
			mergeMap((result: ConfirmationResult) =>
			{
				return this.rest_user.delete(result.obj.user);
			})
		).subscribe({
			next: () =>
			{
				this.user_array = this.user_array.filter((u) => u.id != user.id);
			},
			error: (error) => this.showError(error)
		});
	}
}

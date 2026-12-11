import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Cash_Close, Store, User } from '../../modules/shared/RestModels';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';

interface CCashClose extends Cash_Close
{
	user_name_display: string;
	store_name_display: string | null;
	image_path: string | null;
}

@Component({
	selector: 'app-list-cash-close',
	imports: [CommonModule, RouterModule, LoadingComponent, PaginationComponent, ShortDatePipe],
	templateUrl: './list-cash-close.component.html',
	styleUrl: './list-cash-close.component.css'
})
export class ListCashCloseComponent extends BaseComponent implements OnInit
{
	rest_cash_close: RestSimple<Cash_Close> = this.rest.initRestSimple('cash_close', ['id', 'created_by_user_id', 'created', 'since']);
	rest_user: RestSimple<User> = this.rest.initRestSimple('user');
	rest_store: RestSimple<Store> = this.rest.initRestSimple('store');

	external_base_url: string = this.rest.getExternalAppUrl();

	cash_close_search: SearchObject<Cash_Close> = this.rest_cash_close.getEmptySearch();
	cash_close_array: CCashClose[] = [];

	ngOnInit()
	{
		this.path = '/list-cash-close';
		this.setTitle('Cortes de caja');

		this.subs.sink = this.getQueryParamObservable().pipe(
			mergeMap((param_maps) =>
			{
				let query_param_map = param_maps[0];
				let param_map = param_maps[1];

				this.cash_close_search = this.rest_cash_close.getSearchObject(query_param_map);

				// Legacy getCombinedSearch reset the operators on the route-param
				// pass, dropping the date filter from query params. Re-apply it here.
				if (query_param_map.has('ge.created'))
				{
					this.cash_close_search.ge.created = Utils.getDateFromUTCMysqlString(query_param_map.get('ge.created')!);
				}
				if (query_param_map.has('le.created'))
				{
					this.cash_close_search.le.created = Utils.getDateFromUTCMysqlString(query_param_map.get('le.created')!);
				}

				if (this.rest.user_permission.add_user)
				{
					if (param_map.has('user_id'))
					{
						this.cash_close_search.eq.created_by_user_id = parseInt(param_map.get('user_id')!, 10);
						this.path = '/list-cash-close/' + this.cash_close_search.eq.created_by_user_id;
					}
				}
				else
				{
					this.cash_close_search.eq.created_by_user_id = this.rest.user!.id;
					this.path = '/list-cash-close/' + this.rest.user!.id;
				}

				this.current_page = this.cash_close_search.page;
				this.cash_close_search.sort_order = ['id_DESC'];
				this.is_loading = true;

				let user_search: Partial<SearchObject<User>> = { limit: 99999, eq: { type: 'USER' }, csv: { id: [] } };

				if (param_map.has('user_id'))
				{
					user_search.csv!.id = [param_map.get('user_id')!];
				}

				let user_obs = this.rest.user_permission.add_user
					? this.rest_user.search(user_search)
					: of({ data: [this.rest.user as User], total: 1 });

				return forkJoin({
					users: user_obs,
					cash_closes: this.rest_cash_close.search(this.cash_close_search),
					stores: this.rest_store.search({ limit: 999999 })
				});
			})
		).subscribe({
			next: (responses) =>
			{
				this.cash_close_array = responses.cash_closes.data.map((cash_close) => this.getCCashClose(cash_close, responses.users.data, responses.stores.data));
				this.setPages(this.cash_close_search.page, responses.cash_closes.total);
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});
	}

	getCCashClose(cash_close: Cash_Close, user_array: User[], store_array: Store[]): CCashClose
	{
		let user = user_array.find((u) => u.id == cash_close.created_by_user_id);
		let store = user ? store_array.find((s) => s.id == user!.store_id) : undefined;

		return {
			...cash_close,
			user_name_display: user?.name ?? '',
			store_name_display: store?.name ?? null,
			image_path: user?.image_id ? this.rest.getImagePath(user.image_id) : null
		};
	}

	reprintCashClose(cash_close: CCashClose)
	{
		// USB reprint depends on PrinterService/CashCloseReportService, which are
		// not ported yet. Keep the legacy fallback: open the print-corte page
		// in the legacy app (no local print-corte route exists).
		let receipt = this.rest.preferences.default_cash_close_receipt;
		window.location.href = `${this.external_base_url}/#/print-corte/${receipt}/${cash_close.id}`;
	}
}

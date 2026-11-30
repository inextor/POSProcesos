import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Commanda, Commanda_Type, Store } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-commanda',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		RouterModule,
		LoadingComponent,
	],
	templateUrl: './save-commanda.component.html',
	styleUrl: './save-commanda.component.css'
})
export class SaveCommandaComponent extends BaseComponent implements OnInit
{
	rest_commanda: RestSimple<Commanda> = this.rest.initRestSimple<Commanda>('commanda');
	rest_commanda_type: RestSimple<Commanda_Type> = this.rest.initRestSimple<Commanda_Type>('commanda_type');
	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');
	commanda: Commanda = GetEmpty.commanda();
	store_array: Store[] = [];
	commanda_type_array: Commanda_Type[] = [];

	ngOnInit(): void
	{
		this.setTitle('Comanda');

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;
				return forkJoin
				({
					commanda: param_map.has('id') ? this.rest_commanda.get(param_map.get('id')) : of(GetEmpty.commanda()),
					commanda_types: this.rest_commanda_type.search({ limit: 9999, sort_order: ['name_ASC'] }),
					stores: this.rest_store.search({ limit: 9999, sort_order: ['name_ASC'] })
				});
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				this.commanda = response.commanda;
				this.commanda_type_array = response.commanda_types.data;
				this.store_array = response.stores.data;
			},
			error: (error) => this.showError(error)
		});
	}

	save(evt: Event): void
	{
		evt.preventDefault();
		this.is_loading = true;

		if (this.commanda.id)
		{
			this.subs.sink = this.rest_commanda.update(this.commanda).subscribe
			({
				next: () =>
				{
					this.is_loading = false;
					this.showSuccess('La comanda se actualizó exitosamente');
					this.router.navigate(['/list-commanda']);
				},
				error: (error) => this.showError(error)
			});
		}
		else
		{
			this.subs.sink = this.rest_commanda.create(this.commanda).subscribe
			({
				next: () =>
				{
					this.is_loading = false;
					this.showSuccess('La comanda se guardó exitosamente');
					this.router.navigate(['/list-commanda']);
				},
				error: (error) => this.showError(error)
			});
		}
	}
}

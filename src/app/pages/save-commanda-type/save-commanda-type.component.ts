import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Commanda_Type } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-commanda-type',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		RouterModule,
		LoadingComponent,
	],
	templateUrl: './save-commanda-type.component.html',
	styleUrl: './save-commanda-type.component.css'
})
export class SaveCommandaTypeComponent extends BaseComponent implements OnInit
{
	rest_commanda_type: RestSimple<Commanda_Type> = this.rest.initRestSimple<Commanda_Type>('commanda_type');
	commanda_type: Commanda_Type = GetEmpty.commanda_type();

	ngOnInit(): void
	{
		this.setTitle('Tipo de comanda');

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;
				if (param_map.has('id'))
				{
					return this.rest_commanda_type.get(param_map.get('id'));
				}
				return of(GetEmpty.commanda_type());
			})
		)
		.subscribe
		({
			next: (response: Commanda_Type) =>
			{
				this.is_loading = false;
				this.commanda_type = response;
			},
			error: (error) => this.showError(error)
		});
	}

	save(evt: Event): void
	{
		evt.preventDefault();
		this.is_loading = true;

		if (this.commanda_type.id)
		{
			this.subs.sink = this.rest_commanda_type.update(this.commanda_type).subscribe
			({
				next: () =>
				{
					this.is_loading = false;
					this.showSuccess('El tipo de comanda se actualizó exitosamente');
					this.router.navigate(['/list-commanda-type']);
				},
				error: (error) => this.showError(error)
			});
		}
		else
		{
			this.subs.sink = this.rest_commanda_type.create(this.commanda_type).subscribe
			({
				next: () =>
				{
					this.is_loading = false;
					this.showSuccess('El tipo de comanda se guardó exitosamente');
					this.router.navigate(['/list-commanda-type']);
				},
				error: (error) => this.showError(error)
			});
		}
	}
}

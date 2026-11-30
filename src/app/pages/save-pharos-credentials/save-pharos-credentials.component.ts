import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Pharos_Credentials } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-pharos-credentials',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		RouterModule,
		LoadingComponent,
	],
	templateUrl: './save-pharos-credentials.component.html',
	styleUrl: './save-pharos-credentials.component.css'
})
export class SavePharosCredentialsComponent extends BaseComponent implements OnInit
{
	rest_pharos_credentials: RestSimple<Pharos_Credentials> = this.rest.initRestSimple<Pharos_Credentials>('pharos_credentials');
	pharos_credentials: Pharos_Credentials = GetEmpty.pharos_credentials();

	ngOnInit(): void
	{
		this.setTitle('Credencial Pharos');

		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;
				if (param_map.has('id'))
				{
					return this.rest_pharos_credentials.get(param_map.get('id'));
				}
				return of(GetEmpty.pharos_credentials());
			})
		)
		.subscribe
		({
			next: (response: Pharos_Credentials) =>
			{
				this.is_loading = false;
				this.pharos_credentials = response;
			},
			error: (error) => this.showError(error)
		});
	}

	save(evt: Event): void
	{
		evt.preventDefault();
		this.is_loading = true;

		if (this.pharos_credentials.id)
		{
			this.subs.sink = this.rest_pharos_credentials.update(this.pharos_credentials).subscribe
			({
				next: () =>
				{
					this.is_loading = false;
					this.showSuccess('Las credenciales se actualizaron exitosamente');
					this.location.back();
				},
				error: (error) => this.showError(error)
			});
		}
		else
		{
			this.subs.sink = this.rest_pharos_credentials.create(this.pharos_credentials).subscribe
			({
				next: () =>
				{
					this.is_loading = false;
					this.showSuccess('Las credenciales se guardaron exitosamente');
					this.location.back();
				},
				error: (error) => this.showError(error)
			});
		}
	}
}

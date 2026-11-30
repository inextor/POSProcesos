import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { filter, mergeMap } from 'rxjs/operators';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Preferences } from '../../modules/shared/RestModels';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ImageUploaderComponent } from '../../components/image-uploader/image-uploader.component';
import { SaleAgentAssignmentMode, SALE_AGENT_ASSIGNMENT_MODES, SALE_AGENT_ASSIGNMENT_MODE_LABELS, isSaleAgentAssignmentMode } from '../../modules/shared/SaleAgentAssignmentMode';

@Component({
	selector: 'app-save-preferences',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent, ImageUploaderComponent],
	templateUrl: './save-preferences.component.html',
	styleUrl: './save-preferences.component.css'
})
export class SavePreferencesComponent extends BaseComponent implements OnInit
{
	preferences:Preferences = GetEmpty.preferences();
	rest_preferences:RestSimple<Preferences> = this.rest.initRestSimple<Preferences>('preferences');
	sale_agent_modes = SALE_AGENT_ASSIGNMENT_MODES;
	sale_agent_mode_labels = SALE_AGENT_ASSIGNMENT_MODE_LABELS;
	sale_agent_assignment_mode_supported = true;
	original_sale_agent_assignment_mode:SaleAgentAssignmentMode | undefined = undefined;
	charts_colors = '';

	ngOnInit():void
	{
		this.setTitle('Preferencias');
		this.is_loading = true;
		this.subs.sink = forkJoin
		({
			preferences: this.rest_preferences.search({ csv: { id: [1] }, limit: 1 })
		}).subscribe
		({
			next: (result) =>
			{
				this.is_loading = false;
				if( result.preferences.data.length == 1 )
				{
					this.preferences = result.preferences.data[0];
					this.rest.preferences = result.preferences.data[0];
					this.charts_colors = this.preferences.charts_colors ?? '';
					if( 'sale_agent_assignment_mode' in this.preferences && this.preferences.sale_agent_assignment_mode !== undefined )
					{
						this.sale_agent_assignment_mode_supported = true;
						this.original_sale_agent_assignment_mode = this.preferences.sale_agent_assignment_mode;
						if( !isSaleAgentAssignmentMode(this.preferences.sale_agent_assignment_mode) )
						{
							this.preferences.sale_agent_assignment_mode = 'CLIENT_OR_CREATOR';
						}
					}
					else
					{
						this.sale_agent_assignment_mode_supported = false;
						this.original_sale_agent_assignment_mode = undefined;
						this.preferences.sale_agent_assignment_mode = 'CLIENT_OR_CREATOR';
					}
					this.menuBackgroundTypeChange(this.preferences.menu_background_type);
				}
			},
			error: (error) => this.showError(error)
		});
	}

	save():void
	{
		if( this.sale_agent_assignment_mode_supported && !isSaleAgentAssignmentMode(this.preferences.sale_agent_assignment_mode) )
		{
			this.showError('sale_agent_assignment_mode debe ser CLIENT_OR_CREATOR, ORDER_CREATOR o NEVER');
			return;
		}
		let new_mode = this.preferences.sale_agent_assignment_mode;
		let old_mode = this.original_sale_agent_assignment_mode;
		if( this.sale_agent_assignment_mode_supported && new_mode && old_mode && new_mode !== old_mode )
		{
			this.is_loading = true;
			this.subs.sink = this.confirmation.showConfirmAlert(this.preferences, 'Cambiar asignación de agente', 'Esto afecta la asignación de agentes y comisiones de ventas sin agente asignado.').pipe
			(
				filter((response) => response.accepted),
				mergeMap(() => this.preferences.id ? this.rest_preferences.update(this.preferences) : this.rest_preferences.create(this.preferences))
			).subscribe
			({
				next: (response) => this.onSaved(response),
				error: (error) => this.showError(error)
			});
			return;
		}
		this.is_loading = true;
		this.subs.sink = (this.preferences.id ? this.rest_preferences.update(this.preferences) : this.rest_preferences.create(this.preferences)).subscribe
		({
			next: (response) => this.onSaved(response),
			error: (error) => this.showError(error)
		});
	}

	onSaved(response:Preferences):void
	{
		this.is_loading = false;
		this.rest.preferences = response;
		this.rest.applyTheme();
		localStorage.setItem('preferences', JSON.stringify(response));
		this.original_sale_agent_assignment_mode = response.sale_agent_assignment_mode;
		this.sale_agent_assignment_mode_supported = 'sale_agent_assignment_mode' in response;
		this.showSuccess('Las preferencias se actualizaron exitosamente');
	}

	updateNone(prop:string, evt:Event, default_color:string):void
	{
		let input = evt.target as HTMLInputElement;
		if( input.checked )
		{
			(this.preferences as unknown as Record<string, string | null>)[prop] = 'none';
		}
		else
		{
			(this.preferences as unknown as Record<string, string | null>)[prop] = default_color;
		}
	}

	menuBackgroundTypeChange(value:'IMAGE' | 'COLOR'):void
	{
		this.preferences.menu_background_type = value;
		if( value == 'IMAGE' )
		{
			this.preferences.menu_background_color = 'none';
			this.preferences.menu_color_opacity = 0;
		}
		else
		{
			this.preferences.menu_color_opacity = 100;
			this.preferences.menu_background_image_id = null;
		}
	}

	onChangeChartsColor(colors:string):void
	{
		this.preferences.charts_colors = colors;
		this.charts_colors = colors;
	}
}

import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { ProviderAdvance } from '../../modules/shared/Models';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../loading/loading.component';
import { MoneyInputDirective } from '../../modules/shared/directives/money-input.directive';

export interface SelectedProviderAdvance extends ProviderAdvance
{
	date_display: Date | null;
	amount: number;
}

// Elige anticipos ya entregados al proveedor como parte de un pago; se aplican al guardar el pago
@Component({
	selector: 'app-apply-provider-advance',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent, MoneyInputDirective],
	templateUrl: './apply-provider-advance.component.html',
	styleUrl: './apply-provider-advance.component.css'
})
export class ApplyProviderAdvanceComponent extends BaseComponent implements OnChanges
{
	@Input() provider_user_id: number | null = null;
	@Input() currency_id: string = 'MXN';
	@Input() pending: number = 0;
	@Input() selected_array: SelectedProviderAdvance[] = [];
	@Output() selected_arrayChange = new EventEmitter<SelectedProviderAdvance[]>();
	@Input() is_open: boolean = false;
	@Output() is_openChange = new EventEmitter<boolean>();

	advance_array: SelectedProviderAdvance[] = [];
	available_array: SelectedProviderAdvance[] = [];
	total_available: number = 0;

	ngOnChanges(changes: SimpleChanges): void
	{
		if (changes['provider_user_id'] || changes['currency_id'])
		{
			this.loadAdvances();
		}
		else if (changes['selected_array'])
		{
			this.filterAvailable();
		}
	}

	loadAdvances(): void
	{
		this.advance_array = [];
		this.filterAvailable();

		if (!this.provider_user_id)
		{
			return;
		}

		this.is_loading = true;

		this.subs.sink = this.rest.getReportByPath('getProviderAdvances', { provider_user_id: this.provider_user_id, only_available: 1 }).subscribe
		({
			next: (response: { data: ProviderAdvance[] }) =>
			{
				this.is_loading = false;
				this.advance_array = response.data
					.filter(advance => advance.currency_id === this.currency_id)
					.map(advance => ({
						...advance,
						date_display: advance.paid_date ? Utils.getDateFromUTCMysqlString(advance.paid_date) : null,
						amount: 0
					}));
				this.filterAvailable();
			},
			error: (error) => this.showError(error)
		});
	}

	filterAvailable(): void
	{
		this.available_array = this.advance_array.filter(advance =>
			!this.selected_array.some(selected => selected.bank_movement_id === advance.bank_movement_id)
		);
		this.total_available = this.available_array.reduce((total, advance) => total + advance.available_amount, 0);
	}

	open(): void
	{
		this.loadAdvances();
		this.is_openChange.emit(true);
	}

	close(): void
	{
		this.is_openChange.emit(false);
	}

	selectAdvance(advance: SelectedProviderAdvance): void
	{
		const selected_total = this.selected_array.reduce((total, selected) => total + (selected.amount || 0), 0);
		const remaining = Math.round((this.pending - selected_total) * 100) / 100;

		if (remaining <= 0)
		{
			this.showError('Los anticipos seleccionados ya cubren todo lo pendiente');
			return;
		}

		const selected = { ...advance, amount: Math.min(advance.available_amount, remaining) };

		this.selected_arrayChange.emit([...this.selected_array, selected]);
		this.close();
	}

	setAmount(advance: SelectedProviderAdvance, amount: number): void
	{
		advance.amount = amount;
		this.selected_arrayChange.emit([...this.selected_array]);
	}

	removeAdvance(advance: SelectedProviderAdvance): void
	{
		this.selected_arrayChange.emit(this.selected_array.filter(selected => selected !== advance));
	}
}

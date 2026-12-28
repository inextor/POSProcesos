import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Observable, filter, forkJoin, mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { ProviderAdvance } from '../../modules/shared/Models';
import { Bank_Account, User } from '../../modules/shared/RestModels';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';
import { MoneyInputDirective } from '../../modules/shared/directives/money-input.directive';
import { SearchProvidersComponent } from '../../components/search-providers/search-providers.component';

interface CProviderAdvance extends ProviderAdvance
{
	date_display: Date | null;
}

@Component({
	selector: 'app-provider-advances',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, SearchProvidersComponent, MoneyInputDirective],
	templateUrl: './provider-advances.component.html',
	styleUrl: './provider-advances.component.css'
})
export class ProviderAdvancesComponent extends BaseComponent implements OnInit
{
	bank_account_id: number | null = null;
	bank_account_array: Bank_Account[] = [];
	advance_array: CProviderAdvance[] = [];
	total_available: number = 0;

	provider: User | null = null;
	amount: number | null = null;
	transaction_type: string = 'TRANSFER';
	paid_date: string = '';
	today: string = '';
	reference: string = '';
	note: string = '';
	// Se conserva entre reintentos para no registrar dos veces el mismo anticipo
	sync_id: string = '';

	rest_bank_account: RestSimple<Bank_Account> = this.rest.initRestSimple<Bank_Account>('bank_account');

	ngOnInit(): void
	{
		this.path = '/provider-advances';
		this.setTitle('Anticipos a Proveedores');
		this.resetForm();
		this.is_loading = true;

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((query_params) =>
			{
				this.is_loading = true;
				this.bank_account_id = Number(query_params.get('bank_account_id')) || null;

				return forkJoin
				({
					bank_accounts: this.rest_bank_account.search({ limit: 9999 }),
					advances: this.getAdvances()
				});
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				this.bank_account_array = response.bank_accounts.data;
				this.setAdvances(response.advances.data);
			},
			error: (error) => this.showError(error)
		});
	}

	getAdvances(): Observable<{ data: ProviderAdvance[] }>
	{
		return this.rest.getReportByPath('getProviderAdvances', { bank_account_id: this.bank_account_id || 0 });
	}

	setAdvances(advance_array: ProviderAdvance[]): void
	{
		this.advance_array = [...advance_array].reverse().map(advance => ({
			...advance,
			date_display: advance.paid_date ? Utils.getDateFromUTCMysqlString(advance.paid_date) : null
		}));
		this.total_available = this.advance_array.reduce((total, advance) => total + advance.available_amount, 0);
	}

	resetForm(): void
	{
		this.provider = null;
		this.amount = null;
		this.reference = '';
		this.note = '';
		this.today = Utils.getLocalMysqlStringFromDate(new Date()).substring(0, 10);
		this.paid_date = this.today;
		this.sync_id = this.rest.getSyncId();
	}

	onBankAccountChange(): void
	{
		this.router.navigate([this.path], { queryParams: { bank_account_id: this.bank_account_id } });
	}

	cancelAdvance(advance: CProviderAdvance): void
	{
		const message = `Se devolverán $${advance.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} al saldo de la cuenta.`
			+ (advance.applied_amount > 0 ? ' Las compras pagadas con este anticipo volverán a quedar pendientes.' : '');

		this.subs.sink = this.confirmation.showConfirmAlert(advance, 'Cancelar anticipo', message, 'Cancelar anticipo', 'Regresar').pipe
		(
			filter(result => result.accepted),
			mergeMap(() =>
			{
				this.is_loading = true;
				return this.rest.cancelPayment(advance.payment_id);
			}),
			mergeMap(() => this.getAdvances())
		)
		.subscribe
		({
			next: (response) =>
			{
				this.showSuccess('El anticipo se canceló correctamente');
				this.setAdvances(response.data);
			},
			error: (error) => this.showError(error)
		});
	}

	save(): void
	{
		if (this.is_loading)
		{
			return;
		}

		if (!this.provider)
		{
			this.showError('Selecciona el proveedor');
			return;
		}

		if (!this.bank_account_id)
		{
			this.showError('Selecciona la cuenta bancaria');
			return;
		}

		if (!this.amount || this.amount <= 0)
		{
			this.showError('El monto debe ser mayor a 0');
			return;
		}

		// Con fecha de hoy el back usa la hora actual; en otra fecha se usa el mediodia para no cambiar de dia en UTC
		const paid_date = this.paid_date && this.paid_date !== this.today
			? Utils.getUTCMysqlStringFromDate(Utils.getDateFromLocalMysqlString(this.paid_date + ' 12:00:00'))
			: null;

		this.is_loading = true;

		this.subs.sink = this.rest.updatePath('add_provider_advance', {
			provider_user_id: this.provider.id,
			bank_account_id: this.bank_account_id,
			amount: this.amount,
			transaction_type: this.transaction_type,
			paid_date,
			reference: this.reference,
			note: this.note,
			sync_id: this.sync_id
		})
		.pipe
		(
			mergeMap(() => this.getAdvances())
		)
		.subscribe
		({
			next: (response) =>
			{
				this.showSuccess('El anticipo se registró correctamente');
				this.setAdvances(response.data);
				this.resetForm();
			},
			error: (error) => this.showError(error)
		});
	}
}

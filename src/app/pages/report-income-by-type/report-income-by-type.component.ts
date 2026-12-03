import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Store } from '../../modules/shared/RestModels';
import { RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Utils } from '../../modules/shared/Utils';
import { LoadingComponent } from '../../components/loading/loading.component';

interface IncomeReportSearch
{
	store_id: number | null;
	created: Date | null;
	start_str: string | null;
}

interface IncomeByTypeRow
{
	store_id: number | string | null;
	store_name: string;
	currency_id: string | null;
	type: string;
	type_display: string;
	total_income: number;
}

@Component({
	selector: 'app-report-income-by-type',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './report-income-by-type.component.html',
	styleUrl: './report-income-by-type.component.css'
})
export class ReportIncomeByTypeComponent extends BaseComponent implements OnInit
{
	report_search: SearchObject<IncomeReportSearch> = this.getEmptySearch();
	record_array: IncomeByTypeRow[] = [];
	store_array: Store[] = [];

	start_date: string = '';
	end_date: string = '';

	income_type: Record<string, string> =
	{
		'CASH': 'Efectivo',
		'CREDIT_CARD': 'Tarjeta Credito',
		'DEBIT_CARD': 'Tarjeta Debito',
		'TRANSFER': 'Transferencia',
		'CHECK': 'Cheque',
		'RETURN_DISCOUNT': 'DESCUENTO',
		'DIGITAL_WALLET': 'Monedero'
	};

	rest_store: RestSimple<Store> = this.rest.initRestSimple<Store>('store');

	ngOnInit(): void
	{
		this.path = '/report-income-by-type';
		this.setTitle('Tipos de ingreso');
		this.is_loading = true;

		let stores_obx = this.store_array.length
			? of({ data: this.store_array, total: this.store_array.length })
			: this.rest_store.search({ limit: 999999 });

		this.subs.sink = this.getQueryParamObservable().pipe
		(
			mergeMap((response) => forkJoin
			({
				query_params: of(response[0]),
				stores: stores_obx
			})),
			mergeMap((joined) =>
			{
				this.store_array = joined.stores.data;
				this.report_search = this.getSearch(joined.query_params, ['store_id', 'created'], []);

				if (!this.report_search.ge.created)
				{
					let start = new Date();
					start.setDate(1);
					start.setHours(0, 0, 0, 0);
					this.report_search.ge.created = start;
				}

				if (!this.report_search.le.created)
				{
					let end = new Date();
					end.setDate(1);
					end.setMonth(end.getMonth() + 1);
					end.setDate(end.getDate() - 1);
					end.setHours(23, 59, 59, 999);
					this.report_search.le.created = end;
				}

				this.report_search.search_extra['ares'] = this.rest.has_hades ? '1' : null;

				this.start_date = this.getInputValue(this.report_search.ge.created as Date);
				this.end_date = this.getInputValue(this.report_search.le.created as Date);

				let payload: Record<string, Date | number | null> =
				{
					'created>~': this.report_search.ge.created,
					'created<~': this.report_search.le.created,
					'store_id': null
				};

				if (this.report_search.eq.store_id)
				{
					payload['store_id'] = this.report_search.eq.store_id;
				}

				payload['ares'] = this.rest.has_hades ? 1 : null;

				return this.rest.getReport('getIncomeByType', payload);
			})
		)
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				let rows: IncomeByTypeRow[] = (response?.report ?? []).map((item: IncomeByTypeRow) =>
				{
					let store = this.store_array.find((s) => s.id == item.store_id);
					return {
						...item,
						store_name: store ? store.name : '',
						type_display: this.income_type[item.type] ?? ''
					};
				});
				this.record_array = rows;
			},
			error: (error) => this.showError(error)
		});
	}

	getInputValue(date: Date): string
	{
		let pad = (value: number) => ('' + value).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}

	searchReport(): void
	{
		this.search(this.report_search);
	}

	print(): void
	{
		this.rest.hideMenu();
		setTimeout(() => window.print(), 500);
	}
}

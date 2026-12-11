import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Rest, RestSimple, SearchObject } from '../../modules/shared/services/Rest';
import { Payroll, Payroll_Concept, Payroll_Value, User, Work_Log } from '../../modules/shared/RestModels';
import { forkJoin, mergeMap, of } from 'rxjs';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';
import { Utils } from '../../modules/shared/Utils';
import { RouterModule } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';

interface CWork_Log extends Work_Log
{
	day_name:string;
}

interface CPayroll_Value extends Payroll_Value
{
	payroll_concept_name: string;
}

interface CPayrollInfo
{
	payroll:Payroll;
	work_logs:CWork_Log[];
	payroll_values:CPayroll_Value[];
}

// Shape returned/accepted by the payroll_info endpoint (payroll.php info service):
// { payroll, values, user }. The page keeps its own display shape (CPayrollInfo).
interface PayrollInfo
{
	payroll: Payroll;
	values: Payroll_Value[];
	user?: User;
}

@Component({
    selector: 'app-save-payroll',
    imports: [CommonModule, RouterModule, FormsModule, ShortDatePipe],
    templateUrl: './save-payroll.component.html',
    styleUrl: './save-payroll.component.css'
})

export class SavePayrollComponent extends BaseComponent implements OnInit {

	rest_work_log: RestSimple<Work_Log> = this.rest.initRestSimple<Work_Log>('work_log');
	rest_user: RestSimple<User> = this.rest.initRestSimple<User>('user');
	rest_payroll_concept:RestSimple<Payroll_Concept> = this.rest.initRestSimple<Payroll_Concept>('payroll_concept');
	rest_payroll:RestSimple<Payroll> = this.rest.initRestSimple<Payroll>('payroll');
	rest_payroll_value:RestSimple<Payroll_Value> = this.rest.initRestSimple<Payroll_Value>('payroll_value');

	search_work_log_obj:SearchObject<Work_Log> = this.getEmptySearch();
	start_date:string = '';
	end_date:string = '';
	user_id:number | null = null;
	selected_user:User | null = null;

	payroll_concept_list:Payroll_Concept[] = [];
	payroll_info:CPayrollInfo = GetEmpty.payroll_info();
	users_list:User[] = [];
	selected_payroll_concept_id:number | null = null;

	days_list:string[] = [
		'Lunes',
		'Martes',
		'Miercoles',
		'Jueves',
		'Viernes',
		'Sabado',
		'Domingo'
	];

	rest_payroll_info: Rest<Payroll, PayrollInfo> = this.rest.initRest<Payroll, PayrollInfo>('payroll_info');

	ngOnInit()
	{
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map)=>
			{
				this.is_loading = true;
				let payroll_id: number | null = null;

				if ( param_map.has('id') )
				{
					payroll_id = parseInt(param_map.get('id') as string);
					this.path = 'edit-payroll';
				}
				else
				{
					this.path = 'create-payroll';
				}

				return forkJoin
				({
					users: this.rest_user.search
					({
						eq: { store_id: this.rest.user?.store_id, status: "ACTIVE", type: 'USER' },
						search_extra: { 'user_permission.is_provider': 0 }
					}),
					payroll_concepts: this.rest_payroll_concept.search({limit:9999}),
					payroll: payroll_id ? this.rest_payroll.get(payroll_id) : of(null)
				})
			}),
			mergeMap((result)=>
			{
				let search_work_log_obj = {};
				if(result.payroll != null)
				{
					search_work_log_obj =
					{
						ge:{date: result.payroll.start_date},
						le:{date: result.payroll.end_date},
						eq:{user_id: result.payroll.user_id},
						sort_order:['date_ASC']
					}
				}
				return forkJoin
				({
					users: of(result.users),
					payroll_concepts: of(result.payroll_concepts),
					payroll: of(result.payroll),
					work_log: result.payroll ? this.rest_work_log.search(search_work_log_obj) : of(null),
					payroll_values: result.payroll ? this.rest_payroll_value.search({eq:{payroll_id: result.payroll.id, status:'ACTIVE'}}) : of(null)

				})
			})
		)
		.subscribe({
			next: (responses)=>
			{
			let user = this.rest.user as User;

			this.users_list = responses.users.data;
			this.payroll_concept_list = responses.payroll_concepts.data;

			let work_log_list = responses.work_log ? responses.work_log.data : null;
			let payroll = responses.payroll ? responses.payroll : null;
			let payroll_values = responses.payroll_values ? responses.payroll_values.data : null;

			if( payroll && work_log_list && payroll_values)
			{
				this.user_id = payroll.user_id;
				this.start_date = payroll.start_date;
				this.end_date = payroll.end_date;
				this.payroll_info =
				{
					payroll: payroll,
					work_logs: this.mapWorkLogs(work_log_list),
					payroll_values: this.mapPayrollValues(payroll_values)
				}

				//add the concept values that are not in the payroll_values
				//(only those that are active & not in the payroll_values & payroll.paid_status == 'PENDING')
				if (payroll.paid_status != 'PAID')
				{
					this.payroll_concept_list.forEach((payroll_concept)=>
					{
						let payroll_value = this.payroll_info.payroll_values.find((pcv)=>pcv.payroll_concept_id == payroll_concept.id);
						if (!payroll_value && payroll_concept.status == "ACTIVE")
						{
							this.payroll_info.payroll_values.push
							({
								id:0,
								payroll_id: this.payroll_info.payroll.id,
								payroll_concept_id: payroll_concept.id,
								description: payroll_concept.name,
								value: parseInt(payroll_concept.formula) || 0, //esto se debe cambiar para cuando se empiecen a usar formulas ,
								status: 'ACTIVE',
								payroll_concept_name: payroll_concept.name,
								type: payroll_concept.type
							});
						}
					});
				}

				this.selected_user = this.users_list.find((user)=>user.id == payroll?.user_id) as User;

				this.calculatePayrollTotal();
			}
			else
			{
				this.start_date = Utils.getMysqlStringFromDate(new Date()).split(' ')[0];
				this.end_date = Utils.getMysqlStringFromDate(new Date()).split(' ')[0];

				//build the payroll_values
				let tmp_payroll_values:Payroll_Value[] = [];
				this.payroll_concept_list.forEach((payroll_concept)=>
				{
					if(payroll_concept.status == "ACTIVE")
					{
						tmp_payroll_values.push
						({
							id:0,
							payroll_id: 0,
							type: payroll_concept.type,
							description: 'desc',
							payroll_concept_id: payroll_concept.id,
							value: parseInt(payroll_concept.formula) || 0, //esto se debe cambiar para cuando se empiecen a usar formulas ,
							status: 'ACTIVE'
						});
					}
				});

				this.payroll_info =
				{
					payroll: {
						id:0,
						user_id: 0,
						store_id: user.store_id ?? 0, //en teoria deben de ser de la misma sucursal
						created_by_user_id: user.id,
						updated_by_user_id: user.id,
						start_date: this.start_date,
						end_date: this.end_date,
						subtotal:0,
						total:0,
						paid_status:"PENDING" as const,
						paid_timestamp: null,
						status:"ACTIVE" as const,
						created: new Date(),
						updated: new Date()
					},
					work_logs: [],
					payroll_values: this.mapPayrollValues(tmp_payroll_values)
				}
			}
			this.is_loading = false;
		},
		error: (error) =>
		{
			this.showError(error);
		}});
	}

	onFechaInicialChange(fecha:string)
	{
		this.payroll_info.payroll.start_date = fecha;
	}

	onFechaFinalChange(fecha:string)
	{
		this.payroll_info.payroll.end_date = fecha;
	}

	searchWorkLogs()
	{
		if( this.user_id == null || this.start_date == '' || this.end_date == '')
		{
			this.showError('Es necesario seleccionar un usuario y un rango de fechas');
			return;
		}

		this.selected_user = this.users_list.find((user)=>user.id == this.user_id) as User;
		if (this.selected_user)
		{
			this.payroll_info.payroll.user_id = this.selected_user.id;
			this.payroll_info.payroll.store_id = this.selected_user.store_id ?? this.payroll_info.payroll.store_id;
		}
		else
		{
			//si ya tenia uno seleccionado, regresarlo a su estado anterior
			if(this.payroll_info.payroll.user_id != 0)
			{
				this.user_id = this.payroll_info.payroll.user_id;
			}
			this.showError('No se encontro el usuario seleccionado');
			return;
		}

		let search_work_log_obj =
		{
			ge:{date: this.start_date},
			le:{date: this.end_date},
			eq:{user_id: this.user_id},
			sort_order:['date_ASC']
		}

		this.subs.sink = forkJoin
		({
			work_logs: this.rest_work_log.search(search_work_log_obj)
		})
		.subscribe((responses)=>
		{
			if( responses.work_logs.data.length == 0 )
			{
				//si no se encontraron registros de asistencia, reiniciar el payroll_info
				this.payroll_info.payroll =
				{
					...this.payroll_info.payroll,
					id:0,
					user_id: this.user_id as number,
					start_date: this.start_date,
					end_date: this.end_date,
					subtotal:0,
					total:0,
				}
				this.payroll_info.work_logs = [];
				this.payroll_info.payroll_values = [];
				this.showError('No se encontraron registros de asistencia');
				return;
			}
			this.payroll_info.work_logs = this.mapWorkLogs(responses.work_logs.data);

			this.calculatePayrollTotal();
		});
	}

	addNewConceptValue(evt: Event)
	{
		if( this.selected_payroll_concept_id == null)
		{
			this.showError('Es necesario seleccionar un concepto');
			return;
		}

		let payroll_concept = this.payroll_concept_list.find((payroll_concept)=>payroll_concept.id == this.selected_payroll_concept_id);

		if (!payroll_concept)
		{
			this.showError('No se encontro el concepto seleccionado');
			return;
		}

		this.payroll_info.payroll_values.push
		({
			id:0,
			payroll_id: this.payroll_info.payroll.id,
			payroll_concept_id: payroll_concept.id,
			value: parseInt(payroll_concept.formula) || 0, //esto se debe cambiar para cuando se empiecen a usar formulas ,
			description:'',
			status: 'ACTIVE',
			payroll_concept_name: payroll_concept.name,
			type: payroll_concept.type
		});

		this.calculatePayrollTotal();
	}

	mapWorkLogs(work_logs:Work_Log[])
	{
		return work_logs.map((work_log)=>
		{
			let day = new Date(work_log.date).getDay();
			return {
				...work_log,
				day_name: this.days_list[day]
			}
		});
	}

	mapPayrollValues(payroll_values:Payroll_Value[]): CPayroll_Value[]
	{
		return payroll_values.map((payroll_value)=>
		{
			let payroll_concept = this.payroll_concept_list.find((payroll_concept)=>payroll_concept.id == payroll_value.payroll_concept_id);
			return {
				...payroll_value,
				payroll_concept_name: payroll_concept?.name ?? ''
			}
		});
	}


	calculatePayrollTotal()
	{
		//calculate subtotal
		this.payroll_info.payroll.subtotal = 0;

		this.payroll_info.work_logs.forEach((work_log) =>
		{
			this.payroll_info.payroll.subtotal += work_log.total_payment;
		});

		this.payroll_info.payroll.total = this.payroll_info.payroll.subtotal;

		this.payroll_info.payroll_values.forEach((payroll_value)=>
		{
			let payroll_concept = this.payroll_concept_list.find((payroll_concept)=>payroll_concept.id == payroll_value.payroll_concept_id);

			if (payroll_concept && payroll_value.status == "ACTIVE")
			{
				if (payroll_concept.type == "DEDUCTION")
				{
					this.payroll_info.payroll.total -= payroll_value.value;
				}
				else
				{
					this.payroll_info.payroll.total += payroll_value.value;
				}
			}
		});
	}

	savePayroll(event:Event)
	{
		event.preventDefault();
		//this.searchWorkLogs();

		if( this.payroll_info.payroll.total <= 0 )
		{
			this.showError('El total de la nómina debe ser mayor a 0');
			return;
		}

		if (this.payroll_info.payroll.id == 0)
		{
			this.subs.sink = this.rest_payroll.create(this.payroll_info.payroll).pipe
			(
				mergeMap((response)=>
				{
					this.payroll_info.payroll = response;

					let payroll_values:Partial<Payroll_Value>[] = [];
					this.payroll_info.payroll_values.forEach((pcv)=>
					{
						if(pcv.status == 'ACTIVE')
						{
							payroll_values.push({
								payroll_id: response.id,
								payroll_concept_id: pcv.payroll_concept_id,
								value: pcv.value,
								type: pcv.type,
								status: 'ACTIVE',
								description: pcv.description,
							})
						}
					});

					return forkJoin
					({
						payroll: of(response),
						payroll_values: this.rest_payroll_value.batchCreate(payroll_values)
					})
				})
			)
			.subscribe((response)=>
			{
				this.showSuccess('Nómina creada correctamente');
				this.router.navigate(['/edit-payroll', response.payroll.id]);

			}, (error)=>
			{
				this.showError('Error creando nómina ' + error);
			});
		}
		else
		{
			//updating the payroll: the payroll_info endpoint expects { payroll, values }
			let payroll_info_to_update: PayrollInfo = {
				payroll: this.payroll_info.payroll,
				values: this.payroll_info.payroll_values,
				user: this.selected_user ?? undefined
			};
			this.subs.sink = this.rest_payroll_info.update(payroll_info_to_update)
			.subscribe((response)=>
			{
				this.payroll_info.payroll = response.payroll;
				if (response.values)
				{
					this.payroll_info.payroll_values = this.mapPayrollValues(response.values);
				}
				this.showSuccess('Nómina actualizada correctamente');
			}, (error)=>
			{
				this.showError('Error actualizando nómina ');
			});
		}
	}

	removePayrollValue(payroll_value: CPayroll_Value)
	{
		//this.payroll_info.payroll_values = this.payroll_info.payroll_values.filter((pcv)=>pcv.payroll_concept_id != payroll_value.payroll_concept_id);
		payroll_value.status = 'DELETED'
		this.calculatePayrollTotal();
	}

	justPrint()
	{
		window.print()
	}

}

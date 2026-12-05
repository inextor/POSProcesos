import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { catchError, forkJoin, mergeMap, of } from 'rxjs';
import { Cloudkron_Attendance, User, Work_Log } from '../../modules/shared/RestModels';
import { Rest, RestResponse, RestSimple } from '../../modules/shared/services/Rest';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Utils } from '../../modules/shared/Utils';
import { FormsModule } from '@angular/forms';
import { LoadingComponent } from '../../components/loading/loading.component';
import { syncCloudkron } from '../../modules/shared/CloudkronSync';

interface AttendanceDay
{
	hours_display: string;
	time_display: string;
	reason_display: string;
	css_class: string;
}

interface CUser
{
	user:User;
	day_array:AttendanceDay[];
	total_hours:number;
	extra_hours:number;
	late_arrives:number;
}

interface CloudkronResponse extends RestResponse<Cloudkron_Attendance>
{
	connected?: boolean;
}

const DAY_NAMES = 'Do,Lu,Ma,Mi,Ju,Vi,Sa'.split(',');

@Component({
	selector: 'app-list-user-attendance',
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './list-user-attendance.component.html',
	styleUrl: './list-user-attendance.component.css'
})
export class ListUserAttendanceComponent extends BaseComponent
{
	rest_user: Rest<User,User> = this.rest.initRestSimple<User>('user');
	rest_work_log: RestSimple<Work_Log> = this.rest.initRestSimple('work_log',['user_id','date']);
	//Con CloudKron conectado la asistencia se muestra tal cual el panel de CloudKron (por fecha de entrada).
	//El pago de panaderos sigue leyendo work_log por dia de produccion.
	rest_cloudkron: RestSimple<Cloudkron_Attendance> = this.rest.initRestSimple('cloudkron_sync');

	work_log_search = this.rest_work_log.getEmptySearch();

	start_date:string = '';
	date_array:string[] = [];
	date_label_array:string[] = [];
	cuser_array:CUser[] = [];
	is_cloudkron:boolean = false;
	cloudkron_warning:string = '';

	ngOnInit()
	{
		this.setTitle('Asistencia');

		this.subs.sink = this.route.queryParamMap.pipe
		(
			mergeMap((param_map)=>
			{
				this.is_loading = true;
				this.path = 'users-attendance';
				let search_obj = this.rest_user.getSearchObject(param_map);
				search_obj.eq.type = 'USER';
				search_obj.search_extra['user_permission.is_provider'] = 0;
				//Sin filtro de area: con CloudKron salen todos los que checan (tengan o no area de produccion)
				//y sin CloudKron se filtra despues a produccion, como siempre. Ver isUserShown()
				search_obj.sort_order = ['name_ASC'];
				search_obj.limit = 9999;

				if( this.rest.user?.production_area_id )
				{
					search_obj.eq.production_area_id = this.rest.user.production_area_id;
				}

				this.start_date = param_map.has('le.date')
					? (param_map.get('le.date') as string).substring(0,10)
					: Utils.getLocalMysqlStringFromDate( new Date() ).substring(0,10);

				this.setDates();

				return this.rest_user.search(search_obj);
			}),
			mergeMap((response:RestResponse<User>)=>
			{
				let empty_work_log:RestResponse<Work_Log> = { total:0, data:[] };
				let empty_cloudkron:CloudkronResponse = { total:0, data:[], connected:false };

				if( !response.data.length )
				{
					return forkJoin
					({
						users: of(response),
						work_log: of(empty_work_log),
						cloudkron: of(empty_cloudkron)
					});
				}

				let user_ids = response.data.map((user:User)=>user.id);
				let first_date = this.date_array[0];

				this.work_log_search.csv['user_id'] = user_ids;
				this.work_log_search.ge.date = first_date;
				this.work_log_search.le.date = this.start_date;
				this.work_log_search.limit = 9999;

				let cloudkron_search = this.rest_cloudkron.getEmptySearch();
				cloudkron_search.csv['user_id'] = user_ids;
				cloudkron_search.csv['status'] = ['OK','REVIEW'];
				cloudkron_search.ge['ck_date'] = first_date;
				cloudkron_search.le['ck_date'] = this.start_date;
				cloudkron_search.limit = 9999;

				//Primero se trae lo nuevo de CloudKron (no hay cron), luego se consulta
				return syncCloudkron( this.rest_cloudkron, first_date, this.start_date ).pipe
				(
					mergeMap((sync_result)=>
					{
						this.cloudkron_warning = sync_result.error;

						return forkJoin
						({
							users: of(response),
							work_log: this.rest_work_log.search( this.work_log_search ),
							//Si falla (sin permiso, back sin el endpoint) se usa la asistencia de siempre
							cloudkron: this.rest_cloudkron.search( cloudkron_search ).pipe
							(
								catchError(()=>of(empty_cloudkron))
							)
						});
					})
				);
			})
		)
		.subscribe
		({
			next:(response)=>
			{
				let cloudkron_response = response.cloudkron as CloudkronResponse;
				this.is_cloudkron = cloudkron_response.connected !== false;

				this.cuser_array = response.users.data
				.filter((user)=>this.isUserShown( user ))
				.map((user)=>
				{
					return this.is_cloudkron
						? this.getCloudkronCUser( user, cloudkron_response.data )
						: this.getWorkLogCUser( user, response.work_log.data );
				});

				this.is_loading = false;
			},
			error:(error)=>this.showError(error)
		});
	}

	//Con CloudKron: todos los que checan ahi (tienen numero de empleado), sean o no de produccion.
	//Sin CloudKron: solo produccion, como siempre funciono esta pantalla.
	isUserShown(user:User):boolean
	{
		return this.is_cloudkron
			? !!user.employee_code && user.status == 'ACTIVE'
			: !!user.production_area_id;
	}

	setDates()
	{
		this.date_array = [];
		this.date_label_array = [];

		for(let i=6;i>=0;i--)
		{
			let date = this.addDays( this.start_date, -i );
			let day = new Date( date+'T12:00:00' );
			this.date_array.push( date );
			this.date_label_array.push( DAY_NAMES[ day.getDay() ]+' '+day.getDate() );
		}
	}

	addDays(date:string, days:number):string
	{
		let d = new Date( date+'T12:00:00' );
		d.setDate( d.getDate() + days );
		return Utils.getLocalMysqlStringFromDate( d ).substring(0,10);
	}

	getCloudkronCUser(user:User, attendance_array:Cloudkron_Attendance[]):CUser
	{
		let total_hours = 0;

		let day_array = this.date_array.map((date)=>
		{
			let jornada_array = attendance_array
				.filter((attendance)=>attendance.user_id == user.id && attendance.ck_date == date )
				.sort((a,b)=>(a.check_in_local || '').localeCompare( b.check_in_local || '' ));

			if( !jornada_array.length )
				return this.getEmptyDay();

			let hours = jornada_array.reduce((sum,attendance)=>sum + (attendance.work_hours || 0), 0);
			total_hours += hours;

			let first = jornada_array[0];
			let last = jornada_array[ jornada_array.length - 1 ];
			let is_review = jornada_array.some((attendance)=>attendance.status == 'REVIEW');

			return {
				hours_display: this.getHoursDisplay( hours ),
				time_display: this.getTimeDisplay( first.check_in_local )+' - '+( last.check_out_local ? this.getTimeDisplay( last.check_out_local ) : '?' ),
				reason_display: jornada_array.filter((attendance)=>attendance.reason).map((attendance)=>attendance.reason).join('. '),
				css_class: is_review ? 'table-warning' : ''
			};
		});

		return { user, day_array, total_hours: this.round( total_hours ), extra_hours: 0, late_arrives: 0 };
	}

	getWorkLogCUser(user:User, work_log_array:Work_Log[]):CUser
	{
		let user_work_log_array = work_log_array.filter((work_log)=>work_log.user_id == user.id );
		let total_hours = 0;
		let extra_hours = 0;
		let late_arrives = 0;

		for(let work_log of user_work_log_array)
		{
			total_hours += work_log.hours;
			extra_hours += work_log.extra_hours;
			late_arrives += work_log.on_time == 'NO' ? 1 : 0;
		}

		let day_array = this.date_array.map((date)=>
		{
			let work_log = user_work_log_array.find((work_log)=>work_log.date == date );

			if( !work_log )
				return this.getEmptyDay();

			let start = work_log.start_timestamp ? this.getTimeDisplay( Utils.getLocalMysqlStringFromDate( work_log.start_timestamp ) ) : '';
			let end = work_log.end_timestamp ? this.getTimeDisplay( Utils.getLocalMysqlStringFromDate( work_log.end_timestamp ) ) : '';

			return {
				hours_display: this.getHoursDisplay( work_log.hours ),
				time_display: start ? start+' - '+( end || '?' ) : '',
				reason_display: '',
				css_class: work_log.on_time == 'NO' ? 'table-warning' : ''
			};
		});

		return {
			user,
			day_array,
			//redondeo a 2 decimales: evita ruido de punto flotante al sumar (0.02+0.05+0.02 = 0.09000000000000001)
			total_hours: this.round( total_hours ),
			extra_hours: this.round( extra_hours ),
			late_arrives
		};
	}

	getEmptyDay():AttendanceDay
	{
		return { hours_display: '-', time_display: '', reason_display: '', css_class: '' };
	}

	//Igual que el panel de CloudKron: 7 h 56 min
	getHoursDisplay(hours:number):string
	{
		let minutes = Math.round( hours * 60 );
		return Math.floor( minutes / 60 )+' h '+Utils.zero( minutes % 60 )+' min';
	}

	//"2026-12-01 20:49:04" => "8:49 pm"
	getTimeDisplay(mysql_date:string | null):string
	{
		if( !mysql_date )
			return '';

		let hour = parseInt( mysql_date.substring(11,13) );
		let minutes = mysql_date.substring(14,16);
		let suffix = hour >= 12 ? 'pm' : 'am';
		let hour_12 = hour % 12 == 0 ? 12 : hour % 12;

		return hour_12+':'+minutes+' '+suffix;
	}

	round(value:number):number
	{
		return Math.round( value * 100 ) / 100;
	}

	onFechaChange(fecha:string)
	{
		this.start_date = fecha;
		if( fecha )
		{
			this.work_log_search.ge.date = fecha;
			this.work_log_search.le.date = fecha;
		}
	}
}

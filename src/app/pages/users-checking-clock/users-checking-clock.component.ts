import { Component, OnInit } from '@angular/core';

import { User,Check_In, Cloudkron_Attendance } from '../../modules/shared/RestModels';
import { mergeMap, of, forkJoin, catchError } from 'rxjs';
import { RestResponse } from '../../modules/shared/services/Rest';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { FormsModule } from '@angular/forms';
import { ShortDatePipe } from '../../modules/shared/pipes/short-date.pipe';
import { RouterModule } from '@angular/router';
import { Utils } from '../../modules/shared/Utils';
import { syncCloudkron } from '../../modules/shared/CloudkronSync';

export interface UserCheckInfo
{
	user:User;
	current_check_in:Check_In | null;
	ordinary_hours: number;
	extra_hours: number;
	permission_hours: number;
	cloudkron_status_display: string;
	cloudkron_css_class: string;
}

interface CloudkronResponse extends RestResponse<Cloudkron_Attendance>
{
	connected?: boolean;
}

@Component({
    selector: 'app-users-checking-clock',
    imports: [FormsModule, ShortDatePipe, RouterModule],
    templateUrl: './users-checking-clock.component.html',
    styleUrl: './users-checking-clock.component.css'
})
export class UsersCheckingClockComponent extends BaseComponent implements OnInit
{
	user_checkin_info_list:UserCheckInfo[] = [];
	rest_user = this.rest.initRestSimple<User>('user',['id','username','name','email','type']);
	rest_check_in = this.rest.initRestSimple<Check_In>('check_in',['id','current']);
	//Con CloudKron conectado el estado sale de su reloj y aqui no se puede checar (el back tambien lo bloquea)
	rest_cloudkron = this.rest.initRestSimple<Cloudkron_Attendance>('cloudkron_sync');
	current_date = new Date();
	is_cloudkron:boolean = false;
	cloudkron_warning:string = '';

	ngOnInit()
	{
		//this.subs.sync =
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map)=>
			{
				this.is_loading = true;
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

				return this.rest_user.search(search_obj);
			}),
			mergeMap((response:RestResponse<User>)=>
			{
				let empty_cloudkron:CloudkronResponse = { total:0, data:[], connected:false };

				if( !response.data.length )
				{
					return forkJoin
					({
						users: of(response),
						check_ins: of({total:0, data:[]} as RestResponse<Check_In>),
						cloudkron: of(empty_cloudkron)
					});
				}

				let ids = response.data.map((i:User)=>i.id);
				let search_object = this.rest_check_in.getEmptySearch();

				search_object.csv['user_id'] = ids;
				search_object.eq.current = 1;

				//Desde ayer, para ver a los del turno de noche que entraron ayer y siguen dentro
				let cloudkron_search = this.rest_cloudkron.getEmptySearch();
				cloudkron_search.csv['user_id'] = ids;
				cloudkron_search.csv['status'] = ['OK','REVIEW'];
				cloudkron_search.ge['ck_date'] = this.getYesterday();
				cloudkron_search.limit = 9999;

				//Primero se trae lo nuevo de CloudKron (no hay cron), luego se consulta
				return syncCloudkron( this.rest_cloudkron, this.getYesterday(), this.getToday() ).pipe
				(
					mergeMap((sync_result)=>
					{
						this.cloudkron_warning = sync_result.error;

						return forkJoin
						({
							users: of( response),
							check_ins: this.rest_check_in.search( search_object ),
							cloudkron: this.rest_cloudkron.search( cloudkron_search ).pipe
							(
								catchError(()=>of(empty_cloudkron))
							)
						});
					})
				);
			}),
			mergeMap((response)=>
			{
				let cloudkron_response = response.cloudkron as CloudkronResponse;
				this.is_cloudkron = cloudkron_response.connected !== false;

				let result:UserCheckInfo[] = [];

				for(let user of response.users.data.filter((user)=>this.isUserShown( user )))
				{
					let current_check_in = response. check_ins. data. find(checkin=>user.id == checkin.user_id ) || null;
					let user_check_info:UserCheckInfo = {
						user,
						current_check_in,
						ordinary_hours: 0,
						extra_hours: 0,
						permission_hours: 0,
						cloudkron_status_display: '',
						cloudkron_css_class: ''
					};

					if( this.is_cloudkron )
						this.setCloudkronStatus( user_check_info, cloudkron_response.data );

					result.push( user_check_info );
				}

				return of(result)
			})
		)
		.subscribe
		({
			next:(response)=>
			{
				this.user_checkin_info_list = response;
				this.is_loading = false;
			},
			error:(error)=>this.showError(error)
		})
	}

	//Con CloudKron: todos los que checan ahi (tienen numero de empleado), sean o no de produccion.
	//Sin CloudKron: solo produccion, como siempre funciono esta pantalla.
	isUserShown(user:User):boolean
	{
		return this.is_cloudkron
			? !!user.employee_code && user.status == 'ACTIVE'
			: !!user.production_area_id;
	}

	setCloudkronStatus(user_check_info:UserCheckInfo, attendance_array:Cloudkron_Attendance[])
	{
		let today = this.getToday();
		let last = attendance_array
			.filter((attendance)=>attendance.user_id == user_check_info.user.id )
			.sort((a,b)=>(b.check_in_local || '').localeCompare( a.check_in_local || '' ))[0];

		if( last && !last.check_out_local )
		{
			let day = last.ck_date == today ? '' : ' (ayer)';
			user_check_info.cloudkron_status_display = 'Dentro desde '+this.getTimeDisplay( last.check_in_local )+day;
			user_check_info.cloudkron_css_class = 'bg-success';
			return;
		}

		if( last && last.check_out_local && last.check_out_local.substring(0,10) == today )
		{
			user_check_info.cloudkron_status_display = 'Salio '+this.getTimeDisplay( last.check_out_local );
			user_check_info.cloudkron_css_class = 'bg-secondary';
			return;
		}

		user_check_info.cloudkron_status_display = 'Sin checar hoy';
		user_check_info.cloudkron_css_class = 'bg-light text-dark border';
	}

	getToday():string
	{
		return Utils.getLocalMysqlStringFromDate( new Date() ).substring(0,10);
	}

	getYesterday():string
	{
		let yesterday = new Date();
		yesterday.setDate( yesterday.getDate() - 1 );
		return Utils.getLocalMysqlStringFromDate( yesterday ).substring(0,10);
	}

	//"2026-12-01 20:49:04" => "8:49 pm"
	getTimeDisplay(mysql_date:string | null):string
	{
		if( !mysql_date )
			return '';

		let hour = parseInt( mysql_date.substring(11,13) );
		let suffix = hour >= 12 ? 'pm' : 'am';
		let hour_12 = hour % 12 == 0 ? 12 : hour % 12;

		return hour_12+':'+mysql_date.substring(14,16)+' '+suffix;
	}

	//Vuelve a cargar, y al cargar se sincroniza con CloudKron
	refreshCloudkron()
	{
		this.ngOnInit();
	}

	checkInOut(ucil: UserCheckInfo)
	{
		//Con CloudKron no se checa desde aqui (evita un check out por accidente)
		if( this.is_cloudkron )
			return;

		let user_id = ucil.user.id;

		this.subs.sink = this.rest_check_in.create({ user_id })
		.subscribe(
		{
			next:(response)=>
			{
				ucil.current_check_in = response;
				if( response.end_timestamp == null )
				{
					ucil.current_check_in = response;
				}
				else
				{
					ucil.current_check_in = null;
				}
			},
			error:(error:any )=>
			{
				this.showError( error )
			}
		})
	}
}

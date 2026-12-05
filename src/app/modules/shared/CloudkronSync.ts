import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import { Cloudkron_Attendance } from './RestModels';
import { RestSimple } from './services/Rest';
import { Utils } from './Utils';

export interface CloudkronSyncResult
{
	connected: boolean;
	error: string;
}

//No hay cron: las pantallas que usan la asistencia (pago de produccion, asistencia, checador)
//sincronizan el rango que van a mostrar antes de consultarlo. Si falla no bloquea la pantalla,
//solo regresa el error para avisar que los datos pueden no estar al dia.
export function syncCloudkron(rest_cloudkron:RestSimple<Cloudkron_Attendance>, from:string, to:string):Observable<CloudkronSyncResult>
{
	let today = Utils.getLocalMysqlStringFromDate( new Date() ).substring(0,10);
	let sync_to = to > today ? today : to;

	if( from > sync_to )
		return of({ connected: true, error: '' });

	return rest_cloudkron.create({ from, to: sync_to, apply: true }).pipe
	(
		map((response:any)=>({ connected: response?.connected !== false, error: '' })),
		catchError((error:HttpErrorResponse)=>
		{
			//Sin permiso (p.ej. un panadero viendo su pago) simplemente no sincroniza
			if( error.status == 403 )
				return of({ connected: true, error: '' });

			let message = error.error?.error || 'No se pudo actualizar desde CloudKron';
			return of({ connected: true, error: message+'. La asistencia puede no estar al dia.' });
		})
	);
}

import { HttpErrorResponse } from '@angular/common/http';
import { Keyboard_Shortcut} from './RestModels';


export interface Coordinates
{
	lat:number;
	lng:number;
}


export class ErrorMessage{

	count:number;
	message:string;
	type:string;
	msg_button:string;
	color:string;

	constructor(message:string,type:string)
	{
		this.message	= message;
		this.type	= type;
		this.count = 0;

		if( type == 'alert-success')
		{
			this.msg_button = '✔️';
			this.color = 'green';
		}
		else
		{
			this.msg_button = '✖';
			this.color = 'red';
		}
	}
}

interface StopPropagationFunction{
	(): boolean;
}

export interface KeyboardShortcutEvent
{
	event:KeyboardEvent;
	shortcut:Keyboard_Shortcut;
	stopPropagation: StopPropagationFunction;
}

function isIso8601(value:any):boolean
{
	if( typeof value === 'string' )
	{
		return /^\d{4}-\d{2}-\d{2}(T|\s)\d{2}:\d{2}:\d{2}/.test( value )
	}

	return false;
}

export class Utils
{

	static getLocalDateFromMysqlString(str:string):Date | null
	{
		if (str == null)
			return null;

		let components = str.split(/-|:|\s|T/g);

		if (components.length == 3)
			components.push('0', '0', '0');

		let d = new Date(parseInt(components[0]), //Year
			parseInt(components[1]) - 1, //Month
			parseInt(components[2]), //Day
			parseInt(components[3]), //Hour
			parseInt(components[4])) //Minutes
		return d;
	}

	static getEndOfMonth(date:Date):Date
	{
		let month = new Date();
		month.setTime(date.getTime());
		month.setHours(23,59,59,0);
		month.setMonth(month.getMonth()+1);
		month.setDate(0);
		return month;
	}

	static zero(n: number): string
	{
		return n < 10 ? '0' + n : '' + n;
	}

	// Hashid para links: reversible, esconde el id secuencial en la url.
	// El texto visible sigue siendo el id; solo cambia el segmento de la url.
	// El prefijo 'z' evita que un hashid parezca un id numerico en la url.
	static hash_id_alphabet: string = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
	static hash_id_salt: number = 1540483477;
	static hash_id_multiplier: number = 2654435761;

	static getHashId(id: number): string
	{
		if (!id || !Number.isInteger(id) || id < 1)
		{
			return '';
		}

		let scrambled = (Math.imul(id ^ Utils.hash_id_salt, Utils.hash_id_multiplier) >>> 0);
		let payload = scrambled * 62 + (scrambled % 62);

		let hash_id = '';
		let rest = payload;
		do
		{
			hash_id = Utils.hash_id_alphabet[rest % 62] + hash_id;
			rest = Math.floor(rest / 62);
		}
		while (rest > 0);

		return 'z' + hash_id;
	}

	static getIdFromHashId(hash_id: string): number | null
	{
		if (!hash_id || hash_id[0] !== 'z')
		{
			return null;
		}

		let payload = 0;
		for (let i = 1; i < hash_id.length; i++)
		{
			let digit = Utils.hash_id_alphabet.indexOf(hash_id[i]);
			if (digit < 0)
			{
				return null;
			}
			payload = payload * 62 + digit;
			if (payload > 9007199254740991)
			{
				return null;
			}
		}

		let check = payload % 62;
		let scrambled = Math.floor(payload / 62);
		if (scrambled > 4294967295 || scrambled % 62 !== check)
		{
			return null;
		}

		// Inverso modular del multiplicador impar, modulo 2^32 (Newton, via Math.imul).
		let multiplier = Utils.hash_id_multiplier | 0;
		let inverse = 1;
		for (let i = 0; i < 5; i++)
		{
			inverse = Math.imul(inverse, 2 - Math.imul(multiplier, inverse));
		}

		let id = (Math.imul(scrambled | 0, inverse) ^ Utils.hash_id_salt) >>> 0;
		if (id < 1 || Utils.getHashId(id) !== hash_id)
		{
			return null;
		}

		return id;
	}

	static getDateFromUTCMysqlString(str:string):Date
	{
		let components = str.split(/-|:|\s|T/g);

		let f:number[] = [];

		f.push( parseInt(components[0]) );
		f.push( parseInt(components[1])-1 );
		f.push( parseInt(components[2]) );
		f.push( components.length<4?0:parseInt(components[3]))
		f.push( components.length<5?0:parseInt(components[4]))

		let utcTime = Date.UTC(
			f[0],
			f[1],
			f[2],
			f[3],
			f[4]
		);

		let d = new Date();
		d.setTime(utcTime);

		return d;

	}
	static getDateFromMysqlString(str:string):Date
	{
		return Utils.getDateFromUTCMysqlString(str);
	}

	static getDateFromLocalMysqlString(str:string):Date
	{
		let components = str.split(/-|:|\s|T/g);

		let f:number[] = [];

		f.push( parseInt(components[0]) );
		f.push( parseInt(components[1])-1 );
		f.push( parseInt(components[2]) );
		f.push( components.length<4?0:parseInt(components[3]))
		f.push( components.length<5?0:parseInt(components[4]))
		f.push( components.length<6?0:parseInt(components[5]))

		return new Date(
			f[0],
			f[1],
			f[2],
			f[3],
			f[4],
			f[5],
			0
		);
	}

	static getLocalMysqlStringFromDate(d:Date):string
	{
		let event_string = ''+d.getFullYear()
		+ '-' + this.zero(d.getMonth() + 1)
		+ '-' + this.zero(d.getDate())
		+ ' ' + this.zero(d.getHours())
		+ ':' + this.zero(d.getMinutes())
		+ ':' + this.zero(d.getSeconds());

		return event_string;
	}

	static getMysqlStringFromLocalDate(d: Date): string
	{
		let event_string = d.getFullYear()
			+ '-' + this.zero(d.getMonth() + 1)
			+ '-' + this.zero(d.getDate())
			+ ' ' + this.zero(d.getHours())
			+ ':' + this.zero(d.getMinutes())
			+ ':' + this.zero(d.getSeconds());

		return event_string;
	}

	static getUTCMysqlStringFromDate(d:Date):string
	{
		let event_string = d.getUTCFullYear()
			+ '-' + this.zero(d.getUTCMonth() + 1)
			+ '-' + this.zero(d.getUTCDate())
			+ ' ' + this.zero(d.getUTCHours())
			+ ':' + this.zero(d.getUTCMinutes())
			+ ':' + this.zero(d.getUTCSeconds());

		return event_string;

	}
	static getMysqlStringFromDate(d: Date): string {
		let event_string = d.getUTCFullYear()
			+ '-' + this.zero(d.getUTCMonth() + 1)
			+ '-' + this.zero(d.getUTCDate())
			+ ' ' + this.zero(d.getUTCHours())
			+ ':' + this.zero(d.getUTCMinutes())
			+ ':' + this.zero(d.getUTCSeconds());

		return event_string;
	}

	static getErrorString( error:any ):string
	{
		if (error == null || error === undefined)
			return 'Error desconocido';

		if (typeof error === "string")
			return error;

		if( 'error' in error )
		{
			if( typeof(error.error) == 'string' )
			{
				return error.error;
			}

			if( error.error && 'error' in error.error && error.error.error )
			{
				return error.error.error;
			}
		}

		if( error instanceof HttpErrorResponse )
		{
			return error.statusText;
		}

		return 'Error desconocido';
	}

	static transformJson(response:string):any
	{
		return JSON.parse( response, (key,value)=>
		{
			if (typeof value !== "string")
				return value;

			if(!( key == "created" || key == "updated" || key.includes("timestamp") || key.includes("system") ) )
				return value;

			if(!/^\d{4}-\d{2}-\d{2}(T|\s)\d{2}:\d{2}:\d{2}/.test( value ) )
				return value;

			let components = value.split(/T|-|:|\s/g);

			let utcTime = Date.UTC
			(
				parseInt( components[0] ),
				parseInt( components[1] )-1,
				parseInt( components[2] ),
				parseInt( components[3] ),
				parseInt( components[4] )
			);

			let localTime = new Date();
			localTime.setTime( utcTime );
			return localTime;
		});
	}

	static createDictionary(obj_list:any[],index:string|number):Record<string,any> | Record<number,any>
	{
		let dictionary:Record<string|number,any> = {};
		obj_list.forEach(i=>
		{
			if( index in i )
			{
				dictionary[ i[index] ] = i;
			}
		});

		return dictionary;
	}

	static truncate(value:number, decimals:number = 2):number
	{
		let factor = [1,10,100,1000,10000,100000,1000000,10000000,100000000,1000000000];
		return Math.round(value * factor[decimals])/factor[decimals];
	}

	static transformDatesToString(body:any):any
	{
		if (body === null || body === undefined)
		{
			return body;
		}

		if (typeof body !== 'object') {
			return body;
		}

		for (const key of Object.keys(body))
		{
			const value = body[key];

			if( value instanceof Date )
			{
				body[key] = Utils.getUTCMysqlStringFromDate( value );
			}
			else if (typeof value === 'object')
			{
				Utils.transformDatesToString(value);
			}
		}
		return body;
	}



	static getFullRelativeDateString(value:any, today:Date = new Date()):string
	{
		let date = Utils.getDateFromValue( value );

		if( date == null )
			return '';

		const monthNames = [
			"Enero", "Feb", "Mar", "Apr", "May", "Jun",
			"Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
		];

		const hour = date.getHours();
		const minutes = date.getMinutes();
		const amOrPm = hour >= 12 ? "pm" : "am";

		const formattedHour = (hour % 12 === 0 ? 12 : hour % 12).toString().padStart(2, "0");

		const formattedMinutes = minutes.toString().padStart(2, "0");

		const hours_str = `${formattedHour}:${formattedMinutes}${amOrPm}`;

		if (
			date.getDate() === today.getDate() &&
			date.getMonth() === today.getMonth() &&
			date.getFullYear() === today.getFullYear()
		)
		{
			return hours_str;
		}

		const formattedDay = date.getDate().toString().padStart(2, "0");
		const formattedMonth = monthNames[date.getMonth()];

		if (date.getFullYear() === today.getFullYear())
		{
			// Same year
			return `${formattedMonth} ${formattedDay}, ${hours_str}`;
		}

		const formattedYear = date.getFullYear().toString();
		return `${formattedMonth} ${formattedDay}, ${formattedYear} - ${formattedHour}`;
	}



	static dateCountDownDate(value:any, today:Date = new Date()):string
	{
		let date = value instanceof Date ? value : Utils.getDateFromValue( value ) as Date;

		if( date == null )
		{
			return '';
		}

		let t = date.getTime();

		if( isNaN( t ) )
		{
			console.log('date is invalid '+date);
			return '';
		}

		let sign = '';

		if( date > today )
		{
			sign = '-';
			let tmp = date;
			date = today;
			today = tmp;
		}

		let days_diff = Math.floor( ( today.getTime() - date.getTime() ) / 1000 / 60 / 60 / 24 );
		let hours_diff = Math.floor( ( today.getTime() - date.getTime() ) / 1000 / 60 / 60 );
		let minutes_diff = Math.floor( ( today.getTime() - date.getTime() ) / 1000 / 60 ) % 60;
		let seconds_diff = Math.floor( ( today.getTime() - date.getTime() ) / 1000 ) % 60;

		if( days_diff == 0 )
		{
			return `${sign}${Utils.zero(hours_diff)}:${Utils.zero(minutes_diff)}:${Utils.zero(seconds_diff)}`;
		}

		if( days_diff > 2 || days_diff < -2 )
		{
			return `${sign}${days_diff} dias`;
		}

		return `${sign}${days_diff} dia ${Utils.zero(hours_diff)}:${Utils.zero(minutes_diff)}:${Utils.zero(seconds_diff)}`;
	}


	static getRelativeDateString(value:any, today:Date = new Date()):string
	{
		let date = Utils.getDateFromValue( value );

		if( date == null )
			return '';

		const monthNames = [
			"Ene", "Feb", "Mar", "Apr", "May", "Jun",
			"Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
		];

		if (
			date.getDate() === today.getDate() &&
			date.getMonth() === today.getMonth() &&
			date.getFullYear() === today.getFullYear()
		)
		{
			// Same day
			const hour = date.getHours();
			const minutes = date.getMinutes();
			const amOrPm = hour >= 12 ? "pm" : "am";

			const formattedHour = (hour % 12 === 0 ? 12 : hour % 12).toString().padStart(2, "0");

			const formattedMinutes = minutes.toString().padStart(2, "0");
			return `${formattedHour}:${formattedMinutes}${amOrPm}`;
		}

		const formattedDay = date.getDate().toString().padStart(2, "0");
		const formattedMonth = monthNames[date.getMonth()];

		if (date.getFullYear() === today.getFullYear())
		{
			// Same year
			return `${formattedMonth} ${formattedDay}`;
		}

		const formattedYear = date.getFullYear().toString();
		return `${formattedMonth} ${formattedDay}, ${formattedYear}`;
	}


	static getDateFromValue(value:unknown):Date | null
	{
		let simple_date_regex = /^\d{4}(-\d\d){2}$/;

		if( value instanceof Date )
		{
			return value;
		}
		else if( isIso8601( value ) )
		{
			return Utils.getDateFromUTCMysqlString( value as string );
		}
		else if( typeof value === "string" && simple_date_regex.test( value.trim() ) )
		{
			return Utils.getDateFromLocalMysqlString( value.trim() );
		}

		return null;
	}

	public static formatMoney(amount: number, currency: string = 'USD'): string {
		if (isNaN(amount) || amount === null || amount === undefined) {
			amount = 0;
		}
		const formatter = new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: 'USD',
		});
		return formatter.format(amount);
	}

	static getDateString(value:any, include_time:boolean = true):string
	{
		let simple_date_regex = /^\d{4}(-\d\d){2}$/;

		let d:Date | null = null;

		if( value instanceof Date )
		{
			d = value;
		}
		else if( isIso8601(value) )
		{
			d = Utils.getDateFromUTCMysqlString( value );
		}
		else if( typeof value === "string" && simple_date_regex.test( value.trim() ) )
		{
			d =Utils.getDateFromLocalMysqlString( value.trim() );
			let months = 'Ene,Feb,Mar,Abr,May,Jun,Jul,Ago,Sep,Oct,Nov,Dic'.split(',');
			return this.zero(d.getDate())+'/'+months[ d.getMonth() ]+'/'+d.getFullYear();
		}

		if( d )
		{
			let months = 'Ene,Feb,Mar,Abr,May,Jun,Jul,Ago,Sep,Oct,Nov,Dic'.split(',');

			if( !include_time )
			{
				return this.zero(d.getDate())+'/'+months[ d.getMonth() ]+'/'+d.getFullYear();
			}

			let hours = d.getHours();

			if( hours > 12 )
			{
				hours -= 12;
			}
			let ampm = d.getHours()>12 ?'PM':'AM';

			if( hours == 0 )
			{
				hours = 12;
			}

			return this.zero(d.getDate())+'/'+months[ d.getMonth() ]+'/'+d.getFullYear()+' '+hours+':'+Utils.zero(d.getMinutes())+ampm;
		}
		return '';
	}
	public static distanceTo(point_a:Coordinates,point_b:Coordinates, radius=6371e3):number
	{
		// a = sin²(Δφ/2) + cos(φ1)⋅cos(φ2)⋅sin²(Δλ/2)
		// δ = 2·atan2(√(a), √(1−a))
		// see mathforum.org/library/drmath/view/51879.html for derivation

		const R = radius;

		const φ1 = this.toRadians(point_a.lat);
		const λ1 = this.toRadians(point_a.lng);
		const φ2 = this.toRadians(point_b.lat);
		const λ2 = this.toRadians(point_b.lng);
		const Δφ = φ2 - φ1;
		const Δλ = λ2 - λ1;

		const a = Math.sin(Δφ/2)*Math.sin(Δφ/2) + Math.cos(φ1)*Math.cos(φ2) * Math.sin(Δλ/2)*Math.sin(Δλ/2);
		const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
		const d = R * c;

		return d;
	}

	public static toRadians(lat_or_lng:number):number
	{
		return lat_or_lng* Math.PI / 180;
	}

	public static convertToDate(body:any):any
	{
		if (body === null || body === undefined)
		{
			return body;
		}

		if (typeof body !== 'object' ) {
			return body;
		}

		for (const key of Object.keys(body))
		{
			const value = body[key];

			if( isIso8601( value ) && ( key === 'created' || key==='updated' || key.includes('system') || key.includes('timestamp') )	)
			{
				body[key] = Utils.getDateFromUTCMysqlString( value );	//fromUTCStringToLocalDate( value as string )
			}
			else if (typeof value === 'object')
			{
				Utils.convertToDate(value);
			}
		}

		return body;
	}

	public static areSameDay(date1:Date,date2:Date):boolean
	{
		return date1.getFullYear() == date2.getFullYear()
			&& date1.getMonth() == date2.getMonth()
			&& date1.getDate() == date2.getDate();
	}

	/**
	* Removes duplicate elements from an array.
	*
	* @param array The input array.
	* @returns A new array containing only unique elements.
	*/

	public static cleanDuplicates<T>(array: T[]): T[]
	{
		return Array.from(new Set(array));
	}

	public static getUnique(category_ids: number[])
	{
		return Utils.cleanDuplicates(category_ids);
	}
}

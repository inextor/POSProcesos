export interface Cloudkron_Attendance {
	id: number;
	ck_id: number;
	ck_user_id: number | null;
	employee_code: string;
	user_id: number | null;
	production_area_id: number | null;
	ck_date: string;
	production_date: string;
	timezone: string | null;
	check_in_local: string | null;
	check_out_local: string | null;
	work_hours: number | null;
	complete: number;
	status: 'OK' | 'REVIEW' | 'IGNORED';
	reason: string | null;
	work_log_id: number | null;
	created: Date;
	updated: Date;
}

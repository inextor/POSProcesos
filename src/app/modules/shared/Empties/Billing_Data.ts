import { Billing_Data } from '../RestModels';

export function billing_data(): Billing_Data
{
	return {
		address: '',
		city: '',
		created: new Date(),
		created_by_user_id: null,
		id: 0,
		password: '',
		porcentaje_ISR: 0,
		precision: 2,
		razon_social: '',
		regimen_capital: '',
		regimen_fiscal: '',
		remaining_credits: null,
		rfc: '',
		state: '',
		updated: new Date(),
		updated_by_user_id: null,
		usuario: '',
		zipcode: ''
	};
}

import { Pharos_Credentials } from '../RestModels';

export function pharos_credentials(): Pharos_Credentials {
	return {
		created: new Date(),
		created_by_user_id: 0,
		endpoint: null,
		id: 0,
		merchant_code: '',
		name: '',
		password: '',
		terminal_code: '',
		updated: new Date(),
		updated_by_user_id: 0,
		user: ''
	};
}

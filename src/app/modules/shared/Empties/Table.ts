import { Table } from '../RestModels';

export function table(): Table {
	return {
		attended_by_user_id: null,
		capacity: 2,
		clean_status: 'CLEAN',
		created: new Date(),
		created_by_user_id: null,
		id: 0,
		is_dirty: 'NO',
		name: '',
		order_id: null,
		ordered_status: 'PENDING',
		status: 'ACTIVE',
		store_id: 0,
		updated: new Date(),
		updated_by_user_id: null,
	};
}

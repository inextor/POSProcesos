import { User_Storage } from '../RestModels';

export function user_storage(): User_Storage {
	return {
		id: null,
		user_id: 0,
		storage_id: 0,
		sort_weight: 1,
		created: new Date(),
		updated: new Date(),
		created_by_user_id: null,
		updated_by_user_id: null,
	};
}

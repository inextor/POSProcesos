import { Storage } from '../RestModels';

export function storage(): Storage {
	return {
		id: 0,
		created_by_user_id: 0,
		created: new Date(),
		code: '',
		image_id: null,
		level: 1,
		name: '',
		parent_storage_id: null,
		root_storage_id: null,
		store_id: 0,
		storage_type_id: 0,
		updated_by_user_id: 0,
		updated: new Date(),
	};
}

import { Price_List } from "../RestModels";

export function price_list(): Price_List {
	return {
		created: new Date(),
		created_by_user_id: null,
		id: 0,
		name: '',
		updated: new Date(),
		updated_by_user_id: null
	};
}

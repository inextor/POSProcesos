export interface User_Storage {
	id?: number | null;
	user_id: number;
	storage_id: number;
	sort_weight: number;
	created?: Date;
	updated?: Date;
	created_by_user_id?: number | null;
	updated_by_user_id?: number | null;
}

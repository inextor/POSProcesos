export interface Storage {
  id: number;
  created_by_user_id: number;
  created: Date;
  code?: string | null;
  image_id?: number | null;
  level: number;
  name: string | null;
  parent_storage_id: number | null;
  root_storage_id?: number | null;
  storage_type_name?: string | null;
  store_id: number;
  storage_type_id: number;
  updated_by_user_id: number;
  updated: Date;
}

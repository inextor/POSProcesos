import { Commanda_Type } from '../RestModels';

export function commanda_type(): Commanda_Type {
	return {
		created: new Date(),
		id: 0,
		name: '',
		updated: new Date(),
	};
}

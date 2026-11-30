import { Commanda } from '../RestModels';

export function commanda(): Commanda {
	return {
		commanda_type_id: 0,
		has_sound: 0,
		id: 0,
		name: '',
		order_display_preferences: 'COMMANDA_TYPE_ORDERS',
		print_preferences: 'ONLY_DISPLAY',
		printer_ip: null,
		printer_port: null,
		store_id: 0,
	};
}

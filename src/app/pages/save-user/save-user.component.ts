import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { filter, forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { Rest, RestSimple } from '../../modules/shared/services/Rest';
import { USER_PERMISSION_KEY } from '../../modules/shared/services/rest.service';
import { Printer, Role, Storage, Store, User, User_Permission, User_Storage } from '../../modules/shared/RestModels';
import { UserStorageInfo } from '../../modules/shared/Models';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ImageUploaderComponent } from '../../components/image-uploader/image-uploader.component';

interface CUserStorageInfo extends UserStorageInfo
{
	storage_name_display: string;
}

@Component({
	selector: 'app-save-user',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ImageUploaderComponent],
	templateUrl: './save-user.component.html',
	styleUrl: './save-user.component.css'
})
export class SaveUserComponent extends BaseComponent implements OnInit
{
	user: User = { ...GetEmpty.user(), name: '', store_id: null, type: 'USER', credit_days: 0, credit_limit: 0, price_type_id: null };

	user_permission: User_Permission = GetEmpty.user_permission();
	store_array: Store[] = [];
	printer_array: Printer[] = [];
	password_type: 'text' | 'password' = 'password';

	rest_user: RestSimple<User> = this.rest.initRestSimple('user');
	rest_store: RestSimple<Store> = this.rest.initRestSimple('store');
	rest_user_permission: RestSimple<User_Permission> = this.rest.initRestSimple('user_permission');
	rest_role: RestSimple<Role> = this.rest.initRestSimple('role');
	rest_user_storage: RestSimple<User_Storage> = this.rest.initRestSimple('user_storage');
	rest_user_storage_info: Rest<User_Storage, UserStorageInfo> = this.rest.initRest<User_Storage, UserStorageInfo>('user_storage_info');
	rest_storage: RestSimple<Storage> = this.rest.initRestSimple('storage');
	rest_printer: RestSimple<Printer> = this.rest.initRestSimple('printer');

	role_array: Role[] = [];

	user_storage_array: CUserStorageInfo[] = [];
	all_storage_array: Storage[] = [];
	new_user_storage: User_Storage = GetEmpty.user_storage();

	administracion_permissions: string[] = [
		'add_user', 'add_asistance', 'add_bank_accounts', 'add_roles', 'view_asistance', 'add_payroll', 'view_payroll',
		'add_form', 'view_responses', 'preferences', 'reports', 'add_commandas', 'currency_rates',
		'edit_billing_data', 'facturar_orden', 'factura_global', 'cancelar_factura', 'cfdi_per_payment_enabled',
		'generate_cfdi_comercio_exterior_enabled', 'cancel_payments', 'add_accounts', 'view_facturas'
	];

	shipping_permissions: string[] = [
		'send_shipping', 'global_send_shipping', 'receive_shipping', 'global_receive_shipping',
		'global_send_shipping'
	];

	requisition_permissions: string[] = [
		'add_requisition', 'global_requisition', 'approve_requisition', 'create_requisition_from_order', 'production', 'purchases',
		'global_purchases', 'add_purchases', 'edit_purchase_order_with_stock', 'quotes', 'add_providers'
	];

	consignment_permissions: string[] = [
		'add_consignment_received', 'view_consignment_received',
		'add_consignment_delivered', 'view_consignment_delivered'
	];

	order_permissions: string[] = [
		'list_orders', 'advanced_order_search', 'fullfill_orders', 'cancel_closed_orders', 'show_tables',
		'order_delivery', 'global_order_delivery', 'view_commandas'
	];

	punto_venta_permissions: string[] = [
		'add_credit_limit', 'pos', 'cancel_ordered_item', 'open_cashier_box_anytime',
		'print_pre_receipt', 'global_pos', 'pv_returns', 'add_payments', 'discounts',
		'add_credit_sales', 'return_money', 'delete_draft_items'
	];

	gastos_permissions: string[] = ['pay_bills', 'add_bills', 'approve_bill_payments'];
	comisiones_permissions: string[] = ['view_commissions', 'pay_commissions', 'approve_commissions', 'assign_agent'];

	precios_permissions: string[] = [
		'store_prices', 'global_prices', 'price_types', 'add_offers', 'add_item_points',
		'change_client_prices'
	];

	inventarios_permission: string[] = [
		'add_items', 'view_stock', 'add_stock', 'global_add_stock', 'stocktake', 'view_global_stocktake',
		'add_consumptions', 'add_merma'
	];

	ngOnInit()
	{
		this.subs.sink = this.route.paramMap.pipe(
			mergeMap((params) =>
			{
				this.is_loading = true;
				let default_user: User = { ...GetEmpty.user(), name: '', store_id: null, type: 'USER', credit_days: 0, credit_limit: 0, price_type_id: null };
				let user_obx = params.has('id') ? this.rest_user.get(params.get('id')) : of(default_user);

				return user_obx.pipe(
					mergeMap((user) => forkJoin({
						user: of(user),
						stores: this.rest_store.search({ limit: 99999, sort_order: ['name_ASC'] }),
						user_permission: params.has('id') ? this.rest_user_permission.get(params.get('id')) : of(GetEmpty.user_permission()),
						roles: this.rest_role.search({ limit: 99999, sort_order: ['name_ASC'] }),
						user_storages: params.has('id') ? this.rest_user_storage_info.search({ eq: { user_id: parseInt(params.get('id')!) }, limit: 99999 }) : of({ total: 0, data: [] as UserStorageInfo[] }),
						all_storages: this.rest_storage.search({ limit: 99999, sort_order: ['name_ASC'] }),
						printers: user.store_id ? this.rest_printer.search({ limit: 9999, eq: { store_id: user.store_id }, sort_order: ['name_ASC'] }) : of({ total: 0, data: [] as Printer[] })
					}))
				);
			})
		).subscribe({
			next: (response) =>
			{
				this.user = response.user;
				this.store_array = response.stores.data;
				this.user_permission = response.user_permission;
				this.role_array = response.roles.data;
				this.user_storage_array = response.user_storages.data.map((assignment) => this.getCUserStorageInfo(assignment));
				this.all_storage_array = response.all_storages.data;
				this.printer_array = response.printers.data;
				this.setTitle(this.user.id ? 'Actualizar Usuario' : 'Agregar Usuario');
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});
	}

	getCUserStorageInfo(assignment: UserStorageInfo): CUserStorageInfo
	{
		return {
			...assignment,
			storage_name_display: assignment.storage?.name || 'N/A'
		};
	}

	save($event: Event)
	{
		this.is_loading = true;
		this.user.username = this.user.email;

		if (this.user.id)
		{
			this.subs.sink = forkJoin({
				user: this.rest_user.update(this.user),
				permissions: this.rest.user_permission.add_user ? this.rest_user_permission.update(this.user_permission) : of(this.rest.user_permission)
			}).subscribe({
				next: (response) =>
				{
					this.refreshCurrentUser(response.user);
					this.location.back();
					this.showSuccess('El usuario se actualizó exitosamente');
				},
				error: (error) => this.showError(error)
			});
		}
		else
		{
			this.subs.sink = this.rest_user.create(this.user).pipe(
				mergeMap((created_user) =>
				{
					this.user = created_user;
					this.user_permission.user_id = created_user.id;
					return this.rest_user_permission.update(this.user_permission);
				})
			).subscribe({
				next: (response) =>
				{
					this.refreshCurrentUser(this.user);
					this.showSuccess('El usuario se guardó exitosamente');
					this.location.back();
				},
				error: (error) => this.showError(error)
			});
		}
	}

	refreshCurrentUser(user: User)
	{
		if (this.rest.user?.id == user.id)
		{
			this.rest.user.printer_id = user.printer_id ?? null;
			localStorage.setItem('user', JSON.stringify(this.rest.user));
			this.subs.sink = this.rest_user_permission.search({ eq: { user_id: user.id }, limit: 1 }).subscribe({
				next: (permission_response) =>
				{
					let permission = permission_response.data[0];
					if (permission)
					{
						this.rest.user_permission = permission;
						localStorage.setItem(USER_PERMISSION_KEY, JSON.stringify(permission));
					}
				},
				error: (error) => this.showError(error)
			});
		}
	}

	toggleValue(key: string)
	{
		(this.user_permission as any)[key] = (this.user_permission as any)[key] ? 0 : 1;
	}

	toggleAll(permission_array: string[])
	{
		let result = permission_array.reduce((acc, curr) => acc && (this.user_permission as any)[curr], true);
		for (let i of permission_array)
		{
			(this.user_permission as any)[i] = result ? 0 : 1;
		}
	}

	togglePasswordType(evt: Event)
	{
		let check = evt.target as HTMLInputElement;
		this.password_type = check.checked ? 'text' : 'password';
	}

	addStorage()
	{
		if (!this.new_user_storage.storage_id)
		{
			this.showError('Seleccione un almacén');
			return;
		}

		this.is_loading = true;
		this.new_user_storage.user_id = this.user.id;
		this.subs.sink = this.rest_user_storage.create(this.new_user_storage).subscribe({
			next: () =>
			{
				this.showSuccess('Almacén asignado exitosamente');
				this.new_user_storage.storage_id = 0;
				this.fetchUserStorages();
			},
			error: (error) => this.showError(error)
		});
	}

	deleteStorage(assignment: User_Storage)
	{
		this.subs.sink = this.confirmation.showConfirmAlert(
			assignment,
			'Eliminar Asignación',
			'¿Está seguro que desea eliminar esta asignación de almacén?',
			'Eliminar',
			'Cancelar'
		).pipe(
			filter((response) => response.accepted),
			mergeMap(() =>
			{
				this.is_loading = true;
				return this.rest_user_storage.delete(assignment);
			})
		).subscribe({
			next: () =>
			{
				this.showSuccess('Asignación eliminada');
				this.fetchUserStorages();
			},
			error: (error) => this.showError(error)
		});
	}

	fetchUserStorages()
	{
		this.subs.sink = this.rest_user_storage_info.search({ eq: { user_id: this.user.id }, limit: 99999 }).subscribe({
			next: (response) =>
			{
				this.user_storage_array = response.data.map((assignment) => this.getCUserStorageInfo(assignment));
			},
			error: (error) => this.showError(error)
		});
	}

	onStoreChange(): void
	{
		this.user.printer_id = null;
		this.loadPrinters();
	}

	loadPrinters(): void
	{
		const store_id = this.user?.store_id;

		if (!store_id)
		{
			this.printer_array = [];
			return;
		}

		this.subs.sink = this.rest_printer.search({ limit: 9999, eq: { store_id }, sort_order: ['name_ASC'] }).subscribe({
			next: (response) =>
			{
				this.printer_array = response.data;
			},
			error: (error) => this.showError(error)
		});
	}
}

import { Component, Injector, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { BaseComponent } from '../../../modules/shared/base/base.component';
import { RestSimple } from '../../../modules/shared/services/Rest';
import { LocalPrinterPreferences, PrinterService } from '../../../modules/shared/services/printer.service';
import { Printer, User } from '../../../modules/shared/RestModels';
import { LoadingComponent } from '../../../components/loading/loading.component';

interface CPrinterOption {
	id: number;
	label: string;
}

/**
 * Sets the POS (receipts / cash-close) printer for THIS device.
 * Ported from the legacy select-printer-config page: the selection is
 * saved in localStorage ('usb_printer_preferences') and synced to the
 * user record (user.printer_id) so other devices can seed from it.
 * Needed in development because the legacy app (port 4000) and this app
 * (port 4001) are different origins and do not share localStorage.
 */
@Component({
	selector: 'app-set-pos-printer',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './set-pos-printer.component.html',
	styleUrl: './set-pos-printer.component.css'
})
export class SetPosPrinterComponent extends BaseComponent implements OnInit
{
	rest_printer: RestSimple<Printer> = this.rest.initRestSimple<Printer>('printer');
	rest_user: RestSimple<User> = this.rest.initRestSimple<User>('user');

	printer_array: Printer[] = [];
	printer_option_array: CPrinterOption[] = [];
	selected_printer_id: number | null = null;
	preferences: LocalPrinterPreferences = {
		print_method: 'BROWSER',
		pos_printer_id: null,
		kitchen_printer_ids: []
	};
	current_printer_name_display: string = 'Ninguna';
	current_method_display: string = 'Navegador';
	usb_enabled_display: string = 'No';
	origin_display: string = window.location.origin;
	is_testing: boolean = false;
	test_message_display: string = '';

	printer_service: PrinterService;

	constructor(injector: Injector) {
		super(injector);
		this.printer_service = injector.get(PrinterService);
	}

	ngOnInit(): void
	{
		this.is_loading = true;

		this.subs.sink = forkJoin({
			printers: this.rest_printer.search({
				limit: 9999,
				eq: { store_id: this.rest.user?.store_id },
				sort_order: ['name_ASC']
			})
		}).subscribe({
			next: (responses) =>
			{
				this.printer_array = responses.printers.data;
				this.printer_service.available_printers = responses.printers.data;
				this.printer_option_array = responses.printers.data.map((printer) => this.getCPrinterOption(printer));

				// Same obtaining flow as legacy login: auto-select into
				// localStorage when this device (this origin) has no POS
				// printer configured yet. Never clears a manual choice.
				this.printer_service.autoSelectPrinter(this.rest.user);

				this.refreshCurrentDisplay();
				this.is_loading = false;
			},
			error: (error) => this.showError(error)
		});
	}

	getCPrinterOption(printer: Printer): CPrinterOption
	{
		return {
			id: printer.id,
			label: printer.name
		};
	}

	refreshCurrentDisplay(): void
	{
		this.preferences = this.printer_service.loadLocalPreferences();
		this.selected_printer_id = this.preferences.pos_printer_id;
		this.current_method_display = this.preferences.print_method === 'USB' ? 'USB Directo' : 'Navegador';
		this.usb_enabled_display = this.printer_service.isUsbPrintingEnabled() ? 'Si' : 'No';

		if (!this.preferences.pos_printer_id) {
			this.current_printer_name_display = 'Ninguna';
			return;
		}

		let printer = this.printer_array.find((p) => p.id === this.preferences.pos_printer_id);
		this.current_printer_name_display = printer ? printer.name : 'No encontrada en esta sucursal';
	}

	savePosPrinter(): void
	{
		if (!this.selected_printer_id) {
			this.showWarning('Seleccione una impresora');
			return;
		}

		let prefs = this.printer_service.loadLocalPreferences();
		prefs.print_method = 'USB';
		prefs.pos_printer_id = this.selected_printer_id;
		this.printer_service.saveLocalPreferences(prefs);
		this.printer_service.available_printers = this.printer_array;

		this.syncPosPrinterToUser();

		if (this.rest.user?.store_id) {
			this.rest.loadAvailablePrinters(this.rest.user.store_id);
		}

		this.refreshCurrentDisplay();
		this.showSuccess('Impresora POS guardada en este dispositivo');
	}

	async testPosPrinter(evt: Event): Promise<void>
	{
		let printer_id = this.selected_printer_id ?? this.printer_service.loadLocalPreferences().pos_printer_id;
		let printer = this.printer_array.find((p) => p.id === printer_id);

		if (!printer) {
			this.showWarning('Seleccione una impresora para probar');
			return;
		}

		this.is_testing = true;
		this.test_message_display = 'Probando ' + printer.name + '...';

		let result = await this.printer_service.testConnection(printer, evt);

		this.is_testing = false;
		this.test_message_display = printer.name + ': ' + result.message;

		if (result.success) {
			this.showSuccess(printer.name + ': ' + result.message);
		} else {
			this.showError(printer.name + ': ' + result.message);
		}
	}

	clearPosPrinter(): void
	{
		let prefs = this.printer_service.loadLocalPreferences();
		prefs.print_method = 'BROWSER';
		prefs.pos_printer_id = null;
		this.printer_service.saveLocalPreferences(prefs);

		this.syncPosPrinterToUser();

		this.refreshCurrentDisplay();
		this.showSuccess('Este dispositivo volvio a la impresion del navegador');
	}

	/**
	 * Persist the POS printer selection server-side on the current user
	 * so other devices can seed from it when they have no local config.
	 */
	syncPosPrinterToUser(): void
	{
		const user = this.rest.user;
		const printer_id = this.printer_service.loadLocalPreferences().pos_printer_id ?? null;

		if (!user?.id || user.printer_id === printer_id) {
			return;
		}

		this.subs.sink = this.rest_user.update({ id: user.id, printer_id }).subscribe({
			next: () =>
			{
				if (this.rest.user) {
					this.rest.user.printer_id = printer_id;
					localStorage.setItem('user', JSON.stringify(this.rest.user));
				}
			},
			error: (error) =>
			{
				this.showError('No se pudo guardar la impresora en el servidor: ' + (error?.message || 'verifique la columna printer_id'));
			}
		});
	}
}

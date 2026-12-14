import { Injectable } from '@angular/core';
import { DatabaseStore } from '../Finger/DatabaseStore';
import { OFFLINE_DB_SCHEMA } from '../OfflineDBSchema';
import { Printer } from '../RestModels/Printer';
import { Ticket } from '../RestModels/Ticket';
import { User } from '../RestModels/User';
import { CashCloseTicketBuilder, CashCloseTicketData } from '../../../classes/CashCloseTicketBuilder';

export interface PrinterUsbConfig {
	vendorId: number;
	productId: number;
	serial_number?: string;
}

export interface PrinterEncoderConfig {
	language: string;
	columns: number;
	printerModel: string;
	codepageMapping: string;
}

export interface PrintResult {
	success: boolean;
	message: string;
	error?: any;
}

export interface ComandaPrintPrefs {
	auto_print_commanda_ids: number[];
	comanda_printer_by_id: Record<number, number | null>;
}

export const COMANDA_PRINT_PREFS_KEY = 'comanda_print_prefs';

export const PRINTER_PREFERENCES_KEY = 'usb_printer_preferences';

/**
 * Local printer preferences stored in localStorage.
 * Device-level configuration for which printers to use.
 * Ported from the legacy PrinterService; the POS printer selection
 * drives the cash-close USB receipt (printCashClose).
 */
export interface LocalPrinterPreferences {
	print_method: 'USB' | 'BROWSER';
	pos_printer_id: number | null;
	kitchen_printer_ids: number[];
	comanda_printer_by_id?: Record<number, number | null>;
}

/**
 * Line widths accepted by receipt-printer-encoder.esm.js.
 * The encoder constructor throws "The width of the paper must me either
 * 32, 35, 42, 44 or 48 columns" for any other value, regardless of model.
 */
export const ENCODER_COLUMN_WIDTHS = [32, 35, 42, 44, 48];

/**
 * Snap a configured column count to the nearest width the encoder accepts.
 * Missing/invalid values fall back to 48 (font A default).
 */
export function snapEncoderColumns(columns: number): number {
	if (!columns || isNaN(columns)) {
		return 48;
	}
	let best = ENCODER_COLUMN_WIDTHS[0];
	for (const width of ENCODER_COLUMN_WIDTHS) {
		if (Math.abs(width - columns) < Math.abs(best - columns)) {
			best = width;
		}
	}
	return best;
}

/**
 * Font-B width used for ticket layout math (tables, dotted rows).
 * The printer's font_b_columns is required (like font_a_columns) and is
 * clamped to the same 20-80 range the printer config screen enforces.
 * A missing or invalid value is a configuration error and throws instead
 * of silently deriving a width from Font A.
 */
export function resolveFontBColumns(printer: Printer, columns: number): number {
	const configured = Number(printer?.font_b_columns);
	if (configured && !isNaN(configured)) {
		return Math.min(80, Math.max(20, Math.round(configured)));
	}
	throw new Error(`La impresora ${printer?.name || '(sin nombre)'} no tiene configurado "Columnas Fuente B" (es requerido). Edite la impresora y guarde el valor.`);
}

/**
 * Models offered by the config screen that have no profile in the
 * vendored encoder bundle (it throws "Unknown printer model" for
 * them). Each maps to the closest supported profile of the same
 * family so existing records keep printing instead of dying.
 */
export const MODEL_PROFILE_FALLBACKS: Record<string, string> = {
	'bixolon-srp350plusiii': 'bixolon-srp350iii',
	'epson-tm-t88': 'epson-tm-t88vii',
	'epson-tm-t20': 'epson-tm-t20iv',
	'star-tsp100': 'star-tsp100iv',
	'pos-8350': 'pos-8360'
};

/**
 * Resolve the encoder profile for a configured model, applying the
 * fallback table above with a warning when it kicks in.
 */
export function resolveEncoderModel(model: string | null | undefined): string {
	const configured = model || 'bixolon-srp350iii';
	const fallback = MODEL_PROFILE_FALLBACKS[configured];
	if (fallback) {
		console.warn(`printer model ${configured} has no encoder profile, using ${fallback}.`);
		return fallback;
	}
	return configured;
}

type PrintUsbFunction = (xmlString: string, evt: Event | null, config: PrinterUsbConfig, interfaceNumber: number, encoderConfig?: PrinterEncoderConfig) => Promise<string>;

/**
 * True when the USB error proves nothing reached the printer
 * (device not found or permission denied happen before any write),
 * so a browser fallback cannot double-print. Any other error
 * (busy interface, network cut mid-write, unknown) is ambiguous:
 * the ticket may already be on paper, so the caller must NOT
 * fall back and must leave the items unprinted for retry.
 */
export function isPreWriteUsbError(error: any): boolean {
	const name = error?.name;
	return name === 'NotFoundError' || name === 'SecurityError';
}

@Injectable({
	providedIn: 'root'
})
export class PrinterService {
	private print_chain: Promise<void> = Promise.resolve();

	available_printers: Printer[] = [];

	private current_ticket: Ticket | null = null;

	setTicket(ticket: Ticket | null): void {
		this.current_ticket = ticket;
	}

	getTicket(): Ticket | null {
		return this.current_ticket;
	}

	constructor() {
	}

	private isPrinterLibraryLoaded(): boolean {
		return typeof (window as any)._printUsb === 'function';
	}

	private getPrintUsbFunction(): PrintUsbFunction {
		if (!this.isPrinterLibraryLoaded()) {
			throw new Error('Libreria de impresion no cargada. Recargue la pagina.');
		}
		return (window as any)._printUsb;
	}

	/**
	 * Parse hex string to number (e.g. "0x1504" -> 5380)
	 */
	private parseHexId(hexString: string | null | undefined): number {
		if (!hexString) {
			throw new Error('Vendor ID o Product ID no configurado. Edite la impresora para agregar estos valores.');
		}
		if (hexString.startsWith('0x') || hexString.startsWith('0X')) {
			return parseInt(hexString, 16);
		}
		return parseInt(hexString, 10);
	}

	/**
	 * Build USB config from Printer model
	 */
	private buildUsbConfig(printer: Printer): PrinterUsbConfig {
		return {
			vendorId: this.parseHexId(printer.vendor_id),
			productId: this.parseHexId(printer.product_id),
			serial_number: printer.serial_number || undefined
		};
	}

	/**
	 * Build encoder config from Printer model
	 */
	buildEncoderConfig(printer: Printer): PrinterEncoderConfig {
		const columns = snapEncoderColumns(Number(printer.font_a_columns));
		if (columns !== Number(printer.font_a_columns)) {
			console.warn(`font_a_columns=${printer.font_a_columns} is not supported by the encoder, using ${columns}. Valid widths: ${ENCODER_COLUMN_WIDTHS.join(', ')}`);
		}
		return {
			language: 'esc-pos',
			columns: columns,
			printerModel: resolveEncoderModel(printer.model),
			codepageMapping: printer.codepage_mapping || 'bixolon'
		};
	}

	private getDefaultPrefs(): ComandaPrintPrefs {
		return {
			auto_print_commanda_ids: [],
			comanda_printer_by_id: {}
		};
	}

	/**
	 * Load this device's comanda print preferences from localStorage.
	 * Selections are per device: two kitchen stations can check different
	 * comandas and pick different printers.
	 */
	loadComandaPrintPrefs(): ComandaPrintPrefs {
		try {
			const stored = localStorage.getItem(COMANDA_PRINT_PREFS_KEY);
			if (stored) {
				const parsed = JSON.parse(stored);
				return {
					auto_print_commanda_ids: parsed.auto_print_commanda_ids || [],
					comanda_printer_by_id: parsed.comanda_printer_by_id || {}
				};
			}
		} catch (e) {
			console.warn('Error loading comanda print prefs:', e);
		}
		return this.getDefaultPrefs();
	}

	saveComandaPrintPrefs(prefs: ComandaPrintPrefs): void {
		try {
			localStorage.setItem(COMANDA_PRINT_PREFS_KEY, JSON.stringify(prefs));
		} catch (e) {
			console.warn('Error saving comanda print prefs:', e);
		}
	}

	isComandaAutoPrint(commanda_id: number): boolean {
		return this.loadComandaPrintPrefs().auto_print_commanda_ids.includes(commanda_id);
	}

	setComandaAutoPrint(commanda_id: number, enabled: boolean): ComandaPrintPrefs {
		const prefs = this.loadComandaPrintPrefs();
		if (enabled && !prefs.auto_print_commanda_ids.includes(commanda_id)) {
			prefs.auto_print_commanda_ids.push(commanda_id);
		}
		if (!enabled) {
			prefs.auto_print_commanda_ids = prefs.auto_print_commanda_ids.filter((id) => id !== commanda_id);
		}
		this.saveComandaPrintPrefs(prefs);
		return prefs;
	}

	/**
	 * USB printer selected for one comanda (single choice). Null means
	 * traditional browser printing for that comanda. Selections are
	 * independent per comanda id.
	 */
	getComandaPrinter(commanda_id: number | null | undefined, available_printers: Printer[]): Printer | null {
		if (commanda_id === null || commanda_id === undefined) {
			return null;
		}
		const prefs = this.loadComandaPrintPrefs();
		const printer_id = (prefs.comanda_printer_by_id || {})[commanda_id];
		if (printer_id === null || printer_id === undefined) {
			return null;
		}
		return available_printers.find((printer) => printer.id === printer_id) || null;
	}

	/**
	 * Save the USB printer for one comanda (null = browser printing).
	 */
	setComandaPrinter(commanda_id: number, printer_id: number | null): ComandaPrintPrefs {
		const prefs = this.loadComandaPrintPrefs();
		const map = { ...(prefs.comanda_printer_by_id || {}) };
		if (printer_id === null || printer_id === undefined) {
			delete map[commanda_id];
		} else {
			map[commanda_id] = printer_id;
		}
		prefs.comanda_printer_by_id = map;
		this.saveComandaPrintPrefs(prefs);
		return prefs;
	}

	private getDefaultPreferences(): LocalPrinterPreferences {
		return {
			print_method: 'BROWSER',
			pos_printer_id: null,
			kitchen_printer_ids: [],
			comanda_printer_by_id: {}
		};
	}

	loadLocalPreferences(): LocalPrinterPreferences {
		try {
			const stored = localStorage.getItem(PRINTER_PREFERENCES_KEY);
			if (stored) {
				const parsed = JSON.parse(stored);
				return {
					print_method: parsed.print_method || 'BROWSER',
					pos_printer_id: parsed.pos_printer_id ?? null,
					kitchen_printer_ids: parsed.kitchen_printer_ids || [],
					comanda_printer_by_id: parsed.comanda_printer_by_id || {}
				};
			}
		} catch (e) {
			console.warn('Error loading printer preferences:', e);
		}
		return this.getDefaultPreferences();
	}

	saveLocalPreferences(prefs: LocalPrinterPreferences): void {
		try {
			localStorage.setItem(PRINTER_PREFERENCES_KEY, JSON.stringify(prefs));
		} catch (e) {
			console.warn('Error saving printer preferences:', e);
		}
	}

	/**
	 * Resolve effective preferences: localStorage first, then the user's
	 * server-side printer_id (user.printer_id) as fallback.
	 * Ported verbatim from the legacy PrinterService.
	 */
	resolvePreferences(user: User | null): LocalPrinterPreferences {
		const printer_id = user?.printer_id ?? null;

		if (!printer_id) {
			const prefs = this.loadLocalPreferences();
			if (prefs.pos_printer_id === null) {
				return prefs;
			}
			const cleared: LocalPrinterPreferences = {
				print_method: prefs.print_method,
				pos_printer_id: null,
				kitchen_printer_ids: prefs.kitchen_printer_ids || [],
				comanda_printer_by_id: prefs.comanda_printer_by_id || {}
			};
			this.saveLocalPreferences(cleared);
			return cleared;
		}

		const prefs = this.loadLocalPreferences();

		if (prefs.pos_printer_id) {
			return prefs;
		}

		const resolved: LocalPrinterPreferences = {
			print_method: 'USB',
			pos_printer_id: printer_id,
			kitchen_printer_ids: prefs.kitchen_printer_ids || [],
			comanda_printer_by_id: prefs.comanda_printer_by_id || {}
		};
		this.saveLocalPreferences(resolved);
		return resolved;
	}

	initializePrinterPreferences(storePrinters: Printer[]): void {
		this.available_printers = storePrinters;
		const local = this.loadLocalPreferences();

		if (!local.pos_printer_id && storePrinters.length === 1) {
			local.pos_printer_id = storePrinters[0].id;
			local.print_method = 'USB';
			this.saveLocalPreferences(local);
			return;
		}

		let changed = false;

		if (local.pos_printer_id && !storePrinters.find(p => p.id === local.pos_printer_id)) {
			local.pos_printer_id = null;
			changed = true;
		}

		const validKitchenIds = local.kitchen_printer_ids.filter(
			id => storePrinters.find(p => p.id === id)
		);
		if (validKitchenIds.length !== local.kitchen_printer_ids.length) {
			local.kitchen_printer_ids = validKitchenIds;
			changed = true;
		}

		if (changed) {
			this.saveLocalPreferences(local);
		}
	}

	/**
	 * Auto-select a POS printer when this device has none configured yet.
	 * Prefers the user's server-side printer when it belongs to this store,
	 * otherwise keeps the legacy first-printer guess. Never overwrites a
	 * POS printer already configured on this device (localStorage wins).
	 * Ported from legacy RestService.autoSelectPrinterAndLoadTicket
	 * (the ticket-loading half lives in RestService.loadAvailablePrinters).
	 */
	autoSelectPrinter(user: User | null): Printer | null {
		if (this.available_printers.length === 0) {
			return null;
		}

		let prefs = this.loadLocalPreferences();

		if (!prefs.pos_printer_id) {
			const user_printer_id = user?.printer_id ?? null;
			const user_printer = user_printer_id
				? this.available_printers.find(p => p.id === user_printer_id)
				: undefined;
			const selected = user_printer ?? this.available_printers[0];
			prefs.pos_printer_id = selected.id;
			prefs.print_method = 'USB';
			this.saveLocalPreferences(prefs);
			console.log('Auto-selected printer:', selected.name);
		}

		return this.getPosPrinter();
	}

	getPosPrinter(): Printer | null {
		const prefs = this.loadLocalPreferences();

		if (prefs.print_method !== 'USB' || !prefs.pos_printer_id) {
			return null;
		}

		return this.available_printers.find(p => p.id === prefs.pos_printer_id) || null;
	}

	isUsbPrintingEnabled(): boolean {
		const prefs = this.loadLocalPreferences();
		return prefs.print_method === 'USB' && prefs.pos_printer_id !== null;
	}

	/**
	 * Test connection to a specific printer printing a test ticket.
	 * Ported from the legacy PrinterService (select-printer-config page).
	 */
	async testConnection(printer: Printer, evt: Event | null = null): Promise<PrintResult> {
		try {
			const usbConfig = this.buildUsbConfig(printer);
			const encoderConfig = this.buildEncoderConfig(printer);

			const testXml = `<EscPos>
				<Init/>
				<Text justification="center" bold="true">TEST DE CONEXION</Text>
				<Feed lines="1"/>
				<Text justification="center">Impresora configurada correctamente</Text>
				<Feed lines="1"/>
				<Text justification="center">${printer.name || 'Sin nombre'}</Text>
				<Text justification="center">Modelo: ${printer.model}</Text>
				<Feed lines="3"/>
				<Cut mode="partial"/>
			</EscPos>`;

			const printUsb = this.getPrintUsbFunction();
			await printUsb(testXml, evt, usbConfig, printer.interface_number || 0, encoderConfig);

			return {
				success: true,
				message: 'Conexion exitosa'
			};
		} catch (error: any) {
			console.error('USB connection error:', error);

			const rawMessage = typeof error === 'string' ? error : (error?.message || '');
			let errorMessage = 'Error de conexion';
			if (error?.name === 'NotFoundError' || /no device|not found/i.test(rawMessage)) {
				errorMessage = 'Impresora no encontrada. Verifique que este conectada y los IDs sean correctos.';
			} else if (error?.name === 'SecurityError' || /access denied|permission/i.test(rawMessage)) {
				errorMessage = 'Permiso denegado por el sistema. Instale las reglas udev (udev/99-pos-usb-printers.rules), reconecte la impresora y reintente.';
			} else if (/claim|busy|in use|occupied/i.test(rawMessage)) {
				errorMessage = 'La interfaz USB esta ocupada. Si la impresora esta instalada en CUPS, elimine la cola del sistema e intente de nuevo.';
			} else if (error?.name === 'NetworkError') {
				errorMessage = 'Error de red USB. Intente desconectar y reconectar la impresora.';
			} else if (rawMessage) {
				errorMessage = rawMessage;
			}

			return {
				success: false,
				message: errorMessage,
				error: error
			};
		}
	}

	/**
	 * Print cash close receipt (same content as print-cash-closing2) using CashCloseTicketBuilder.
	 * Ported from the legacy PrinterService.
	 */
	async printCashClose(
		data: CashCloseTicketData,
		copies: number,
		evt: Event | null
	): Promise<PrintResult> {
		const printer = this.getPosPrinter();

		if (!printer) {
			return {
				success: false,
				message: 'No hay impresora USB configurada. Configure la impresora en ajustes.'
			};
		}

		try {
			const columns = this.buildEncoderConfig(printer).columns;

			const builder = new CashCloseTicketBuilder(
				data,
				columns,
				resolveFontBColumns(printer, columns),
				this.getTicket()
			);

			const xml = builder.buildXml();

			for (let i = 0; i < copies; i++) {
				const result = await this.print(xml, printer, evt);
				if (!result.success) {
					return result;
				}
			}

			return { success: true, message: 'Impresion exitosa' };
		} catch (error: any) {
			return {
				success: false,
				message: error?.message || 'Error desconocido',
				error: error
			};
		}
	}

	private getPrintedItemsDb(): DatabaseStore {
		return DatabaseStore.builder(
			OFFLINE_DB_SCHEMA.name,
			OFFLINE_DB_SCHEMA.version,
			OFFLINE_DB_SCHEMA.schema
		);
	}

	private printed_memory_set: Set<string> = new Set();

	/**
	 * Return the subset of ids that this device has NOT printed yet.
	 * Unlike the legacy getPrintedItems, this does NOT mark anything:
	 * ids are marked only after a successful print via markItemsPrinted,
	 * so a failed USB attempt that falls back (or fails entirely) never
	 * silently loses the comanda.
	 */
	async getUnprintedItemIds(ids: string[]): Promise<string[]> {
		const candidates = ids.filter((id) => !this.printed_memory_set.has(id));
		if (candidates.length === 0) {
			return [];
		}
		const db = this.getPrintedItemsDb();
		const found = await Promise.all(candidates.map((id) => db.get('printed_items', id).catch(() => null)));
		return candidates.filter((_id, index) => found[index] === undefined || found[index] === null);
	}

	/**
	 * Mark ids as printed by this device. Call only after the ticket
	 * (USB or browser) was actually dispatched. Memory is updated first
	 * so the session never reprints even when IndexedDB is unavailable;
	 * the database copy covers page reloads.
	 */
	async markItemsPrinted(ids: string[]): Promise<void> {
		ids.forEach((id) => this.printed_memory_set.add(id));
		if (ids.length === 0) {
			return;
		}
		const db = this.getPrintedItemsDb();
		await db.addAll('printed_items', ids.map((id) => ({ id })), true);
	}

	/**
	 * Probe the printed-items storage. When it fails, printed state only
	 * survives in memory: already-printed tickets WILL print again after
	 * a page reload, and the page must warn about it instead of
	 * reprinting silently.
	 */
	async checkPrintedStorage(): Promise<boolean> {
		try {
			const db = this.getPrintedItemsDb();
			const probe = '__probe__' + Date.now();
			await db.add('printed_items', { id: probe });
			const back = await db.get<{ id: string }>('printed_items', probe);
			await db.remove('printed_items', probe).catch(() => undefined);
			return !!back && back.id === probe;
		} catch {
			return false;
		}
	}

	/**
	 * Print ESC/POS XML to the given USB printer.
	 * Requires user interaction (click event) due to WebUSB security
	 * on some platforms; pass null when printing from a socket event.
	 * Jobs run one at a time through an internal queue: concurrent
	 * prints (bulk buttons, socket bursts) must never fight over the
	 * USB interface, which surfaces as busy-device errors and
	 * duplicate browser fallbacks.
	 */
	print(xml: string, printer: Printer, evt: Event | null = null): Promise<PrintResult> {
		if (!printer) {
			return Promise.resolve({ success: false, message: 'No hay impresora configurada' });
		}
		const job = this.print_chain.then(() => this.runPrint(xml, printer, evt));
		this.print_chain = job.then(() => undefined, () => undefined);
		return job;
	}

	private async runPrint(xml: string, printer: Printer, evt: Event | null = null): Promise<PrintResult> {
		try {
			const usb_config = this.buildUsbConfig(printer);
			const encoder_config = this.buildEncoderConfig(printer);
			const print_usb = this.getPrintUsbFunction();
			await print_usb(xml, evt, usb_config, printer.interface_number || 0, encoder_config);
			return { success: true, message: 'Impresion exitosa' };
		} catch (error: any) {
			let error_message = 'Error al imprimir';
			if (error?.message) {
				error_message = error.message;
			} else if (error?.name === 'NotFoundError') {
				error_message = 'Impresora no encontrada. Verifique conexion USB.';
			} else if (error?.name === 'SecurityError') {
				error_message = 'Permiso denegado. Requiere clic del usuario.';
			} else if (error?.name === 'NetworkError') {
				error_message = 'Error de red USB. Reconecte la impresora.';
			} else if (typeof error === 'string') {
				error_message = error;
			}
			return { success: false, message: error_message, error: error };
		}
	}
}

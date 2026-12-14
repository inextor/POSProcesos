import { Utils } from '../modules/shared/Utils';
import { Billing_Data, Cash_Count, Fund, Payment, Store, Ticket, Withdrawal } from '../modules/shared/RestModels';
import { renderBrandedXml, resolveBrandedValue } from './TicketBranding';

/**
 * Opt-in variable for the `cash_close_header` / `cash_close_footer`
 * branding fields (configured in the ticket screen). Wherever it appears
 * it is replaced with the ARTICULOS sales detail, mirroring the browser
 * cash-closing receipt. Matching ignores case and surrounding whitespace.
 */
export const DETALLE_VENTAS_TOKEN = '{{detalle_ventas}}';
const DETALLE_VENTAS_PATTERN = /\{\{\s*detalle_ventas\s*\}\}/gi;

/**
 * Opt-in variable for the `cash_close_header` / `cash_close_footer`
 * branding fields, same placement rules as {{detalle_ventas}}.
 * Wherever it appears it is replaced with the CATEGORIAS sales detail
 * (one row per category with summed qty and total).
 */
export const DETALLE_CATEGORIAS_TOKEN = '{{detalle_categorias}}';
const DETALLE_CATEGORIAS_PATTERN = /\{\{\s*detalle_categorias\s*\}\}/gi;

/**
 * Inline variable for the `cash_close_header` / `cash_close_footer`
 * branding fields. Wherever it appears it is replaced with the name of
 * the cash_close's own store (`CashCloseInfo.store`, i.e. the closing
 * user's store), never the session store: this builder receives no
 * session data at all.
 */
export const STORE_NAME_TOKEN = '{{STORE_NAME}}';
const STORE_NAME_PATTERN = /\{\{\s*store_name\s*\}\}/gi;

export interface CashCloseMovementTotal {
	total: number;
	currency_id: string | null;
	equivalencia: number;
}

export interface CashCloseTicketReference {
	type: string;
	total: number;
	currency_id: string | null;
}

/**
 * Display-ready cash close data.
 *
 * Mirrors the values computed by PrintCashClosing2Component
 * (src/app/pages/print-cash-closing2). The component owns every formula; this
 * builder only formats those same values as ESC/POS XML so the USB receipt
 * prints the same numbers as the browser receipt.
 */
export interface CashCloseTicketData {
	store: Store;
	billing_data: Billing_Data | null;
	user_name: string;
	current_date: Date;
	start: string | null;
	end: string | null;
	note: string;
	total_sales: number;
	total_credit: number;
	total_order_discount: number;
	total_item_discount: number;
	total_income_sales: number;
	total_income_other: number;
	total_expenses: number;
	total_expenses_all: number;
	total_withdrawals: number;
	total_returns: number;
	total_funds: number;
	total_in_caja: number;
	cash_on_hand: number;
	diferencia_caja: number;
	// MXN-equivalent ares cash removed from income in normal mode,
	// printed as a fondo record dated at shift start (the De: value).
	ares_cash_held?: number;
	currencies_total: number;
	usd_rate: number;
	funds: Fund[];
	withdrawals: Withdrawal[];
	expense_payments?: Payment[];
	// Raw `item_sales` rows from CashCloseInfo (name, item_name, qty,
	// unitary_price, total, type). Rendered only where the cash_close
	// header/footer branding contains {{detalle_ventas}}.
	item_sales: Record<string, any>[];
	// Raw `category_sales` rows from CashCloseInfo (category_id,
	// category_name, qty, total). Rendered only where the cash_close
	// header/footer branding contains {{detalle_categorias}}.
	category_sales: Record<string, any>[];
	// Sum of non-refund, non-free item totals (the ARTICULOS footer).
	item_total: number;
	// Number of closed tickets in the shift: length of the backend
	// `orders` array (the backend sends no precomputed count).
	total_orders: number;
	// True when preferences display_categories_on_items is 'YES': row
	// labels use `name` (with category), otherwise `item_name`.
	use_category_names: boolean;
	// True when the report was generated with Hades active: the title
	// prints as *CORTE DE CAJA* instead of CORTE DE CAJA.
	is_hades?: boolean;
	expense_movements_qtys: Record<string, CashCloseMovementTotal>;
	movements_qtys: Record<string, CashCloseMovementTotal>;
	references: CashCloseTicketReference[];
	mxn_bills: Cash_Count[];
	usd_bills: Cash_Count[];
	mxn_coins: Cash_Count[];
	usd_coins: Cash_Count[];
	show_negative_warning: boolean;
}

interface DetailRow { name: string; qty: string; total: string; }

export class CashCloseTicketBuilder {

	private data: CashCloseTicketData;
	private ticket: Ticket | null = null;

	ticket_a_columns: number = 48;
	ticket_b_columns: number = 64;
	font_row: string = 'b';

	// Line widths accepted by receipt-printer-encoder.esm.js (same list as
	// PrinterService.ENCODER_COLUMN_WIDTHS, kept local to avoid a cycle:
	// printer.service imports this builder). Font A is snapped to the
	// nearest of these, font B is clamped to the printer-config range.
	private static readonly ENCODER_COLUMN_WIDTHS: number[] = [32, 35, 42, 44, 48];

	private static snapFontA(columns: number): number {
		const widths = CashCloseTicketBuilder.ENCODER_COLUMN_WIDTHS;
		if (!columns || isNaN(columns)) return 48;
		let best = widths[0];
		for (const width of widths) {
			if (Math.abs(width - columns) < Math.abs(best - columns)) best = width;
		}
		return best;
	}

	private static requireFontB(columns: number | null | undefined): number {
		const configured = Number(columns);
		if (configured && !isNaN(configured)) {
			return Math.min(80, Math.max(20, Math.round(configured)));
		}
		// Font B is required, like Font A: the printer record must carry a
		// valid font_b_columns (PrinterService enforces the same rule).
		throw new Error('font_b_columns is required: configure "Columnas Fuente B" on the printer.');
	}

	constructor(data: CashCloseTicketData, ticket_a_columns: number, ticket_b_columns: number, ticket: Ticket | null = null) {
		this.data = data;
		this.ticket_a_columns = CashCloseTicketBuilder.snapFontA(ticket_a_columns || 48);
		this.ticket_b_columns = CashCloseTicketBuilder.requireFontB(ticket_b_columns);
		this.ticket = ticket;
	}

	private getEncoderMaxColumns(font_name: 'a' | 'b' = 'b'): number {
		return font_name == 'a' ? this.ticket_a_columns : this.ticket_b_columns;
	}

	private escapeXml(str: string): string {
		if (!str) return '';
		return str
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&apos;');
	}

	private formatMoney(amount: number): string {
		return Utils.formatMoney(amount || 0);
	}

	private parseDate(value: Date | string | null): Date | null {
		if (!value) return null;
		if (value instanceof Date) return value;
		const d = new Date(value);
		return isNaN(d.getTime()) ? null : d;
	}

	// Same output as the Angular date pipe 'MMMM d, y' with the es locale
	private formatLongDate(value: Date | string | null): string {
		const d = this.parseDate(value);
		if (!d) return '';
		const month = d.toLocaleDateString('es-MX', { month: 'long' });
		return `${month} ${d.getDate()}, ${d.getFullYear()}`;
	}

	// Like the Angular date pipe 'h:mm a' with the es locale, but with a
	// compact marker: "3:30 pm." instead of "3:30 p. m.".
	private formatTime(value: Date | string | null): string {
		const d = this.parseDate(value);
		if (!d) return '';
		const hours = d.getHours();
		const h = hours % 12 === 0 ? 12 : hours % 12;
		const m = d.getMinutes() < 10 ? '0' + d.getMinutes() : '' + d.getMinutes();
		return `${h}:${m} ${hours >= 12 ? 'pm.' : 'am.'}`;
	}

	private formatShortDate(value: any): string {
		return Utils.getDateString(value, true);
	}

	private buildTotalsRow(label: string, value: string, maxCols: number, bold: boolean = false): string {
		const dots = '.'.repeat(Math.max(0, maxCols - label.length - value.length - 2));

		if (bold) {
			return `<Text font="a" bold="true">${this.escapeXml(label)} ${dots} ${this.escapeXml(value)}</Text><Feed lines="1"></Feed>\n`;
		}
		return `<Text font="a">${this.escapeXml(label)} ${dots} ${this.escapeXml(value)}</Text><Feed lines="1"></Feed>\n`;
	}

	private buildSectionTitle(title: string): string {
		return `<Text justification="center" bold="true">${this.escapeXml(title)}</Text>\n<Feed lines="1"></Feed>\n`;
	}

	public buildXml(): string {
		let xml = '<EscPos>\n';
		xml += '<Init></Init>\n';
		xml += this.buildHeader();
		xml += this.buildTotalSales();
		xml += this.buildFunds();
		xml += this.buildExpenses();
		xml += this.buildWithdrawals();
		xml += this.buildCaja();
		xml += this.buildNote();
		xml += this.buildIncomeMethods();
		xml += this.buildNegativeWarning();
		xml += this.buildReferences();
		xml += this.buildCashCounts();
		xml += this.renderBrandingSlot(this.ticket?.cash_close_footer, this.ticket?.footer);
		xml += '<Feed lines="2"></Feed>\n';
		xml += '<Cut mode="partial"></Cut>\n';
		xml += '</EscPos>';
		return xml;
	}

	private buildHeader(): string {
		let xml = '';

		// No hardcoded store header: everything above "Solicitado por:"
		// belongs to the branded header. Blank branding prints nothing
		// here, so the ticket opens directly with its title.
		const branded = this.renderBrandingSlot(this.ticket?.cash_close_header, this.ticket?.header);
		if (branded) {
			xml += branded;
			xml += '<Feed lines="1"></Feed>\n';
		}
		xml += this.buildSectionTitle(this.data.is_hades ? '*CORTE DE CAJA*' : 'CORTE DE CAJA');

		xml += `<Text font="b" justification="left">Solicitado por: </Text><Text font="b" bold="true" justification="left">${this.escapeXml(this.data.user_name || '')}</Text><Feed lines="1"></Feed>\n`;
		xml += `<Text font="b" justification="left">Fecha de impresion: </Text><Text font="b" bold="true" justification="left">${this.escapeXml(this.formatLongDate(this.data.current_date) + ', ' + this.formatTime(this.data.current_date))}</Text><Feed lines="1"></Feed>\n`;
		xml += `<Text font="b" justification="left">De: </Text><Text font="b" bold="true" justification="left">${this.escapeXml(this.formatLongDate(this.data.start) + ', ' + this.formatTime(this.data.start))}</Text><Feed lines="1"></Feed>\n`;
		xml += `<Text font="b" justification="left">A: </Text><Text font="b" bold="true" justification="left">${this.escapeXml(this.formatLongDate(this.data.end) + ', ' + this.formatTime(this.data.end))}</Text><Feed lines="1"></Feed>\n`;
		xml += '<Feed lines="1"></Feed>\n';

		return xml;
	}

	/**
	 * Render one branded slot (`cash_close_header` / `cash_close_footer`).
	 * `{{original}}` anywhere in the slot is replaced with the sale
	 * header/footer text (shared resolveBrandedValue rule, so it can be
	 * combined with the other variables and custom text). Every
	 * {{detalle_ventas}} is then replaced with the ARTICULOS sales
	 * detail and every {{detalle_categorias}} with the CATEGORIAS sales
	 * detail. Text around the variables keeps the standard branding
	 * rendering; without variables the output is exactly what
	 * renderBrandedXml produces. {{STORE_NAME}} is then resolved on the
	 * rendered output with the cash_close's own store name, so it works
	 * in both plain-text and raw-XML branding.
	 */
	private renderBrandingSlot(raw: string | null | undefined, saleValue: string | null | undefined): string {
		const withOriginal = resolveBrandedValue(raw, saleValue);
		if (!withOriginal) return '';
		const slotPattern = /\{\{\s*detalle_(ventas|categorias)\s*\}\}/gi;
		let out = '';
		slotPattern.lastIndex = 0;
		if (!slotPattern.test(withOriginal)) {
			out = renderBrandedXml(withOriginal);
		} else {
			let last = 0;
			let m: RegExpExecArray | null;
			slotPattern.lastIndex = 0;
			while ((m = slotPattern.exec(withOriginal)) !== null) {
				out += renderBrandedXml(withOriginal.slice(last, m.index));
				out += m[1].toLowerCase() == 'categorias' ? this.buildCategorySalesXml() : this.buildSalesDetailXml();
				last = m.index + m[0].length;
			}
			out += renderBrandedXml(withOriginal.slice(last));
		}
		return this.resolveStoreName(out);
	}

	private resolveStoreName(xml: string): string {
		STORE_NAME_PATTERN.lastIndex = 0;
		if (!STORE_NAME_PATTERN.test(xml)) return xml;
		const name = this.escapeXml(this.data.store?.name || '');
		STORE_NAME_PATTERN.lastIndex = 0;
		return xml.replace(STORE_NAME_PATTERN, () => name);
	}

	// Row filter mirrored from the browser cash-closing receipt
	// (print-cash-closing.component.html ARTICULOS block).
	private showSaleDetailRow(ois: Record<string, any>): boolean {
		return !!(ois && (ois['total'] || ois['type'] == 'REFUND'));
	}

	private saleDetailLabel(ois: Record<string, any>): string {
		if (this.data.use_category_names) {
			return String(ois['name'] ?? ois['item_name'] ?? '');
		}
		return String(ois['item_name'] ?? ois['name'] ?? '');
	}

	private formatQty(qty: any): string {
		const n = Number(qty);
		if (!isFinite(n)) return String(qty ?? '');
		return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
	}

	/**
	 * Shared font-B `name | qty | total` table: the qty column takes
	 * the widest rendered qty string, the total column the widest
	 * rendered total, and the name column gets the rest (two
	 * marginRight="1" spacers included), so the table adds up to the
	 * font-B width. Longer names are truncated, shorter ones are
	 * filled with middle dots (·).
	 */
	private buildNameQtyTotalTable(headerName: string, rows: DetailRow[]): string {
		const maxCols = this.getEncoderMaxColumns('b');
		const header = { name: headerName, qty: 'Cant', total: 'Total' };
		let qtyWidth = header.qty.length;
		let totalWidth = header.total.length;
		for (const row of rows) {
			qtyWidth = Math.max(qtyWidth, row.qty.length);
			totalWidth = Math.max(totalWidth, row.total.length);
		}
		// Two marginRight="1" spacers, so the table adds up to maxCols.
		const nameWidth = Math.max(1, maxCols - qtyWidth - totalWidth - 2);

		const fitName = (name: string): string => {
			const chars = Array.from(name || '');
			if (chars.length > nameWidth) return chars.slice(0, nameWidth).join('');
			return chars.join('') + '·'.repeat(nameWidth - chars.length);
		};

		let columnsXml = '<Columns>\n';
		columnsXml += `<Column width="${nameWidth}" align="left" marginRight="1"></Column>\n`;
		columnsXml += `<Column width="${qtyWidth}" align="right" marginRight="1"></Column>\n`;
		columnsXml += `<Column width="${totalWidth}" align="right"></Column>\n`;
		columnsXml += '</Columns>\n';

		let rowsXml = '<Row>\n';
		rowsXml += `<Cell><Text bold="true">${this.escapeXml(header.name)}</Text></Cell>\n`;
		rowsXml += `<Cell><Text bold="true">${this.escapeXml(header.qty)}</Text></Cell>\n`;
		rowsXml += `<Cell><Text bold="true">${this.escapeXml(header.total)}</Text></Cell>\n`;
		rowsXml += '</Row>\n';

		for (const row of rows) {
			rowsXml += '<Row>\n';
			rowsXml += `<Cell><Text>${this.escapeXml(fitName(row.name))}</Text></Cell>\n`;
			rowsXml += `<Cell><Text>${this.escapeXml(row.qty)}</Text></Cell>\n`;
			rowsXml += `<Cell><Text>${this.escapeXml(row.total)}</Text></Cell>\n`;
			rowsXml += '</Row>\n';
		}

		return `<Table font="b">\n${columnsXml}<Rows>\n${rowsXml}</Rows>\n</Table>\n`;
	}

	/**
	 * The three closing lines shared by both detail sections, none
	 * bold: Total Articulos (summed qty), Numero de Ventas (closed
	 * tickets in the shift) and Total Ventas (money). Each section
	 * passes its own qty and money sums so the lines match its table.
	 */
	private buildDetailFooters(totalQty: number, totalMoney: number): string {
		const maxCols = this.getEncoderMaxColumns('a');
		let xml = this.buildTotalsRow('Total Articulos', this.formatQty(totalQty), maxCols);
		xml += this.buildTotalsRow('Numero de Ventas', String(this.data.total_orders || 0), maxCols);
		xml += this.buildTotalsRow('Total Ventas', this.formatMoney(totalMoney || 0), maxCols);
		return xml;
	}

	/**
	 * ARTICULOS sales detail as a font-B table with `name | qty | total`
	 * columns (qty is the bare quantity, no price; REFUND rows print
	 * "qty x DEVOLUCION" with total 0). Closed by the three totals.
	 */
	private buildSalesDetailXml(): string {
		const rows: DetailRow[] = [];
		let totalQty = 0;
		for (const ois of this.data.item_sales || []) {
			if (!this.showSaleDetailRow(ois)) continue;
			if (ois['type'] != 'REFUND') {
				totalQty += Number(ois['qty']) || 0;
			}
			if (ois['type'] == 'REFUND') {
				rows.push({
					name: this.saleDetailLabel(ois),
					qty: `${this.formatQty(ois['qty'])} x DEVOLUCION`,
					total: this.formatMoney(0)
				});
			} else {
				rows.push({
					name: this.saleDetailLabel(ois),
					qty: this.formatQty(ois['qty']),
					total: this.formatMoney(ois['total'] || 0)
				});
			}
		}

		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('ARTICULOS');
		xml += this.buildNameQtyTotalTable('Articulo', rows);
		xml += this.buildDetailFooters(totalQty, this.data.item_total || 0);
		return xml;
	}

	/**
	 * CATEGORIAS sales detail as a font-B `category | qty | total`
	 * table with summed qty and total per category. Items without a
	 * category group under 'Sin categoría'. Rows with neither qty nor
	 * total are skipped. Closed by the three totals.
	 */
	private buildCategorySalesXml(): string {
		const rows: DetailRow[] = [];
		let totalQty = 0;
		let totalMoney = 0;
		for (const cat of this.data.category_sales || []) {
			if (!(Number(cat['qty']) || Number(cat['total']))) continue;
			totalQty += Number(cat['qty']) || 0;
			totalMoney += Number(cat['total']) || 0;
			const rawName = cat['category_name'];
			rows.push({
				name: rawName == null || rawName === '' ? 'Sin categoría' : String(rawName),
				qty: this.formatQty(cat['qty']),
				total: this.formatMoney(cat['total'] || 0)
			});
		}

		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('CATEGORIAS');
		xml += this.buildNameQtyTotalTable('Categoria', rows);
		xml += this.buildDetailFooters(totalQty, totalMoney);
		return xml;
	}

	private buildTotalSales(): string {
		const maxCols = this.getEncoderMaxColumns('a');
		return this.buildTotalsRow('Total Ventas', this.formatMoney(this.data.total_sales), maxCols, true);
	}

	private buildFunds(): string {
		if (!this.data.funds?.length && !this.data.ares_cash_held) return '';
		const maxCols = this.getEncoderMaxColumns('a');
		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('Fondo');
		if (this.data.ares_cash_held) {
			// Removed ares cash as a fondo record at shift start (the De: value).
			// Format it exactly like the De: line above, not formatShortDate:
			// getDateString treats the string as UTC and would shift the time.
			const shift_start_label = `${this.formatLongDate(this.data.start)}, ${this.formatTime(this.data.start)}`;
			xml += this.buildTotalsRow(shift_start_label, `${this.formatMoney(this.data.ares_cash_held)} MXN`, maxCols);
		}
		for (const fund of this.data.funds || []) {
			const label = this.formatShortDate(fund.created);
			xml += this.buildTotalsRow(label, `${this.formatMoney(fund.amount)} ${fund.currency_id || ''}`.trim(), maxCols);
		}
		return xml;
	}

	private buildExpenses(): string {
		// No sort: keep the same order as the browser receipt (insertion order).
		const keys = Object.keys(this.data.expense_movements_qtys || {});
		const payments = this.data.expense_payments || [];
		if (!keys.length && !payments.length) return '';
		const maxCols = this.getEncoderMaxColumns('a');
		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('Gastos');
		for (const payment of payments) {
			const label = `${this.formatShortDate(payment.created)} - ${payment.concept || payment.tag || ''}`.trim();
			xml += this.buildTotalsRow(label, `${this.formatMoney(payment.payment_amount || 0)} ${payment.currency_id || ''}`.trim(), maxCols);
		}
		for (const key of (payments.length ? [] : keys)) {
			const item = this.data.expense_movements_qtys[key];
			xml += this.buildTotalsRow(key, `${this.formatMoney(item.total)} ${item.currency_id || ''}`.trim(), maxCols);
		}
		xml += this.buildTotalsRow('Total Gastos', this.formatMoney(this.data.total_expenses_all), maxCols, true);
		return xml;
	}

	private buildWithdrawals(): string {
		if (!this.data.withdrawals?.length) return '';
		const maxCols = this.getEncoderMaxColumns('a');
		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('Retiros');
		for (const withdrawal of this.data.withdrawals) {
			const label = `${this.formatShortDate(withdrawal.created)} - ${withdrawal.note || ''}`.trim();
			xml += this.buildTotalsRow(label, `${this.formatMoney(withdrawal.amount)} ${withdrawal.currency_id || ''}`.trim(), maxCols);
		}
		xml += this.buildTotalsRow('Total Retiros', this.formatMoney(this.data.total_withdrawals), maxCols, true);
		return xml;
	}

	private buildCaja(): string {
		const maxCols = this.getEncoderMaxColumns('a');
		const d = this.data;
		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('CAJA');

		xml += this.buildTotalsRow('Total Ventas', this.formatMoney(d.total_sales), maxCols, true);
		xml += this.buildTotalsRow('Credito', this.formatMoney(d.total_credit), maxCols);
		xml += this.buildTotalsRow('Descuentos Ordenes', this.formatMoney(d.total_order_discount), maxCols);
		xml += this.buildTotalsRow('Descuentos Articulos', this.formatMoney(d.total_item_discount), maxCols);
		xml += this.buildTotalsRow('Total Pagos de Ventas', this.formatMoney(d.total_income_sales), maxCols);
		xml += this.buildTotalsRow('Total Otros Pagos', this.formatMoney(d.total_income_other), maxCols);
		xml += this.buildTotalsRow('Gastos', this.formatMoney(d.total_expenses), maxCols);
		xml += this.buildTotalsRow('Retiros', this.formatMoney(d.total_withdrawals), maxCols);
		xml += this.buildTotalsRow('Articulos Cancelados', this.formatMoney(d.total_returns), maxCols);
		xml += this.buildTotalsRow('Total Fondos', this.formatMoney(d.total_funds), maxCols);
		xml += this.buildTotalsRow('Total Ingresos', this.formatMoney(d.total_income_sales + d.total_income_other - d.total_expenses), maxCols);
		xml += '<Feed lines="1"></Feed>\n';
		xml += this.buildTotalsRow('Total en caja', this.formatMoney(d.total_in_caja), maxCols, true);
		xml += this.buildTotalsRow('Efectivo En Caja', this.formatMoney(d.cash_on_hand), maxCols, true);

		const diffLabel = d.diferencia_caja > 0 ? 'Diferencia sobra' : 'Diferencia Falta';
		const diffValue = d.diferencia_caja > 0 ? d.diferencia_caja : -d.diferencia_caja;
		xml += this.buildTotalsRow(diffLabel, this.formatMoney(diffValue), maxCols, true);

		return xml;
	}

	private buildNote(): string {
		if (!this.data.note) return '';
		let xml = '<Feed lines="1"></Feed>\n';
		xml += `<Text font="b" bold="true" justification="left">Notas</Text><Feed lines="1"></Feed>\n`;
		xml += `<Text font="b" justification="left">${this.escapeXml(this.data.note)}</Text><Feed lines="1"></Feed>\n`;
		return xml;
	}

	private buildIncomeMethods(): string {
		// No sort: keep the same order as the browser receipt (insertion order).
		const keys = Object.keys(this.data.movements_qtys || {});
		if (!keys.length) return '';
		const maxCols = this.getEncoderMaxColumns('a');
		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('Formas de ingreso');
		for (const key of keys) {
			const item = this.data.movements_qtys[key];
			if (item.currency_id == 'USD') {
				xml += `<Text font="b" justification="right">${this.escapeXml(this.formatMoney(item.total))} x ${this.data.usd_rate}</Text><Feed lines="1"></Feed>\n`;
			}
			xml += this.buildTotalsRow(key, this.formatMoney(item.equivalencia), maxCols);
		}
		xml += this.buildTotalsRow('Total', this.formatMoney(this.data.currencies_total), maxCols, true);
		return xml;
	}

	private buildNegativeWarning(): string {
		if (!this.data.show_negative_warning) return '';
		let xml = '<Feed lines="1"></Feed>\n';
		xml += `<Text justification="center">El "Total en caja" es negativo debido a que el monto de las cancelaciones realizadas es mayor que el ingreso en efectivo.</Text>\n`;
		xml += '<Feed lines="1"></Feed>\n';
		return xml;
	}

	private buildReferences(): string {
		if (!this.data.references?.length) return '';
		const maxCols = this.getEncoderMaxColumns('a');
		const legend: Record<string, string> = {
			'CREDIT_CARD': 'Tarjeta Crédito',
			'DEBIT_CARD': 'Tarjeta Débito',
			'CHECK': 'Cheque',
			'TRANSFER': 'Transferencia'
		};
		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle('INGRESOS NO FISICOS');
		for (const ref of this.data.references) {
			xml += this.buildTotalsRow(legend[ref.type] || ref.type, this.formatMoney(ref.total), maxCols);
		}
		return xml;
	}

	private buildCashCounts(): string {
		let xml = '';
		xml += this.buildCashCountTable('BILLETES EN MONEDA NACIONAL', this.data.mxn_bills);
		xml += this.buildCashCountTable('BILLETES EN DOLARES', this.data.usd_bills);
		xml += this.buildCashCountTable('MONEDAS EN M.N.', this.data.mxn_coins);
		xml += this.buildCashCountTable('MONEDAS EN DOLARES', this.data.usd_coins);
		return xml;
	}

	private buildCashCountTable(title: string, rows: Cash_Count[]): string {
		if (!rows?.length) return '';
		const maxCols = this.getEncoderMaxColumns(this.font_row as 'a' | 'b');
		const qtyWidth = 6;
		const totalWidth = 14;
		const denomWidth = Math.max(8, maxCols - qtyWidth - totalWidth - 2);

		let columnsXml = '<Columns>\n';
		columnsXml += `<Column width="${denomWidth}" align="left" marginRight="1"></Column>\n`;
		columnsXml += `<Column width="${qtyWidth}" align="right" marginRight="1"></Column>\n`;
		columnsXml += `<Column width="${totalWidth}" align="right"></Column>\n`;
		columnsXml += '</Columns>\n';

		let rowsXml = '<Row>\n';
		rowsXml += '<Cell><Text>Denom.</Text></Cell>\n';
		rowsXml += '<Cell><Text>Cant.</Text></Cell>\n';
		rowsXml += '<Cell><Text>Total</Text></Cell>\n';
		rowsXml += '</Row>\n';

		let total = 0;
		for (const row of rows) {
			const lineTotal = (row.denomination || 0) * (row.quantity || 0);
			total += lineTotal;
			rowsXml += '<Row>\n';
			rowsXml += `<Cell><Text>${this.escapeXml(this.formatMoney(row.denomination || 0))}</Text></Cell>\n`;
			rowsXml += `<Cell><Text>${row.quantity || 0}</Text></Cell>\n`;
			rowsXml += `<Cell><Text>${this.escapeXml(this.formatMoney(lineTotal))}</Text></Cell>\n`;
			rowsXml += '</Row>\n';
		}

		rowsXml += '<Row>\n';
		rowsXml += '<Cell><Text>TOTAL</Text></Cell>\n';
		rowsXml += '<Cell><Text></Text></Cell>\n';
		rowsXml += `<Cell><Text>${this.escapeXml(this.formatMoney(total))}</Text></Cell>\n`;
		rowsXml += '</Row>\n';

		let xml = '<Feed lines="1"></Feed>\n';
		xml += this.buildSectionTitle(title);
		xml += `<Table font="${this.font_row}">\n${columnsXml}<Rows>\n${rowsXml}</Rows>\n</Table>\n`;
		return xml;
	}
}

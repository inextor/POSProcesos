import { CashCloseTicketBuilder, CashCloseTicketData } from './CashCloseTicketBuilder';
import { Store } from '../modules/shared/RestModels';

describe('CashCloseTicketBuilder corte title', () => {
	function makeData(overrides: Partial<CashCloseTicketData> = {}): CashCloseTicketData {
		return {
			store: { name: 'Centro', business_name: 'Mi Negocio', rfc: 'XAXX010101000', phone: '5551234567' } as Store,
			billing_data: null,
			user_name: 'Juan Perez',
			current_date: new Date(2026, 9, 2, 15, 30, 0),
			start: '2026-10-02 08:00:00',
			end: '2026-10-02 15:30:00',
			note: 'Corte de prueba',
			total_sales: 1000,
			total_credit: 100,
			total_order_discount: 50,
			total_item_discount: 20,
			total_income_sales: 850,
			total_income_other: 50,
			total_expenses: 30,
			total_expenses_all: 30,
			total_withdrawals: 0,
			total_returns: 10,
			total_funds: 200,
			total_in_caja: 1060,
			cash_on_hand: 1050,
			diferencia_caja: -10,
			currencies_total: 900,
			usd_rate: 19,
			funds: [],
			withdrawals: [],
			expense_movements_qtys: {},
			movements_qtys: {
				'Efectivo': { total: 900, currency_id: 'MXN', equivalencia: 900 }
			},
			references: [],
			mxn_bills: [],
			usd_bills: [],
			mxn_coins: [],
			usd_coins: [],
			show_negative_warning: false,
			item_sales: [],
			category_sales: [],
			item_total: 0,
			total_orders: 0,
			use_category_names: false,
			...overrides
		};
	}

	it('prints only CORTE DE CAJA when Hades is off', () => {
		const xml = new CashCloseTicketBuilder(makeData(), 48, 64).buildXml();
		expect(xml).toContain('CORTE DE CAJA');
		expect(xml).not.toContain('*CORTE DE CAJA*');
	});

	it('lists Formas de ingreso in browser order, not alphabetical', () => {
		const data = makeData({
			movements_qtys: {
				'Efectivo': { total: 10, currency_id: 'MXN', equivalencia: 10 },
				'Cheque': { total: 20, currency_id: 'MXN', equivalencia: 20 },
				'Dolares': { total: 5, currency_id: 'USD', equivalencia: 95 }
			},
			currencies_total: 125
		});
		const xml = new CashCloseTicketBuilder(data, 48, 64).buildXml();
		const formas = xml.slice(xml.indexOf('Formas de ingreso'));
		expect(formas.indexOf('Efectivo')).toBeLessThan(formas.indexOf('Cheque'));
		expect(formas.indexOf('Cheque')).toBeLessThan(formas.indexOf('Dolares'));
	});

	it('prints *CORTE DE CAJA* when Hades is on', () => {
		const xml = new CashCloseTicketBuilder(makeData({ is_hades: true }), 48, 64).buildXml();
		expect(xml).toContain('*CORTE DE CAJA*');
	});

	it('prints the removed ares cash as a fondo record at shift start, with no Hades or Ares label', () => {
		const withAres = new CashCloseTicketBuilder(makeData({ ares_cash_held: 2885 }), 48, 64).buildXml();
		expect(withAres).toContain('Fondo');
		expect(withAres).toContain('$2,885.00');
		expect(withAres).toContain('octubre 2, 2026');
		// Fondo record label is the exact De: value (twice: De line + fondo row).
		expect(withAres.split('octubre 2, 2026, 8:00 am.').length - 1).toBe(2);
		expect(withAres).not.toContain('Fondo Ares');
		expect(withAres).not.toContain('Fondo Hades');
		expect(withAres).not.toContain('Menos Efectivo Hades en caja');

		const withoutAres = new CashCloseTicketBuilder(makeData(), 48, 64).buildXml();
		expect(withoutAres).not.toContain('$2,885.00');
	});
});

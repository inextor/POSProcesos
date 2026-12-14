import { computeCashCloseTotals, getAmountPaidForOrder, groupCashCountReferences, sumExpenseMovements } from './cash-close-report.service';

describe('CashCloseReportService pure helpers', () => {
	it('getAmountPaidForOrder sums bank_movement_orders amounts for the order', () => {
		let payment_info_list: any = [
			{ movements: [{ bank_movement_orders: [{ order_id: 1, amount: 30 }, { order_id: 2, amount: 99 }] }] },
			{ movements: [{ bank_movement_orders: [{ order_id: 1, amount: 20 }] }] }
		];
		expect(getAmountPaidForOrder(payment_info_list, 1)).toBe(50);
		expect(getAmountPaidForOrder(payment_info_list, 3)).toBe(0);
	});

	it('groupCashCountReferences only sums only_reference rows grouped by type', () => {
		let references = groupCashCountReferences([
			{ type: 'CREDIT_CARD', currency_id: 'MXN', denomination: 100, quantity: 2, only_reference: true },
			{ type: 'CREDIT_CARD', currency_id: 'MXN', denomination: 50, quantity: 1, only_reference: true },
			{ type: 'CASH', currency_id: 'MXN', denomination: 200, quantity: 5, only_reference: false }
		] as any);
		expect(references).toEqual([{ type: 'CREDIT_CARD', total: 250, currency_id: 'MXN' }]);
	});

	it('sumExpenseMovements sums every expense entry total', () => {
		expect(sumExpenseMovements({
			'Efectivo': { total: 10, currency_id: 'MXN', equivalencia: 10 },
			'Cheque': { total: 5, currency_id: 'MXN', equivalencia: 5 }
		})).toBe(15);
	});

	it('computeCashCloseTotals matches the legacy print-cash-closing2 formulas', () => {
		let cash_close_info: any = {
			cash_close: { cash_on_hand: 130, created_by_user_id: 1, since: '2026-01-01 00:00:00', created: '2026-01-01 12:00:00', start: null, end: null, note: null },
			cash_counts: [],
			user: { store_id: 1, name: 'Cajero' },
			funds: [{ amount: 50 }],
			store: { id: 1 },
			payments: [
				{ id: 101, type: 'income', tag: 'SALE', payment_amount: 100, change_amount: 0 },
				{ id: 102, type: 'expense', tag: 'EXPENSE', payment_amount: 20, concept: 'Gasto' }
			],
			withdrawals: [],
			orders: [{ id: 1, total: 100, discount: 10 }],
			item_sales: [{ type: 'SALE', is_free_of_charge: 'NO', total: 90, item_discount: 5 }],
			category_sales: [],
			movements: [
				{ id: 201, type: 'income', transaction_type: 'CASH', currency_id: 'MXN', total: 90, transfer_id: null },
				{ id: 202, type: 'income', transaction_type: 'CREDIT_CARD', currency_id: 'MXN', total: 10, transfer_id: null }
			],
			currency_rates: [{ currency_id: 'USD', store_id: 1, rate: 20, id: 1 }]
		};
		let payment_info_list: any = [
			{ payment: { id: 101 }, movements: [{ bank_movement: { id: 201 }, bank_movement_orders: [{ order_id: 1, amount: 80 }] }, { bank_movement: { id: 202 }, bank_movement_orders: [] }] },
			{ payment: { id: 102 }, movements: [] }
		];
		let returns_info_list: any = [{ returns: { total: 5 } }];

		let totals = computeCashCloseTotals({ cash_close_info, payment_info_list, returns_info_list });

		expect(totals.total_sales).toBe(100);
		expect(totals.total_order_amount_paid).toBe(80);
		expect(totals.total_credit).toBe(10);
		expect(totals.total_order_discount).toBe(-10);
		expect(totals.item_total).toBe(90);
		expect(totals.total_item_discount).toBe(5);
		expect(totals.total_income_sales).toBe(100);
		expect(totals.total_funds).toBe(50);
		expect(totals.currencies_total).toBe(100);
		expect(totals.total_returns).toBe(5);
		// 100 income sales + 50 funds - 10 tarjeta credito - 5 returns
		expect(totals.total_in_caja).toBe(135);
		expect(totals.diferencia_caja).toBe(-5);
		expect(totals.expenses_paymens.length).toBe(1);
		expect(totals.movements_qtys['Efectivo'].total).toBe(90);
		expect(totals.movements_qtys['Tarjeta Crédito'].total).toBe(10);
	});

	it('excludes ares-linked payments and movements in normal mode, including the cash in Total Fondos', () => {
		let cash_close_info: any = {
			cash_close: { cash_on_hand: 130, created_by_user_id: 1, since: '2026-01-01 00:00:00', created: '2026-01-01 12:00:00', start: null, end: null, note: null },
			cash_counts: [],
			user: { store_id: 1, name: 'Cajero' },
			funds: [],
			store: { id: 1 },
			payments: [
				{ id: 100, type: 'income', tag: 'SALE', payment_amount: 80, change_amount: 0 },
				{ id: 200, type: 'income', tag: 'SALE', payment_amount: 50, change_amount: 0 }
			],
			withdrawals: [],
			orders: [
				{ id: 901, total: 80, discount: 0, ares: 0 },
				{ id: 900, total: 50, discount: 0, ares: 1 }
			],
			item_sales: [],
			category_sales: [],
			movements: [
				{ id: 11, type: 'income', transaction_type: 'CASH', currency_id: 'MXN', total: 80, transfer_id: null },
				{ id: 22, type: 'income', transaction_type: 'CASH', currency_id: 'MXN', total: 50, transfer_id: null }
			],
			currency_rates: []
		};
		// Backend payment_info excludes the ares payment (200 / movement 22)
		// in normal mode, and includes it when hades=1 is sent.
		let payment_info_normal: any = [
			{ payment: { id: 100 }, movements: [{ bank_movement: { id: 11 }, bank_movement_orders: [{ order_id: 901, amount: 80 }] }] }
		];
		let payment_info_hades: any = [
			{ payment: { id: 100 }, movements: [{ bank_movement: { id: 11 }, bank_movement_orders: [{ order_id: 901, amount: 80 }] }] },
			{ payment: { id: 200 }, movements: [{ bank_movement: { id: 22 }, bank_movement_orders: [{ order_id: 900, amount: 50 }] }] }
		];

		let normal = computeCashCloseTotals({ cash_close_info, payment_info_list: payment_info_normal, returns_info_list: [] as any }, false);
		expect(normal.total_income_sales).toBe(80);
		expect(normal.currencies_total).toBe(80);
		// Removed ares cash (50) is included inside
		// total_funds, so the corte still reconciles with cash_on_hand (130).
		expect(normal.ares_cash_held).toBe(50);
		expect(normal.total_funds).toBe(50);
		expect(normal.diferencia_caja).toBe(0);

		let hades = computeCashCloseTotals({ cash_close_info, payment_info_list: payment_info_hades, returns_info_list: [] as any }, true);
		expect(hades.total_income_sales).toBe(130);
		expect(hades.currencies_total).toBe(130);
		expect(hades.ares_cash_held).toBe(0);
		expect(hades.total_funds).toBe(0);
		expect(hades.diferencia_caja).toBe(0);
	});
});

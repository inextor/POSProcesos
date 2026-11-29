import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Utils } from '../../modules/shared/Utils';

interface CommissionSummary {
	agent_id: string;
	agent_name: string;
	total_cost: number;
	total_sale: number;
	total_profit: number;
	total_paid: number;
	total_commission: number;
	total_commission_paid: number;
	expanded?: boolean;
	sales?: CommissionSale[];
	loading_sales?: boolean;
}

interface CommissionSale {
	order_id: string;
	order_date: string;
	client_name: string;
	order_total: number;
	payment_id: string;
	amount_paid_in_period: number;
	commission_id: number | null;
	commission_bill_id: number | null;
	total_cost: number;
	total_sale: number;
	total_profit: number;
	total_commission: number;
	proportional_cost: number;
	proportional_sale: number;
	proportional_profit: number;
	commission_paid_in_period: number;
	expanded?: boolean;
	items?: CommissionItem[];
	loading_items?: boolean;
}

interface CommissionItem {
	item_name: string;
	qty: number;
	unit_cost: number;
	total_cost: number;
	unit_sale: number;
	total_sale: number;
	profit: number;
	total_commission: number;
	total_commission_paid: number;
	commission_paid_in_period: number;
}

@Component({
	selector: 'app-payment-commission-report',
	standalone: true,
	imports: [CommonModule, FormsModule],
	templateUrl: './payment-commission-report.component.html',
	styleUrls: ['./payment-commission-report.component.css']
})
export class PaymentCommissionReportComponent extends BaseComponent implements OnInit {

	start_date: string = '';
	end_date: string = '';
	billing_status: string = 'PENDING';
	summaries: CommissionSummary[] = [];
	external_base_url: string = '';

	ngOnInit(): void {
		this.start_date = this.getFirstDayOfMonth();
		this.end_date = this.getLastDayOfMonth();
		this.setTitle('Reporte de Comisiones por Pagos');
		this.external_base_url = this.rest.getExternalAppUrl();
	}


	getFirstDayOfMonth(): string {
		const now = new Date();
		now.setDate(1);
		now.setHours(0, 0, 0, 0);
		return Utils.getLocalMysqlStringFromDate(now).replace(' ', 'T').substring(0, 16);
	}

	getLastDayOfMonth(): string {
		let d = Utils.getEndOfMonth(new Date());
		d.setHours(23, 59, 59, 0);
		return Utils.getLocalMysqlStringFromDate(d).replace(' ', 'T').substring(0, 16);
	}

	// payment.created es TIMESTAMP y el backend compara en UTC: convertir el rango local a UTC
	getUtcRange(): { date_start: string, date_end: string } {
		const start = new Date(this.start_date + ':00');
		const end = new Date(this.end_date + ':59');
		return {
			date_start: Utils.getUTCMysqlStringFromDate(start),
			date_end: Utils.getUTCMysqlStringFromDate(end)
		};
	}

	generateReport() {
		this.is_loading = true;
		const { date_start, date_end } = this.getUtcRange();

		this.rest.httpPost('reports/getCommissionSummaryByAgentByPayment.php', { 
			date_start, 
			date_end,
			billing_status: this.billing_status 
		})
			.subscribe({
				next: (data: any) => {
					const summaryData = Array.isArray(data) ? data : (data.data || []);
					this.summaries = summaryData.map((s: any) => ({ ...s, expanded: false, sales: [], loading_sales: false }));
					this.is_loading = false;
				},
				error: (error) => {
					this.showError(error);
					this.is_loading = false;
				}
			});
	}

	toggleAgent(agent: CommissionSummary) {
		agent.expanded = !agent.expanded;
		if (agent.expanded && (!agent.sales || agent.sales.length === 0)) {
			this.loadSales(agent);
		}
	}

	loadSales(agent: CommissionSummary) {
		agent.loading_sales = true;
		const { date_start, date_end } = this.getUtcRange();

		this.sink = this.rest.httpPost('reports/getCommissionSalesByAgentByPayment.php', { 
			agent_ids: [agent.agent_id], 
			date_start, 
			date_end,
			billing_status: this.billing_status 
		})
			.subscribe({
				next: (data: any) => {
					const salesData = Array.isArray(data) ? data : (data.data || []);
					agent.sales = salesData.map((s: any) => ({ ...s, expanded: false, items: [], loading_items: false }));
					agent.loading_sales = false;
				},
				error: (error) => {
					this.showError(error);
					agent.loading_sales = false;
				}
			});
	}

	toggleSale(sale: CommissionSale) {
		sale.expanded = !sale.expanded;
		if (sale.expanded && (!sale.items || sale.items.length === 0)) {
			this.loadItems(sale);
		}
	}

	loadItems(sale: CommissionSale) {
		sale.loading_items = true;
		const { date_start, date_end } = this.getUtcRange();

		this.sink = this.rest.httpPost('reports/getCommissionItemsByOrderByPayment.php', { 
			order_id: sale.order_id, 
			date_start, 
			date_end 
		})
			.subscribe({
				next: (data: any) => {
					if (data && data.items && Array.isArray(data.items)) {
						sale.items = data.items;
					} else if (Array.isArray(data)) {
						sale.items = data;
					} else {
						sale.items = [];
					}
					sale.loading_items = false;
				},
				error: (error) => {
					this.showError(error);
					sale.loading_items = false;
				}
			});
	}
}

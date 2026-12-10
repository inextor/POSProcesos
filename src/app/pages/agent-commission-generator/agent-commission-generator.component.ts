import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { Utils } from '../../modules/shared/Utils';

// Lightweight agent list for the selected payment period. No commission is
// calculated here: the per-agent detail page calculates it with the rule
// formulas. The backend report behind this page only aggregates payments
// in the period by sale agent.
interface CommissionSummary {
	agent_id: string;
	agent_name: string;
	total_paid: number;
	orders_count: number;
	payments_count: number;
}

@Component({
	selector: 'app-agent-commission-generator',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterLink],
	templateUrl: './agent-commission-generator.component.html',
	styleUrl: './agent-commission-generator.component.css'
})
export class AgentCommissionGeneratorComponent extends BaseComponent implements OnInit {

	start_date: string = '';
	end_date: string = '';
	summaries: CommissionSummary[] = [];

	ngOnInit(): void {
		this.start_date = this.getFirstDayOfMonth();
		this.end_date = this.getLastDayOfMonth();
		this.setTitle('Generar Comisiones');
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

	generateReport() {
		this.is_loading = true;
		const date_start = this.start_date.replace('T', ' ') + ':00';
		const date_end = this.end_date.replace('T', ' ') + ':59';

		this.subs.sink = this.rest.httpPost('reports/getCommissionAgentsByPayment.php', {
			date_start,
			date_end,
			billing_status: 'PENDING'
		})
			.subscribe({
				next: (data: any) => {
					const summaryData = Array.isArray(data) ? data : (data.data || []);
					this.summaries = summaryData;
					this.is_loading = false;
				},
				error: (error) => {
					this.showError(error);
					this.is_loading = false;
				}
			});
	}
}

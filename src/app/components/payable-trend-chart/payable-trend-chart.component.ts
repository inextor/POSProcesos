import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface PayableTrendMonth
{
	month: string;
	billed: number;
	paid: number;
	net: number;
	closing_balance: number;
}

interface AxisTick
{
	y: number;
	label_y: number;
	label: string;
}

interface TrendBand
{
	month_label: string;
	hit_x: number;
	center_x: number;
	tooltip: string;
	billed_path: string;
	paid_path: string;
	line_y: number;
	net_label: string;
	net_class: string;
	net_text_class: string;
	show_month_label: boolean;
	month_display: string;
	billed: number;
	paid: number;
	net: number;
	closing_balance: number;
}

const WIDTH = 720;
const LEFT = 64;
const RIGHT = 80;
const BAND_COUNT_DEFAULT = 6;

const LINE_HEIGHT = 170;
const LINE_TOP = 18;
const LINE_BOTTOM = 146;

const BAR_HEIGHT = 210;
const BAR_TOP = 12;
const BAR_BOTTOM = 160;
const BAR_MAX_WIDTH = 24;
const BAR_GAP = 2;
// Arriba de este numero de meses los rotulos se espacian y la diferencia por mes queda solo en tooltip y tabla
const FULL_LABEL_BANDS = 8;

// Grafica de tendencia de cuentas por pagar: saldo al cierre (linea) y facturado vs pagado (barras), cada una con su eje
@Component({
	selector: 'app-payable-trend-chart',
	standalone: true,
	imports: [CommonModule],
	templateUrl: './payable-trend-chart.component.html',
	styleUrl: './payable-trend-chart.component.css'
})
export class PayableTrendChartComponent implements OnChanges
{
	@Input() trend_array: PayableTrendMonth[] = [];

	// Geometria fija precalculada para no hacer cuentas en el template
	left: number = LEFT;
	tick_label_x: number = LEFT - 8;
	plot_right: number = WIDTH - RIGHT;
	line_view_box: string = `0 0 ${WIDTH} ${LINE_HEIGHT}`;
	line_height: number = LINE_HEIGHT;
	line_month_y: number = LINE_BOTTOM + 18;
	bar_view_box: string = `0 0 ${WIDTH} ${BAR_HEIGHT}`;
	bar_height: number = BAR_HEIGHT;
	bar_bottom: number = BAR_BOTTOM;
	bar_month_y: number = BAR_BOTTOM + 18;
	bar_net_y: number = BAR_BOTTOM + 38;
	band_width: number = 0;
	bar_width: number = BAR_MAX_WIDTH;
	show_net_labels: boolean = true;

	band_array: TrendBand[] = [];
	line_tick_array: AxisTick[] = [];
	bar_tick_array: AxisTick[] = [];
	line_path: string = '';
	area_path: string = '';
	end_x: number = 0;
	end_y: number = 0;
	end_label_x: number = 0;
	end_label_y: number = 0;
	end_label: string = '';

	headline_display: string = '';
	headline_class: string = '';
	headline_icon: string = '';
	show_table: boolean = false;

	ngOnChanges(): void
	{
		this.buildChart();
	}

	buildChart(): void
	{
		const trend_array = this.trend_array || [];
		const band_count = trend_array.length || BAND_COUNT_DEFAULT;
		const plot_width = WIDTH - LEFT - RIGHT;
		this.band_width = plot_width / band_count;

		if (!trend_array.length)
		{
			this.band_array = [];
			this.line_path = '';
			this.area_path = '';
			this.headline_display = '';
			return;
		}

		const line_scale = this.getScale(Math.max(...trend_array.map(month => month.closing_balance), 0));
		const bar_scale = this.getScale(Math.max(...trend_array.map(month => Math.max(month.billed, month.paid)), 0));

		const line_y = (value: number) => LINE_BOTTOM - (Math.max(value, 0) / line_scale.top) * (LINE_BOTTOM - LINE_TOP);
		const bar_y = (value: number) => BAR_BOTTOM - (Math.max(value, 0) / bar_scale.top) * (BAR_BOTTOM - BAR_TOP);

		this.line_tick_array = line_scale.ticks.map(value => ({ y: line_y(value), label_y: line_y(value) + 4, label: this.formatCompact(value) }));
		this.bar_tick_array = bar_scale.ticks.map(value => ({ y: bar_y(value), label_y: bar_y(value) + 4, label: this.formatCompact(value) }));

		// Las dos barras ocupan a lo mas el 70% de la banda; el resto es aire entre meses
		this.bar_width = Math.max(2, Math.min(BAR_MAX_WIDTH, (this.band_width * 0.7 - BAR_GAP) / 2));
		this.show_net_labels = band_count <= FULL_LABEL_BANDS;
		const label_step = Math.ceil(band_count / FULL_LABEL_BANDS);
		const group_width = this.bar_width * 2 + BAR_GAP;

		this.band_array = trend_array.map((month, index) =>
		{
			const center_x = LEFT + this.band_width * (index + 0.5);
			const billed_x = center_x - group_width / 2;
			const paid_x = billed_x + this.bar_width + BAR_GAP;
			const month_label = this.getMonthLabel(month.month, false);
			const month_display = this.getMonthLabel(month.month, true);
			const net_is_up = month.net > 0.009;
			const net_is_down = month.net < -0.009;
			const net_class = net_is_up ? 'trend-up' : net_is_down ? 'trend-down' : 'trend-flat';

			return {
				month_label,
				month_display,
				hit_x: LEFT + this.band_width * index,
				center_x,
				line_y: line_y(month.closing_balance),
				billed_path: this.getBarPath(billed_x, bar_y(month.billed)),
				paid_path: this.getBarPath(paid_x, bar_y(month.paid)),
				net_label: net_is_up ? '▲ +' + this.formatCompact(month.net) : net_is_down ? '▼ −' + this.formatCompact(-month.net) : '= $0',
				net_class,
				net_text_class: 'trend-net ' + net_class,
				// Siempre se rotula el ultimo mes; hacia atras cada label_step
				show_month_label: (band_count - 1 - index) % label_step === 0,
				tooltip: `${month_display}\nFacturado: ${this.formatMoney(month.billed)}\nPagado: ${this.formatMoney(month.paid)}\nSaldo al cierre: ${this.formatMoney(month.closing_balance)}`,
				billed: month.billed,
				paid: month.paid,
				net: month.net,
				closing_balance: month.closing_balance
			};
		});

		const points = this.band_array.map(band => `${band.center_x.toFixed(1)},${band.line_y.toFixed(1)}`);
		const first_band = this.band_array[0];
		const last_band = this.band_array[this.band_array.length - 1];

		this.line_path = 'M' + points.join(' L');
		this.area_path = this.line_path + ` L${last_band.center_x.toFixed(1)},${LINE_BOTTOM} L${first_band.center_x.toFixed(1)},${LINE_BOTTOM} Z`;
		this.end_x = last_band.center_x;
		this.end_y = last_band.line_y;
		this.end_label_x = last_band.center_x + 10;
		this.end_label_y = last_band.line_y + 4;
		this.end_label = this.formatCompact(last_band.closing_balance);

		// Saldo al inicio del periodo = cierre del primer mes menos lo que crecio ese mes
		const first_month = trend_array[0];
		const start_balance = first_month.closing_balance - first_month.net;
		const change = last_band.closing_balance - start_balance;

		if (change > 0.009)
		{
			this.headline_icon = '▲';
			this.headline_class = 'trend-up';
			this.headline_display = `La deuda creció ${this.formatMoney(change)} en ${trend_array.length} meses`;
		}
		else if (change < -0.009)
		{
			this.headline_icon = '▼';
			this.headline_class = 'trend-down';
			this.headline_display = `La deuda bajó ${this.formatMoney(-change)} en ${trend_array.length} meses`;
		}
		else
		{
			this.headline_icon = '=';
			this.headline_class = 'trend-flat';
			this.headline_display = `La deuda no cambió en ${trend_array.length} meses`;
		}
	}

	// Columna con esquinas de 4px en la punta y cuadrada en la base
	getBarPath(x: number, y: number): string
	{
		const height = BAR_BOTTOM - y;

		if (height <= 0.5)
		{
			return '';
		}

		const radius = Math.min(4, height, this.bar_width / 2);
		const right = x + this.bar_width;

		return `M${x.toFixed(1)},${BAR_BOTTOM} V${(y + radius).toFixed(1)} Q${x.toFixed(1)},${y.toFixed(1)} ${(x + radius).toFixed(1)},${y.toFixed(1)}`
			+ ` H${(right - radius).toFixed(1)} Q${right.toFixed(1)},${y.toFixed(1)} ${right.toFixed(1)},${(y + radius).toFixed(1)} V${BAR_BOTTOM} Z`;
	}

	// Eje de 0 a un tope redondo con 4 divisiones
	getScale(max_value: number): { top: number, ticks: number[] }
	{
		if (max_value <= 0)
		{
			return { top: 1, ticks: [0] };
		}

		const raw_step = max_value / 4;
		const power = Math.pow(10, Math.floor(Math.log10(raw_step)));
		const fraction = raw_step / power;
		const nice_fraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
		const step = nice_fraction * power;
		const top = Math.ceil(max_value / step) * step;
		const ticks: number[] = [];

		for (let value = 0; value <= top + step / 2; value += step)
		{
			ticks.push(value);
		}

		return { top, ticks };
	}

	getMonthLabel(month: string, is_long: boolean): string
	{
		const [year, month_number] = month.split('-').map(value => parseInt(value, 10));
		const date = new Date(year, month_number - 1, 1);

		return is_long
			? date.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
			: date.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '') + ' ' + ('' + year).substring(2);
	}

	formatCompact(value: number): string
	{
		const abs_value = Math.abs(value);

		if (abs_value >= 1000000)
		{
			return '$' + (value / 1000000).toFixed(abs_value >= 10000000 ? 0 : 1) + 'M';
		}

		if (abs_value >= 10000)
		{
			return '$' + Math.round(value / 1000) + 'K';
		}

		return '$' + Math.round(value).toLocaleString('es-MX');
	}

	formatMoney(value: number): string
	{
		return '$' + value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	}
}

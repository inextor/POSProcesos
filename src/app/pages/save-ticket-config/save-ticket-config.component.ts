import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { filter } from 'rxjs/operators';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Ticket } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';

@Component({
	selector: 'app-save-ticket-config',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		LoadingComponent,
	],
	templateUrl: './save-ticket-config.component.html',
	styleUrl: './save-ticket-config.component.css'
})
export class SaveTicketConfigComponent extends BaseComponent implements OnInit
{
	rest_ticket: RestSimple<Ticket> = this.rest.initRestSimple<Ticket>('ticket');
	ticket: Ticket = GetEmpty.ticket();

	//Ayuda para las variables del texto de venta a credito ({{...}}).
	//Va en TS y no en el HTML porque Angular interpretaria los {{ }} del
	//placeholder como interpolacion.
	credit_text_placeholder = 'Si no esta vacio y la orden tiene saldo pendiente se imprime antes del codigo de facturacion. Variables: {{CLIENT_NAME}} {{TOTAL}} {{BALANCE}} {{ORDER_ID}} {{DATETIME}}';
	credit_text_hint = 'Puedes usar {{CLIENT_NAME}}, {{TOTAL}}, {{BALANCE}} (saldo pendiente), {{ORDER_ID}} y {{DATETIME}} (ej. lunes, 9 de noviembre de 2026).';

	//Texto de pagare por defecto para el campo de venta a credito.
	//Lleva variables {{...}} para que el usuario no tenga que escribirlas.
	default_credit_sale_text = 'A través de este pagaré yo {{CLIENT_NAME}}, me comprometo a pagar incondicionalmente la cantidad de {{TOTAL}} de la venta con el folio No. {{ORDER_ID}} a la orden de . Dicha cantidad será pagada el día ______ de _________ del ______, de la forma en la que lo solicite el beneficiario de este documento, y en caso de que no se realice tal precisión, en el domicilio del suscriptor. , a {{DATETIME}}';

	//Ayuda para los encabezados y pies por tipo de ticket. Va en TS y no
	//en el HTML porque Angular interpretaria los {{ }} del placeholder
	//como interpolacion.
	branding_hint = 'Vacío = no se imprime nada en ese tipo. {{original}} = usa el encabezado o pie de venta de arriba (puede combinarse con lo demás). En Corte de caja también puedes usar {{detalle_ventas}} para imprimir el detalle de artículos vendidos donde aparezca, {{detalle_categorias}} para el detalle por categoría y {{STORE_NAME}} para la sucursal del usuario que hizo el corte. Cualquier otro texto se imprime solo en ese tipo, tal cual (no se resuelven otras variables).';

	//Un par de campos por tipo de ticket. Las claves son keyof Ticket para
	//que el binding [(ngModel)]="ticket[field.header]" pase strictTemplates.
	branding_fields: { label: string; header: keyof Ticket; footer: keyof Ticket }[] = [
		{ label: 'Cotización', header: 'quote_header', footer: 'quote_footer' },
		{ label: 'Envío', header: 'shipping_header', footer: 'shipping_footer' },
		{ label: 'Inventario', header: 'stock_header', footer: 'stock_footer' },
		{ label: 'Orden de compra', header: 'purchase_header', footer: 'purchase_footer' },
		{ label: 'Corte de caja', header: 'cash_close_header', footer: 'cash_close_footer' },
		{ label: 'Gasto', header: 'expense_header', footer: 'expense_footer' },
		{ label: 'Retiro', header: 'withdrawal_header', footer: 'withdrawal_footer' },
		{ label: 'Devolución', header: 'return_header', footer: 'return_footer' },
		{ label: 'Abono', header: 'payment_header', footer: 'payment_footer' },
	];

	display_options = [
		{ value: 'NEVER', label: 'Nunca' },
		{ value: 'ALWAYS', label: 'Siempre' },
		{ value: 'ONLY_IF_HAS_PRICE', label: 'Solo si tiene precio' },
		{ value: 'ONLY_IF_PRESENT', label: 'Solo si esta presente' }
	];

	name_display_options = [
		{ value: 'TRUNCATED', label: 'Truncado' },
		{ value: 'FULL', label: 'Completo' }
	];

	@ViewChild('resizeCanvas') resizeCanvas!: ElementRef<HTMLCanvasElement>;

	ngOnInit(): void
	{
		this.setTitle('Configuracion de Ticket');
		this.is_loading = true;

		this.subs.sink = this.route.paramMap.subscribe((params) =>
		{
			let ticket_id = params.has('id') ? parseInt(params.get('id') as string) : 0;

			if (ticket_id)
			{
				this.subs.sink = this.rest_ticket.get(ticket_id).subscribe
				({
					next: (response) =>
					{
						this.is_loading = false;
						this.ticket = response;
					},
					error: () =>
					{
						this.is_loading = false;
						this.showError('Error al cargar la configuracion');
					}
				});
			}
			else
			{
				this.is_loading = false;
			}
		});
	}

	save(): void
	{
		this.is_loading = true;

		if (!this.ticket.name)
		{
			this.showError('El nombre es requerido');
			this.is_loading = false;
			return;
		}

		let observable = this.ticket.id
			? this.rest_ticket.update(this.ticket)
			: this.rest_ticket.create(this.ticket);

		this.subs.sink = observable.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				this.ticket = response;
				this.showSuccess('Configuracion guardada correctamente');
			},
			error: (error) =>
			{
				this.is_loading = false;
				this.showError('Error al guardar: ' + error?.message);
			}
		});
	}

	useDefaultCreditText(): void
	{
		if ((this.ticket.credit_sale_text || '').trim())
		{
			this.subs.sink = this.confirmation.showConfirmAlert(this.ticket, 'Usar texto de pagaré', '¿Reemplazar el texto actual con el texto de pagaré por defecto?')
			.pipe(filter((result) => result.accepted))
			.subscribe(() =>
			{
				this.ticket.credit_sale_text = this.default_credit_sale_text;
			});
			return;
		}

		this.ticket.credit_sale_text = this.default_credit_sale_text;
	}

	onImageSelected(event: Event): void
	{
		let input = event.target as HTMLInputElement;
		if (!input.files || input.files.length === 0) return;

		let file = input.files[0];
		let reader = new FileReader();

		reader.onload = (e) =>
		{
			let img = new Image();
			img.onload = () =>
			{
				let canvas = this.resizeCanvas.nativeElement;
				let ctx = canvas.getContext('2d');
				if (!ctx) return;

				let targetWidth = this.ticket.image_width || 128;
				targetWidth = Math.ceil(targetWidth / 8) * 8;
				let scale = targetWidth / img.width;
				let targetHeight = Math.round(img.height * scale);

				targetHeight = Math.ceil(targetHeight / 8) * 8;

				canvas.width = targetWidth;
				canvas.height = targetHeight;

				ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

				let imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
				let data = imageData.data;
				for (let i = 0; i < data.length; i += 4)
				{
					let gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
					data[i] = gray;
					data[i + 1] = gray;
					data[i + 2] = gray;
				}
				ctx.putImageData(imageData, 0, 0);

				let base64 = canvas.toDataURL('image/png');
				let imageTag = `<Image width="${targetWidth}" height="${targetHeight}">${base64}</Image>`;
				let originalHeader = this.ticket.header || '';
				this.ticket.header = imageTag + '\n' + originalHeader;

				this.showSuccess('Imagen agregada al encabezado');
			};
			img.src = e.target?.result as string;
		};

		reader.readAsDataURL(file);
		input.value = '';
	}
}

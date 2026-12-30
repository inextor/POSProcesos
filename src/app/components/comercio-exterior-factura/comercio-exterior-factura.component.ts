import { Component, EventEmitter, Injector, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { buildComplementoPayload, buildMercancias, validateComercioExterior } from '../../classes/ComercioExterior';
import { ComercioExteriorData, ComercioExteriorMercancia, OrderInfo, SatCatalogoEntrada } from '../../modules/shared/Models';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { LoadingComponent } from '../loading/loading.component';

/**
 * Captura de los datos de Comercio Exterior para timbrar un CFDI de
 * Ingreso con Complemento de Comercio Exterior (CCE) desde una orden.
 *
 * El cliente manda todo: los selectores se alimentan de los JSON en
 * `SAT_CATALOGS/` (misma fuente que valida el backend) y los valores
 * fijos (A1, S01, 616) van bloqueados. No es una página con ruta: se
 * usa dentro del modal de facturación de `view-order`.
 */
@Component({
	selector: 'app-comercio-exterior-factura',
	standalone: true,
	imports: [CommonModule, FormsModule, LoadingComponent],
	templateUrl: './comercio-exterior-factura.component.html',
	styleUrl: './comercio-exterior-factura.component.css'
})
export class ComercioExteriorFacturaComponent extends BaseComponent implements OnChanges, OnInit
{
	@Input() order_info: OrderInfo | null = null;
	@Output() onFinish = new EventEmitter<boolean>();

	sat_serie: string = '';
	/** CP de expedicion: campo independiente del domicilio fiscal receptor, aunque en la practica coincidan. */
	lugar_de_expedicion: string = '';
	folio: string = '';
	fecha: string = '';
	email: string = '';

	incoterm_array: SatCatalogoEntrada[] = [];
	pais_array: SatCatalogoEntrada[] = [];
	estado_array: SatCatalogoEntrada[] = [];
	estado_filtrado_array: SatCatalogoEntrada[] = [];
	unidad_aduana_array: SatCatalogoEntrada[] = [];
	fraccion_sugerencias_map: Record<number, SatCatalogoEntrada[]> = {};

	mostrar_destinatario: boolean = false;
	tipo_cambio_loading: boolean = false;

	comercio_exterior: ComercioExteriorData = this.getEmptyComercioExterior();
	/** Texto libre por mercancía; al guardar se manda como un solo elemento de `descripciones_especificas`. */
	descripcion_map: Record<string, string> = {};

	constructor(injector: Injector)
	{
		super(injector);
	}

	getEmptyComercioExterior(): ComercioExteriorData
	{
		return {
			clave_de_pedimento: 'A1',
			certificado_origen: 0,
			incoterm: '',
			tipo_cambio: null,
			tipo_cambio_usd: null,
			total_usd: null,
			uso_cfdi: 'S01',
			residencia_fiscal: '',
			num_reg_id_trib: '',
			regimen_fiscal_receptor: '616',
			domicilio_fiscal_receptor: '',
			receptor_calle: '',
			receptor_estado: '',
			receptor_pais: '',
			receptor_codigo_postal: '',
			destinatario: {},
			mercancias: []
		};
	}

	ngOnInit(): void
	{
		this.subs.sink = forkJoin({
			incoterm_array: this.rest.getSatCatalogo('c_incoterm').pipe(catchError(() => of([] as SatCatalogoEntrada[]))),
			pais_array: this.rest.getSatCatalogo('c_pais').pipe(catchError(() => of([] as SatCatalogoEntrada[]))),
			estado_array: this.rest.getSatCatalogo('c_estado').pipe(catchError(() => of([] as SatCatalogoEntrada[]))),
			unidad_aduana_array: this.rest.getSatCatalogo('c_unidad_aduana').pipe(catchError(() => of([] as SatCatalogoEntrada[])))
		}).subscribe({
			next: (response) =>
			{
				this.incoterm_array = response.incoterm_array || [];
				this.pais_array = response.pais_array || [];
				this.estado_array = response.estado_array || [];
				this.unidad_aduana_array = response.unidad_aduana_array || [];
				this.updateEstadoFiltradoArray();
			},
			error: () =>
			{
				this.incoterm_array = [];
				this.pais_array = [];
				this.estado_array = [];
				this.unidad_aduana_array = [];
			}
		});
	}

	updateEstadoFiltradoArray(): void
	{
		let pais = this.comercio_exterior.receptor_pais;
		if (!pais)
		{
			this.estado_filtrado_array = this.estado_array;
			return;
		}
		this.estado_filtrado_array = this.estado_array.filter((entrada) => !entrada.pais || entrada.pais == pais);
	}

	onPaisChange(): void
	{
		this.comercio_exterior.receptor_estado = '';
		this.comercio_exterior.residencia_fiscal = this.comercio_exterior.receptor_pais;
		this.updateEstadoFiltradoArray();
	}

	buscarFraccion(mercancia: ComercioExteriorMercancia): void
	{
		let texto = (mercancia.fraccion_arancelaria || '').trim();
		let indice = this.comercio_exterior.mercancias.indexOf(mercancia);

		if (texto.length < 2)
		{
			this.fraccion_sugerencias_map[indice] = [];
			return;
		}

		this.subs.sink = this.rest.buscarSatCatalogo('c_fraccion_arancelaria', texto)
		.subscribe({
			next: (respuesta) => this.fraccion_sugerencias_map[indice] = respuesta?.resultados || [],
			error: () => this.fraccion_sugerencias_map[indice] = []
		});
	}

	getCantidadVenta(mercancia: ComercioExteriorMercancia): number
	{
		let item_info = (this.order_info?.items || []).find((i) => i.order_item?.id == mercancia.order_item_id);
		return item_info?.order_item?.qty ?? 0;
	}

	// Unidad aduana 01 es KILO: si hay peso por unidad, la cantidad
	// aduana es la cantidad vendida por ese peso. Sin peso se captura
	// directo en el campo de cantidad.
	onPesoChange(mercancia: ComercioExteriorMercancia): void
	{
		if (mercancia.unidad_aduana == '01' && mercancia.peso_unitario_kg != null && mercancia.peso_unitario_kg > 0)
			mercancia.cantidad_aduana = Math.round(this.getCantidadVenta(mercancia) * mercancia.peso_unitario_kg * 1000) / 1000;

		this.recalcularValorUnitarioAduana(mercancia);
	}

	// CCE169: ValorDolares debe ser CantidadAduana x ValorUnitarioAduana,
	// y el ValorDolares es el importe del renglon (no se toca). El valor
	// unitario aduana se deriva a 6 decimales cuando cambia la cantidad;
	// el backend lo vuelve a derivar igual al timbrar.
	recalcularValorUnitarioAduana(mercancia: ComercioExteriorMercancia): void
	{
		if (mercancia.cantidad_aduana != null && mercancia.cantidad_aduana > 0 && mercancia.valor_dolares != null)
			mercancia.valor_unitario_aduana = Math.round((mercancia.valor_dolares / mercancia.cantidad_aduana) * 1000000) / 1000000;
	}

	ngOnChanges(_changes: SimpleChanges): void
	{
		if (!this.order_info?.order)
			return;

		this.comercio_exterior = this.getEmptyComercioExterior();
		this.comercio_exterior.mercancias = buildMercancias(this.order_info);
		this.descripcion_map = {};
		this.fraccion_sugerencias_map = {};
		this.mostrar_destinatario = false;

		// Precarga del total en dolares con la suma de las mercancias
		// ya precargadas desde la orden; se puede corregir en pantalla.
		this.comercio_exterior.total_usd = Math.round(this.comercio_exterior.mercancias.reduce((suma, mercancia) => suma + Number(mercancia.valor_dolares || 0), 0) * 100) / 100 || null;

		if (this.order_info.order.sat_exchange_rate)
		{
			this.comercio_exterior.tipo_cambio = this.order_info.order.sat_exchange_rate;
			this.comercio_exterior.tipo_cambio_usd = this.order_info.order.sat_exchange_rate;
		}

		this.lugar_de_expedicion = this.order_info.order.sat_codigo_postal || '';
		this.sat_serie = this.order_info.order.sat_serie || '';
		this.email = this.order_info.order.sat_receptor_email || '';
		this.comercio_exterior.receptor_razon_social = this.order_info.order.sat_razon_social || '';
		// Uso CFDI bloqueado en S01 aunque la orden traiga otro.
		this.comercio_exterior.uso_cfdi = 'S01';
		this.updateEstadoFiltradoArray();
	}

	/** Trae el FIX del DOF y lo pone en Tipo de Cambio y Tipo de Cambio USD. */
	actualizarTipoCambioDof(): void
	{
		this.tipo_cambio_loading = true;

		this.subs.sink = this.rest.getTipoCambioDof()
		.subscribe({
			next: (response) =>
			{
				this.tipo_cambio_loading = false;
				this.comercio_exterior.tipo_cambio = response.tipo_cambio;
				this.comercio_exterior.tipo_cambio_usd = response.tipo_cambio;
				this.showSuccess(`Tipo de cambio DOF: ${response.tipo_cambio} (publicado ${response.fecha_publicacion})`);
			},
			error: (error) =>
			{
				this.tipo_cambio_loading = false;
				this.showError(error);
			}
		});
	}

	cancel()
	{
		this.onFinish.emit(false);
	}

	save(evt: Event)
	{
		evt.preventDefault();
		evt.stopPropagation();

		if (!this.order_info?.order?.id)
		{
			this.showError('Se requiere order_id');
			return;
		}

		if (!this.mostrar_destinatario)
			this.comercio_exterior.destinatario = undefined;

		this.comercio_exterior.mercancias.forEach((mercancia) =>
		{
			let descripcion = (this.descripcion_map[mercancia.no_identificacion] || '').trim();
			mercancia.descripciones_especificas = descripcion ? [descripcion] : undefined;
		});

		let error = validateComercioExterior(this.comercio_exterior, this.order_info);

		if (error)
		{
			this.showError(error);
			return;
		}

		let payload = buildComplementoPayload
		(
			this.order_info.order.id,
			{
				sat_serie: this.sat_serie,
				lugar_de_expedicion: this.lugar_de_expedicion,
				folio: this.folio,
				fecha: this.fecha,
				email: this.email
			},
			this.comercio_exterior
		);

		this.showWarning('Timbrando comercio exterior por favor espere');
		this.is_loading = true;

		// Reintentar tras un error es seguro: el backend reutiliza la
		// sat_factura y la transacción de la orden.
		this.subs.sink = this.rest.facturarComercioExterior(payload)
		.subscribe
		({
			error: (error) =>
			{
				this.is_loading = false;
				this.showError(error);
			},
			next: (response) =>
			{
				this.is_loading = false;
				this.onFinish.emit(true);
				this.showSuccess(`Se timbró el comercio exterior correctamente. UUID: ${response.uuid}`);
			}
		});
	}
}

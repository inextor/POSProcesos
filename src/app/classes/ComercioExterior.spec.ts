import { ComercioExteriorData, OrderInfo } from '../modules/shared/Models';
import { buildComplementoPayload, buildMercancias, getNoIdentificacion, validateComercioExterior } from './ComercioExterior';

function orderInfo(items:any[]):OrderInfo
{
	return {
		order: { id: 123, status: 'CLOSED', total: 100 },
		items
	} as unknown as OrderInfo;
}

function item(code:string|null, item_id:number, qty:number = 1):any
{
	return {
		item: { id: item_id, code, name: 'Producto' },
		order_item: { id: item_id * 10, item_id, qty, status: 'ACTIVE', unitary_price: 10, total: qty * 10 }
	};
}

function validData(mercancias:any[]):ComercioExteriorData
{
	return {
		clave_de_pedimento: 'A1',
		certificado_origen: 0,
		incoterm: 'DAP',
		tipo_cambio: 17.3838,
		tipo_cambio_usd: 20.6068,
		total_usd: 887.04,
		uso_cfdi: 'S01',
		residencia_fiscal: 'USA',
		num_reg_id_trib: '880324297',
		regimen_fiscal_receptor: '616',
		domicilio_fiscal_receptor: '94472',
		receptor_calle: 'AVE JOHN F. KENNEDY',
		receptor_estado: 'CA',
		receptor_pais: 'USA',
		receptor_codigo_postal: '92677',
		mercancias
	};
}

function mercancia(order_item_id:number, extra:any = {}):any
{
	return { order_item_id, no_identificacion: `Producto_${order_item_id}`, fraccion_arancelaria: '3926909999', unidad_aduana: '01', cantidad_aduana: 1, valor_unitario_aduana: 887.04, valor_dolares: 887.04, ...extra };
}

describe('ComercioExterior helpers', () =>
{
	it('amarra la mercancia al renglon con Producto_<order_item_id>', () =>
	{
		expect(getNoIdentificacion(item('SKU-1', 5))).toBe('Producto_50');
		expect(getNoIdentificacion(item(null, 5))).toBe('Producto_50');
	});

	it('crea una mercancía por renglon con la cantidad de la orden', () =>
	{
		let mercancias = buildMercancias(orderInfo([item('A', 1, 2), item(null, 5, 3)]));

		expect(mercancias.length).toBe(2);
		expect(mercancias[0].order_item_id).toBe(10);
		expect(mercancias[0].no_identificacion).toBe('Producto_10');
		expect(mercancias[0].cantidad_aduana).toBe(2);
		expect(mercancias[1].order_item_id).toBe(50);
		expect(mercancias[0].valor_unitario_aduana).toBe(10);
		expect(mercancias[0].valor_dolares).toBe(20);
		expect(mercancias[1].valor_dolares).toBe(30);
	});

	it('reporta el primer campo faltante con el texto del backend', () =>
	{
		let data = validData([mercancia(50)]);
		data.incoterm = '';

		expect(validateComercioExterior(data)).toBe('Se requiere comercio_exterior.incoterm');
	});

	it('detecta la mercancía faltante de un renglon de la orden', () =>
	{
		let info = orderInfo([item(null, 5), item(null, 9)]);
		let data = validData([mercancia(50)]);

		expect(validateComercioExterior(data, info)).toBe('Falta la mercancia de comercio exterior para el renglon: 90');
	});

	it('detecta el campo faltante de una mercancía', () =>
	{
		let data = validData([mercancia(50, { fraccion_arancelaria: '' })]);

		expect(validateComercioExterior(data)).toBe('La mercancia Producto_50 requiere fraccion_arancelaria');
	});

	it('rechaza fraccion con formato invalido', () =>
	{
		let data = validData([mercancia(50, { fraccion_arancelaria: 'ABC' })]);

		expect(validateComercioExterior(data)).toBe('La mercancia Producto_50 tiene fraccion_arancelaria con formato invalido: ABC');
	});

	it('exige folio solo cuando certificado_origen es 1', () =>
	{
		let data = validData([mercancia(50)]);
		data.certificado_origen = 1;

		expect(validateComercioExterior(data)).toBe('Se requiere comercio_exterior.num_certificado_origen cuando certificado_origen es 1');
	});

	it('acepta el ejemplo completo de la documentación', () =>
	{
		let data = validData([mercancia(50)]);

		expect(validateComercioExterior(data, orderInfo([item(null, 5)]))).toBeNull();
	});

	it('acepta valor_dolares capturado tal cual, sin exigir igualdad con cantidad por valor unitario', () =>
	{
		let data = validData([mercancia(50, { cantidad_aduana: 8071.2, valor_unitario_aduana: 6.67, valor_dolares: 53808 })]);

		expect(validateComercioExterior(data, orderInfo([item(null, 5)]))).toBeNull();
	});

	it('arma el payload sin opcionales vacíos, sin transitorios y sin payment_id/transaccion', () =>
	{
		let data = validData([mercancia(50, { peso_unitario_kg: 2.5 })]);
		let payload:any = buildComplementoPayload(123, { variante: 'ejemplo', sat_serie: '', email: 'a@b.com' }, data);

		expect(payload.order_id).toBe(123);
		expect(payload.variante).toBe('ejemplo');
		expect(payload.email).toBe('a@b.com');
		expect(payload.sat_serie).toBeUndefined();
		expect(payload.lugar_de_expedicion).toBeUndefined();
		expect(payload.payment_id).toBeUndefined();
		expect(payload.transaccion).toBeUndefined();
		expect(payload.comercio_exterior.receptor_rfc).toBeUndefined();
		expect(payload.comercio_exterior.numero_exportador_confiable).toBeUndefined();
		expect(payload.comercio_exterior.mercancias[0].peso_unitario_kg).toBeUndefined();
		expect(payload.comercio_exterior.mercancias[0].order_item_id).toBe(50);
	});
});

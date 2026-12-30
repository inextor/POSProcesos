import { ComercioExteriorData, ComercioExteriorMercancia, ComplementoComercioExteriorRequest, OrderInfo, OrderItemInfo } from '../modules/shared/Models';

/**
 * Helpers puros para armar y validar el payload de
 * `complemento_pago_comercio_exterior.php` (CFDI de Ingreso con
 * Complemento de Comercio Exterior).
 *
 * El cliente manda todo: el backend no pone defaults de negocio, solo
 * valida los valores fijos (A1, S01, 616) y los catalogos SAT_CATALOGS.
 * La validación de aquí usa los mismos mensajes para fallar antes de
 * llamar al endpoint.
 */

/** Llave por renglon que amarra la mercancia con el concepto: `Producto_<order_item_id>`. */
export function getNoIdentificacion(item_info:OrderItemInfo):string
{
	let order_item_id = item_info.order_item?.id;
	return `Producto_${order_item_id}`;
}

/**
 * Una mercancía por cada renglon facturable de la orden. El backend
 * rechaza la llamada si falta alguna o si una se reusa en dos
 * renglones. Solo se precarga `cantidad_aduana` con la cantidad
 * vendida; fracción, unidad y valores en USD se capturan.
 */
export function buildMercancias(order_info:OrderInfo):ComercioExteriorMercancia[]
{
	return (order_info?.items || [])
	.filter((item_info)=> item_info?.order_item && item_info.order_item.status != 'DELETED' && item_info.order_item.is_free_of_charge != 'YES')
	.map((item_info)=>
	{
		let cantidad_venta = Number(item_info.order_item.qty ?? 0);
		let precio_unitario = Number(item_info.order_item.unitary_price ?? 0);
		// Precarga desde la orden: valor en dolares del renglon y valor
		// unitario aduana salen del importe del concepto, igual que en
		// el XML real (ValorDolares = Cantidad x ValorUnitario). Si la
		// unidad aduana termina en kilos, el peso por unidad recalcula
		// la cantidad y el total se vuelve a derivar en pantalla.
		let valor_dolares = precio_unitario > 0
			? Math.round(cantidad_venta * precio_unitario * 100) / 100
			: (item_info.order_item.total != null ? Number(item_info.order_item.total) : null);

		return {
			order_item_id: item_info.order_item.id,
			no_identificacion: getNoIdentificacion(item_info),
			fraccion_arancelaria: '',
			unidad_aduana: '',
			cantidad_aduana: item_info.order_item.qty ?? null,
			valor_unitario_aduana: precio_unitario > 0 ? precio_unitario : null,
			valor_dolares: valor_dolares
		} as ComercioExteriorMercancia;
	});
}

function isEmpty(value:any):boolean
{
	return value === null || value === undefined || value === '';
}

/**
 * Devuelve el primer error con el mismo texto que responde el backend,
 * o `null` si el bloque está completo.
 */
export function validateComercioExterior(data:ComercioExteriorData, order_info?:OrderInfo):string | null
{
	if( !data )
		return 'Se requiere comercio_exterior';

	let required:Array<keyof ComercioExteriorData> =
	[
		'clave_de_pedimento','certificado_origen','incoterm','tipo_cambio','tipo_cambio_usd','total_usd',
		'residencia_fiscal','num_reg_id_trib','regimen_fiscal_receptor','domicilio_fiscal_receptor',
		'receptor_calle','receptor_estado','receptor_pais','receptor_codigo_postal'
	];

	for(let field of required)
	{
		if( isEmpty(data[field]) )
			return `Se requiere comercio_exterior.${field}`;
	}

	if( data.clave_de_pedimento !== 'A1' )
		return 'comercio_exterior.clave_de_pedimento debe ser A1';

	if( data.regimen_fiscal_receptor !== '616' )
		return 'comercio_exterior.regimen_fiscal_receptor debe ser 616';

	if( !isEmpty(data.uso_cfdi) && data.uso_cfdi !== 'S01' )
		return 'El uso CFDI de comercio exterior debe ser S01';

	if( Number(data.certificado_origen) === 1 && isEmpty(data.num_certificado_origen) )
		return 'Se requiere comercio_exterior.num_certificado_origen cuando certificado_origen es 1';

	if( !data.mercancias || data.mercancias.length == 0 )
		return 'Se requiere comercio_exterior.mercancias';

	if( order_info )
	{
		let expected = buildMercancias(order_info);

		for(let mercancia_esperada of expected)
		{
			if( !data.mercancias.some((m)=>m.order_item_id == mercancia_esperada.order_item_id) )
				return `Falta la mercancia de comercio exterior para el renglon: ${mercancia_esperada.order_item_id}`;
		}
	}

	let mercancia_required:Array<keyof ComercioExteriorMercancia> =
	[
		'fraccion_arancelaria','unidad_aduana',
		'cantidad_aduana','valor_unitario_aduana','valor_dolares'
	];

	for(let mercancia of data.mercancias)
	{
		if( isEmpty(mercancia.order_item_id) )
			return `La mercancia ${mercancia.no_identificacion || ''} requiere order_item_id`;

		for(let field of mercancia_required)
		{
			if( isEmpty(mercancia[field]) )
				return `La mercancia ${mercancia.no_identificacion || ''} requiere ${field}`;
		}

		if( !/^[0-9]{8,10}$/.test(String(mercancia.fraccion_arancelaria)) )
			return `La mercancia ${mercancia.no_identificacion || ''} tiene fraccion_arancelaria con formato invalido: ${mercancia.fraccion_arancelaria}`;

		// Sin validacion de igualdad cantidad x valor unitario contra
		// valor_dolares: con los redondeos reales de aduana (valor
		// unitario a 6 decimales, valor dolares a 4) el producto casi
		// nunca cuadra al centavo. El precálculo de pantalla solo
		// ayuda a capturar; lo capturado se manda tal cual llegue y
		// quien valida al final es Sicofi/SAT.
	}

	return null;
}

/**
 * Arma la petición final: omite los opcionales vacíos, quita los
 * transitorios de pantalla (`peso_unitario_kg`) y nunca manda
 * `payment_id` ni `transaccion`.
 */
export function buildComplementoPayload
(
	order_id:number,
	root:{ variante?:'ejemplo'|'esquema'; sat_serie?:string; lugar_de_expedicion?:string; folio?:string; fecha?:string; email?:string },
	data:ComercioExteriorData
):ComplementoComercioExteriorRequest
{
	let comercio_exterior:any = { ...data };

	let optional =
	[
		'num_certificado_origen','observaciones',
		'receptor_rfc','receptor_razon_social','uso_cfdi','receptor_numero_exterior',
		'receptor_numero_interior','receptor_colonia','receptor_municipio','receptor_localidad',
		'receptor_referencia'
	];

	for(let field of optional)
	{
		if( isEmpty(comercio_exterior[field]) )
			delete comercio_exterior[field];
	}

	if( Number(comercio_exterior.certificado_origen) !== 1 )
		delete comercio_exterior.num_certificado_origen;

	if( !comercio_exterior.destinatario || isEmpty(comercio_exterior.destinatario.calle) )
		delete comercio_exterior.destinatario;

	comercio_exterior.mercancias = (data.mercancias || []).map((m)=>
	{
		let mercancia:any = { ...m };
		delete mercancia.peso_unitario_kg;

		if( !mercancia.descripciones_especificas || mercancia.descripciones_especificas.length == 0 )
			delete mercancia.descripciones_especificas;

		return mercancia as ComercioExteriorMercancia;
	});

	let payload:ComplementoComercioExteriorRequest =
	{
		order_id,
		comercio_exterior: comercio_exterior as ComercioExteriorData
	};

	if( root?.variante )
		payload.variante = root.variante;
	if( !isEmpty(root?.sat_serie) )
		payload.sat_serie = root.sat_serie;
	if( !isEmpty(root?.lugar_de_expedicion) )
		payload.lugar_de_expedicion = root.lugar_de_expedicion;
	if( !isEmpty(root?.folio) )
		payload.folio = root.folio;
	if( !isEmpty(root?.fecha) )
		payload.fecha = root.fecha;
	if( !isEmpty(root?.email) )
		payload.email = root.email;

	return payload;
}

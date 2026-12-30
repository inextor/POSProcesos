import { Address, Answer, Attachment, Bank_Account, Bank_Movement_Bill, Batch_Record, Bill, Cash_Close, Cash_Count, Bank_Movement, Bank_Movement_Order, Category, Consignment_Received, Consignment_Received_Item, Consignment_Received_Item_Batch, Consignment_Delivered, Consignment_Delivered_Item, Consignment_Delivered_Item_Batch, Currency_Rate, Delivery_Assignment, File_Type, Form, Fund, Item, Item_Attribute, Item_Exception, Item_Option, Item_Option_Value, Offer, Order, Order_Attachment, Order_Item, Order_Item_Batch, Order_Item_Exception, Order_Item_Response, Order_Item_Serial, Order_Offer, Order_Response, Payment, Period, Price, Price_List, Price_Log, Price_Type, Process, Production, Production_Area, Purchase, Purchase_Detail, Question, Requisition, Requisition_Item, Reservation, Reservation_Item, Reservation_Item_Serial, Response, Return_Assignment, Returned_Item, Returns, Sat_Factura, Serial, Serial_Image, Shipping, Shipping_Item, Stock_Record, Store, Subscription, Table, Task, Transfer, Transformation, Transformation_Input, Transformation_Output, Storage, User, User_Storage, Withdrawal } from "./RestModels";

interface CSerial extends Serial
{
	store_name?:string;
}
export interface SearchTerm
{
	term: string;
	position: number;
	item_id: number;
}
export interface SerialInfo
{
	serial:CSerial;
	images:Serial_Image[];
	order_item_serial?:Order_Item_Serial;
	selected: boolean; //Just a help variable used in lists
}

export interface SubscriptionInfo
{
	subscription:Subscription;
	customer:User | null;
	item:Item | null;
	category:Category | null;
	store:Store | null;
	last_order:Order | null;
	last_payment:Payment | null;
	assigned_by_user:User | null;
}

export interface OrderItemInfo extends ItemInfo
{
	order_item:Order_Item; //Obligatorio
	created:Date;
	//serials:SerialInfo[];
	batches?:Order_Item_Batch[];
	order_item_exceptions: Order_Item_Exception[];
	serials_string:string;
	commanda_type_id:number | null;
	draw_separator?:boolean;//Not in backend
	category_zero: number | null;
	form?:Form | null;
	responses?:OrderItemResponseInfo[];
}

export interface OrderItemStructureInfo extends OrderItemInfo
{
	childs:OrderItemInfo[];
	total_options:number;
	total_cost:number;
}

export interface OrderInfo
{
	period?: Period;
	id?:number; //en offline
	order: Order; //Obligatorio
	items: OrderItemInfo[]; //Obligatorio
//	structured_items: OrderItemStructureInfo[]; //Obligatorio
//	resume_of_items?: OrderItemStructureInfo[];
	client: User | null;
	cashier: User | null;
	delivery_user: User | null;
	agent?: User | null;
	price_type: Price_Type;
	store: Store;
	purchase: Purchase | null;
	offers:Offer[];
	order_offers?:Order_Offer[];
	sat_factura?:Sat_Factura | null;
	payment_facturas?:Sat_Factura[];
	responses?:OrderResponseInfo[];
	attachments?:OrderAttachmentInfo[];
	returns_total?:number; //Suma de las devoluciones/cancelaciones de la orden
}

export interface StructuredOrderInfo extends OrderInfo
{
	structured_items: OrderItemStructureInfo[]; //Obligatorio
}

export interface ProductionInfo
{
	user: User;
	production:Production;
	production_area: Production_Area | null;
	item:Item;
	category:Category | null;
}

export interface RequisitionItemInfo
{
	requisition_item:Requisition_Item;
	item: Item;
	category:Category | null;
}

export interface RequisitionInfo
{
	requisition:Requisition;
	items:RequisitionItemInfo[];
	required_by_store:Store;
	requested_to_store:Store|null;
	user:User;
	shipping:Shipping | null;
}


export interface SerialItemInfo
{
	serial_info:SerialInfo;
	item_info:ItemInfo;
}

export interface TaskInfo
{
	proccess	: Process;
	task		: Task;
	category	: Category | null;
	item		: Item | null;
	Order		: Order | null;
	OrderItem	: Order_Item | null;
	requisition	: Requisition | null;
	in_charge	: User | null;

}

export interface ShippingItemInfo
{
	item: Item;
	shipping_item:Shipping_Item;
	category:Category | null;
	available?:number;
}

export interface ShippingInfo
{
	shipping:Partial<Shipping>;
	items:Partial<ShippingItemInfo>[];
	purchase?:Purchase;
}
export interface SocketMessage
{
	type:string;
	store_id:number;
	order_id?:number;
	message?:string;
	id?:string | number;
}

export interface ReservationItemSerialInfo
{
	reservation_item_serial:Reservation_Item_Serial;
	serial:Serial;
}

export interface DeliveryAssignmentInfo
{
	delivery_assignment:Delivery_Assignment;
	user:User;
}

export interface ReturnAssignmentInfo
{
	return_assignment:Return_Assignment;
	user:User;
}

export interface ItemOptionValueInfo
{
	item_option_value: Item_Option_Value;
	item:Item;
	category?:Category;
}
export interface ItemOptionInfo
{
	item_option:Item_Option;
	values:ItemOptionValueInfo[];
}

export interface ItemInfo
{
	item:Item;
	category:Category | null;
	//product?:Product; //Category
	item_options:ItemOptionInfo[];
	attributes?:Item_Attribute[];
	price?:Price;
	prices:Price[];
	records:Stock_Record[];
	stock_record?:Stock_Record;
	options:ItemOptionInfo[];
	exceptions:Item_Exception[];
	exception_stock_items?:Item[];
	display_category?:boolean;
	serials:SerialInfo[];
}

//export interface ItemInfo
//{
//	item:Item;
//	category:Category | null;
//	category_zero: number;
//	//product?:Product; //Category
//	//item_options?:ItemOptionInfo[];
//	//attributes?:Item_Attribute[];
//
//	price:Price | undefined;
//	prices:Price[];
//	//records:Stock_Record[];
//	//stock_record:Stock_Record;
//	options:ItemOptionInfo[];
//	exceptions:Item_Exception[];
//	display_category?:boolean;
//	//serials:SerialInfo[];
//}

export interface ItemStockInfo extends ItemInfo
{
	total:number;
}

export interface ReservationItemInfo
{
	reservation_item:Reservation_Item;
	category:Category | null;
	item:Item;
	serial_item:Item;
	serials:ReservationItemSerialInfo[];
	return_assignments:ReturnAssignmentInfo[];
	delivery_assignments:DeliveryAssignmentInfo[];
}

//
export interface ExtendedReservation extends Reservation
{
	_end:string;
	_to_schedule:number;
	_to_schedule_delivery :number;
	_to_schedule_return:number;

	_to_be_returned:number | null;
	_to_be_delivered:number|null;

	_to_assign:number|null
	_return_assignments:number|null
	_delivery_assignments:number|null;

	_count_items:number; //Numbero de articulos en reserva actualmente, En caso de que modificaron los articulos este valor se actualizara
	_total_qty:number; //De esos articualos, cuantos de reservaron, En caso de que modificaron los articulos este valor se actualizara
	//Ej, si rentaron Solo 10 baños, _count_ items = 1 y _total_qty_ = 10
	//Si rentaron 10 baños y 10 cajas de papel, _count_ items = 2 y _total_qty_ = 20
	_timestamp_next_dispatch_after: Date | null;
	_timestamp_next_delivery:Date | null;
	_timestamp_next_return:Date | null;
}

export interface ReservationInfo
{
	client_user: User | null;
	reservation:ExtendedReservation;
	items:ReservationItemInfo[]
	user:User | null;
	address:Address | null;
}


export interface CashCountInfo
{
	currency_id: string;
	denomination: number | null;
	type: string;
	only_reference?: number;
	total_quantity: number;
	total_amount: number;
	total_cash_closes: number;
	first_date: string;
	last_date: string;
}

export interface CashierCountInfo
{
	user_id: number;
	user_name: string;
	currency_id: string;
	type: string;
	only_reference?: number;
	total_quantity: number;
	total_amount: number;
}

export interface MovementInfo
{
	bank_movement:Bank_Movement;
	bank_movement_orders:Bank_Movement_Order[];
	bank_movement_bills:BankMovementBillInfo[];
}

export interface TransferInfo
{
	transfer:Transfer;
	source_bank_account:Bank_Account;
	dest_bank_account:Bank_Account;
	bank_movements:Bank_Movement[];
}

export interface WithdrawalInfo
{
	withdrawal:Withdrawal;
	created_by_user:User | null;
	updated_by_user:User | null;
	store:Store | null;
	transfer:Transfer | null;
}

export interface PaymentInfo
{
	payment:Payment;
	movements:MovementInfo[];
	provider_advances?:ApplyProviderAdvancesRequest;
	paid_by_user?:User | null;
	created_by_user?:User | null;
	store?:Store | null;
	sat_factura?:Sat_Factura | null;
	order_sync_id?:string | null;
	offline_order_id?:number | null;
	comex_points?:number;
	comex_puntos?:number;
	comex_codigo_autorizacion?:string;
}

export interface ReturnItemInfo
{
	returned_item:Returned_Item;
	item:Item;
	category:Category | null;
}

export interface ReturnsInfo
{
	applied_to_order_amount?:number; //Lo que se desconto de la deuda de la misma orden
	returns:Returns;
	items:ReturnItemInfo[];
	cashier_user:User;
	client_user:User | null;
	store:Store;
}

export interface CashCloseInfo
{
	cash_close: Cash_Close;
	cash_counts: Cash_Count[];
	user?:User | null;
	funds:Fund[];
	store?:Store | null;
	payments:Payment[];
	withdrawals:Withdrawal[];
	orders?:Order[];
	item_sales:Record<string,any>[];
	category_sales:Record<string,any>[];
	movements:Bank_Movement[];
	currency_rates:Currency_Rate[];
}

export interface AnswerInfo
{
	question:Question;
	answer:Answer;
}

export interface ResponseInfo
{
	response:Response;
	form:Form;
	answers:AnswerInfo[];
	user:User | null;
}

export interface OrderResponseInfo
{
	order_response:Order_Response;
	response:Response;
	form:Form | null;
	answers:AnswerInfo[];
	show_answers?:boolean;
}

export interface OrderItemResponseInfo
{
	order_item_response:Order_Item_Response;
	order_item?:Order_Item;
	response:Response;
	form:Form | null;
	answers:AnswerInfo[];
	serial:Serial | null;
}

export interface OrderAttachmentInfo
{
	order_attachment:Order_Attachment;
	attachment:Attachment | null;
	file_type?:File_Type | null;
}

export interface FacturacionRequest
{
	facturacion_code:string;
	domicilio_fiscal:string;
	regimen_fiscal:string;
	regimen_capital:string;
	forma_de_pago?:string;
	rfc:string;
	razon_social:string;
	email:string;
	uso_cfdi:string;
	note:string;
	version:'4.0' | '3.0';
	lugar_de_expedicion:string;
	apply_rounding_discount_adjustment?:boolean;
}

export interface ReenviarFacturaRequest
{
	email:string;
	name:string;
	order_id:number;
}

export interface ProviderAdvance
{
	bank_movement_id: number;
	payment_id: number;
	provider_user_id: number;
	provider_name: string;
	bank_account_id: number | null;
	bank_account_name: string | null;
	currency_id: string;
	total: number;
	applied_amount: number;
	available_amount: number;
	transaction_type: string;
	reference: string | null;
	note: string | null;
	paid_date: string | null;
	created: string;
}

export interface ApplyProviderAdvancesRequest
{
	bill_ids: number[];
	advances: { bank_movement_id: number; amount: number }[];
}

/** Entrada de un catálogo SAT servido desde `SAT_CATALOGS/*.json`. */
export interface SatCatalogoEntrada
{
	clave:string;
	descripcion:string;
	/** Solo en `c_estado`: país al que pertenece el estado. */
	pais?:string;
}

export interface SatCatalogoBusquedaResponse
{
	catalogo:string;
	total:number;
	limit:number;
	offset:number;
	resultados:SatCatalogoEntrada[];
}

/** Destinatario distinto del comprador: mismo domicilio extranjero que el receptor. Sin CURP, usa TAX ID. */
export interface ComercioExteriorDestinatario
{
	calle?:string;
	numero_exterior?:string;
	numero_interior?:string;
	colonia?:string;
	municipio?:string;
	localidad?:string;
	referencia?:string;
	estado?:string;
	pais?:string;
	codigo_postal?:string;
	num_reg_id_trib?:string;
	residencia_fiscal?:string;
}

/**
 * Una mercancía del Complemento de Comercio Exterior (CCE).
 * La llave que la amarra con el concepto es el renglón: el backend
 * emite concepto y mercancía con `Producto_<order_item_id>`.
 */
export interface ComercioExteriorMercancia
{
	order_item_id?:number | null;
	no_identificacion:string;
	fraccion_arancelaria:string;
	unidad_aduana:string;
	cantidad_aduana:number | null;
	valor_unitario_aduana:number | null;
	valor_dolares:number | null;
	descripciones_especificas?:string[];
	/** Transitorio de pantalla para convertir a kg; no se manda al backend. */
	peso_unitario_kg?:number | null;
}

/**
 * Bloque `comercio_exterior` del endpoint
 * `complemento_pago_comercio_exterior.php`. Estos datos no existen en la
 * base de datos: se capturan en pantalla. Sin default en el backend para
 * régimen fiscal, domicilio fiscal, tipo de cambio, total USD ni valores
 * de mercancías.
 */
export interface ComercioExteriorData
{
	clave_de_pedimento:string;
	certificado_origen:number | null;
	incoterm:string;
	tipo_cambio:number | null;
	tipo_cambio_usd:number | null;
	total_usd:number | null;
	num_certificado_origen?:string;
	observaciones?:string;
	destinatario?:ComercioExteriorDestinatario;
	residencia_fiscal:string;
	num_reg_id_trib:string;
	regimen_fiscal_receptor:string;
	domicilio_fiscal_receptor:string;
	receptor_calle:string;
	receptor_estado:string;
	receptor_pais:string;
	receptor_codigo_postal:string;
	receptor_rfc?:string;
	receptor_razon_social?:string;
	uso_cfdi?:string;
	receptor_numero_exterior?:string;
	receptor_numero_interior?:string;
	receptor_colonia?:string;
	receptor_municipio?:string;
	receptor_localidad?:string;
	receptor_referencia?:string;
	mercancias:ComercioExteriorMercancia[];
}

/**
 * Petición a `POST complemento_pago_comercio_exterior.php`.
 * No lleva `payment_id` ni `transaccion`: el backend reutiliza la
 * transacción de la `sat_factura` de la orden, así que reintentar la
 * misma llamada no duplica la factura.
 */
export interface ComplementoComercioExteriorRequest
{
	order_id:number;
	variante?:'ejemplo'|'esquema';
	sat_serie?:string;
	lugar_de_expedicion?:string;
	folio?:string;
	fecha?:string;
	email?:string;
	comercio_exterior:ComercioExteriorData;
}

export interface ComplementoComercioExteriorResponse
{
	success:boolean;
	order_id:number;
	sat_factura_id:number;
	uuid:string;
	variante:string;
}

/** Respuesta de `GET tipo_cambio_dof.php`: FIX del dolar publicado en el DOF. */
export interface TipoCambioDofResponse
{
	tipo_cambio:number;
	moneda:string;
	fecha:string;
	fecha_solicitada:string;
	fecha_publicacion:string;
	indicador:string;
	cod_tipo_indicador:number;
	fuente:string;
}

export interface BankMovementBillInfo
{
	bank_movement_bill?:Bank_Movement_Bill;
	bill?:Bill;
}

export interface BillBankMovementInfo
{
	bank_movement:Bank_Movement;
	bank_movement_bill?:BankMovementBillInfo;
}

export interface BillInfo
{
	bill:Bill;
	provider?:User | null;
	store?:Store | null;
	bank_account?:Bank_Account | null;
	invoice_attachment?:Attachment | null;
	receipt_attachment?:Attachment | null;
	pdf_attachment?:Attachment | null;
	invoice_file_type?:File_Type | null;
	bank_movements_info:BillBankMovementInfo[];
	paid_by_user?:User | null;
	approved_by_user?:User | null;
}

export interface AttachmentInfo
{
	attachment:Attachment;
	file_type?:File_Type;
}

export interface PurchaseDetailInfo
{
	purchase_detail:Purchase_Detail;
	item:Item;
	category:Category | null;
}

export interface PurchaseInfo
{
	purchase:Purchase;
	details:PurchaseDetailInfo[];
	bill:Partial<Bill>;
	shipping:Shipping | null;
	//shippings:Shipping[];
	bank_movements_info:any[];
}

export interface ItemMovement
{
	item_id:number,
	item_name:string,
	item_code:string|null,
	reference_price:number,
	category_id:number|null,
	total_received:number,
	total_requested:number,
	total_merma:number,
	total_sold:number,
	sold_amount:number,
	total_produced:number,
	not_received_qty?:number,
	received_percentage?:number,
	attendance_percent?:number
}

export interface StockCoverage
{
	item_id: number;
	item_name: string;
	item_code: string | null;
	category_id: number | null;
	reference_price: number;
	inv_fisico: number;
	requerido: number;
	inv_mas_pedido: number;
	total_sold: number;
	total_merma: number;
	venta_prom_diaria: number;
	porcentaje_pedido_inv: number;
}

export interface ItemPurchasePrice
{
	item_id: number;
	item_name: string;
	item_code: string | null;
	category_id: number | null;
	reference_price: number;
	purchased_qty: number;
	sold_qty: number;
	purchase_total: number;
	sold_total: number;
	average_price: number;
	sold_average_price: number;
	max_price: number;
	min_price: number;
	ganancia: number;
}

export interface ItemPurchaseCoverage
{
	item_id: number;
	item_name: string;
	item_code: string | null;
	category_id: number | null;
	reference_price: number;
	inv_fisico: number;
	purchased: number;
	inv_mas_pedido: number;
	total_sold: number;
	venta_prom_diaria: number;
	purchase_amount: number;
	sold_amount: number;
	difference: number;
	porcentaje_pedido_inv: number;
}

export interface TransformationInfo
{
	transformation: Transformation;
	provider_user: User | null;
	inputs: Transformation_Input[];
	outputs: Transformation_Output[];
}

export interface BatchRecordInfo
{
	batch_record: Batch_Record;
	item: Item;
	store: Store;
	user: User | null;
	category: Category | null;
}

export interface ConsignmentReceivedItemInfo
{
	consignment_received_item: Consignment_Received_Item;
	consignment_received_item_batches: Consignment_Received_Item_Batch[];
	item: Item;
	category: Category | null;
}

export interface ConsignmentReceivedInfo
{
	consignment_received: Consignment_Received;
	items: ConsignmentReceivedItemInfo[];
	provider: User | null;
	store: Store | null;
}

export interface ConsignmentDeliveredItemInfo
{
	consignment_delivered_item: Consignment_Delivered_Item;
	consignment_delivered_item_batches: Consignment_Delivered_Item_Batch[];
	item: Item;
	category: Category | null;
}

export interface ConsignmentDeliveredInfo
{
	consignment_delivered: Consignment_Delivered;
	items: ConsignmentDeliveredItemInfo[];
	seller: User | null;
	store: Store | null;
}

export interface ConsignmentReport
{
	received: Consignment_Received[];
	received_items: Consignment_Received_Item[];
	delivered: Consignment_Delivered[];
	delivered_items: Consignment_Delivered_Item[];
}

export interface PriceLogInfo
{
	user: User | null;
	price_log: Price_Log;
	item: Item;
	category: Category | null;
	price_type: Price_Type;
	price_list: Price_List;
}

export interface PriceResume
{
	category_id: number;
	price_list_id: number;
	min_price: number | null;
	max_price: number | null;
	price_count: number;
	price_avg: number | null;
}

export interface CategoryInfo
{
	category: Category;
	price_resume: PriceResume[];
}

export interface TableInfo
{
	table: Table;
	order_list: Order[];
	attended_by_user: User | null;
}

export interface UserStorageInfo
{
	storage: Storage | null;
	user: User | null;
	user_storage: User_Storage;
}

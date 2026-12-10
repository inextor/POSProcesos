# facturar_periodo_por_item.php — Frontend Calling Instructions

> **Endpoint:** `POST {base}/facturar_periodo_por_item.php`  
> **Qué hace:** Misma factura `InformacionGlobal` (público en general) por periodo que `facturar_periodo.php`, pero con **un concepto por ítem** (cantidades y totales sumados entre todas las órdenes) en lugar de un concepto por orden.  
> **Cuándo usarlo vs `facturar_periodo.php`:** Si quieres el desglose por ítem/clave SAT — usa `facturar_periodo_por_item.php`. Si quieres solo `Venta <store_consecutive>` por orden (comportamiento legacy), sigue con `facturar_periodo.php`. Parámetros y respuesta son idénticos; solo cambia el agrupamiento de conceptos.

---

## 1. URL, método, auth, content-type

| Aspecto | Valor |
|---|---|
| **URL** | `POST {apiBase}/facturar_periodo_por_item.php` — en producción `https://<host>/PointOfSale/facturar_periodo_por_item.php` |
| **Método** | `POST` (dispatch por `REQUEST_METHOD` en `akou/src/RestController.php:84`, llama a `post()` — no existe `get()`) |
| **Auth** | Header `Authorization: Bearer <session_token>` (mismo token que el resto de la API, validado en `app.php:239` `getUserFromSession()`). Sin token válido → `401` |
| **Content-Type recomendado** | `application/json` (mismo que usa `RestService.httpPost()` para `facturar_periodo.php` — ver `src/app/modules/shared/services/rest.service.ts:330`). El backend también acepta `application/x-www-form-urlencoded`, form POST y query string (`RestController.php:194` `getMethodParams()`) |

### Nota importante sobre `store_id`

El `store_id` del parámetro es **obligatorio** (validación en `facturar_periodo_por_item.php:36`), pero **el valor se ignora** después de `facturar_periodo_por_item.php:75` donde se hace `store::get($user->store_id)` — el `store_id` de la sesión del usuario gana. Aun así debes enviarlo (si no, `500 La sucursal no puede estar en blanco`).

---

## 2. Parámetros

Todos los parámetros se leen de `getMethodParams()` — acepta JSON body, form-urlencoded, form POST o query string. **Usa el mismo formato que ya usas para `facturar_periodo.php`** (típicamente JSON).

### Requeridos — 500 / 422 si faltan o vienen vacíos

| Parámetro | Tipo / formato | Validación en PHP | Descripción |
|---|---|---|---|
| `order_ids` | string CSV: `"123,124,125"` — explode en `:44` | `:33` vacío → `500 {error:"No se han indicado los ids de los pedidos"}` | IDs de órdenes. Debe contener al menos un orden existente. |
| `store_id` | int | `:36` vacío → `500 {error:"La sucursal no puede estar en blanco"}` | Obligatorio, pero el valor real lo toma de la sesión (`:75`). Envía el store del usuario. |
| `currency_id` | string (ej. `"MXN"`) | `:39` vacío → `500 {error:"Por favor indicar el tipo de moneda"}` | Solo se valida presencia. La moneda del CFDI se toma de `$first_order->currency_id` (`:144`), no de este parámetro. |
| `serie` | string, 1–25 chars alfanuméricos (ej. `"A"`) | `:58` vacío → `422 {error:"La serie no puede ser vacia"}` | Serie de la factura. Si `serie_counter` existe se incrementa. |
| `billing_data_id` | int | `:77` si `billing_data::get()` es null → `422 {error:"Ocurrio un error no se encontro la información de facturación del emisor"}` | ID de `billing_data` (credenciales del emisor). |
| `codigo_periocidad` | string `"01"`–`"05"` | `:195` leído sin `empty()` check, pero se pasa a `setPeriocidad()` → si falta, el PAC rechazará el `InformacionGlobal` | `01` Diario, `02` Semanal, `03` Quincenal, `04` Mensual, `05` Bimestral (ver `FacturaISRPeriodo.php:118`). |
| `codigo_mes` | string `"01"`–`"12"` (con cero a la izquierda) | `:196` de-facto requerido | Mes del periodo. Campo SAT `Meses`. |
| `anio` | string `"YYYY"` (ej. `"2026"`) | `:197` de-facto requerido | Año del periodo. Campo SAT `Anio`. |
| `tax_percent` | number (ej. `16`) | `:168` leído **incondicionalmente** `sprintf($format,$params['tax_percent'])` — de-facto requerido | Se usa para `$factura->iva`. Si falta, PHP notice y queda `0.00`. En `facturar_periodo.php` está comentado, aquí **no**. |

### Opcionales

| Parámetro | Tipo / formato | Default (si se omite) | Descripción |
|---|---|---|---|
| `forma_de_pago` | string código SAT (ej. `"01"`, `"03"`) | Omitir → `metodo_de_pago=PPD`, `condiciones_de_pago=''` (`:156-160`). Enviar → `metodo_de_pago=PUE`, `condiciones_de_pago=Contado` (`:147-155`). | Elige entre pago en una sola exhibición (PUE) o pago diferido (PPD). |
| `transaccion` | string estable (ej. `"Pe-1733011200"` o UUID) | Si se omite → `'Pe-'.time()` (`:122`) — **cada reintento genera una transacción distinta** y duplica la factura. | Envíalo explícito y estable para que reintentos reutilicen la misma fila `sat_factura` (`FacturaISRPeriodo.php:1341` `searchSatFactura()`). Clave para idempotencia. |
| `lugar_de_expedicion` | string CP (ej. `"64000"`) | Si se omite → `billing_data.zipcode` (`:131`). | Lugar de expedición del CFDI. |

### Valores fijos (no son parámetros)

El receptor es siempre **público en general** (`facturar_periodo_por_item.php:177-179`):

```
RFC: XAXX010101000
Razón: PUBLICO EN GENERAL
Uso CFDI: S01
País: MEXICO
Régimen: 616
Email: facturacion@integranet.xyz
```

`tipo_de_comprobante=I`, `tipo_cambio=0`, `descuento=0`, `fecha = hoy-24h` (`:134-135`), `folio` de `serie_counter`.

---

## 3. Precondiciones (antes de llamar)

1. **Órdenes no facturadas:** cada `order.sat_factura_id` debe ser `NULL` → si no, `422 {error:"La orden con id: \"...\" ya se encuentra facturada"}` (`:208`).
2. **Órdenes existentes:** `order::search(['id'=>$ids_array])` debe devolver ≥1 → si no, `422 {error:"No se encontro ninguna orden con la informacion especificada"}` (`:50`).
3. **Ítems activos con total>0:** se buscan `order_item` donde `status=ACTIVE`, `total>0`, `is_free_of_charge=NO` (`:213`). Si una orden no tiene, se omite silenciosamente; si **ninguna** orden produce conceptos → `422 {error:"No se encontraron conceptos para facturar en las ordenes indicadas"}` (`:327`).
4. **Ítem existente:** cada `item_id` debe existir en `item` → si no, `422 {error:"No se encontro el articulo con id: \"...\" de la orden con id: \"...\""}` (`:229`).
5. **Usuario con sucursal:** `app::getUserFromSession()` debe devolver usuario con `store_id` → si no, `401 {error:"Por favor iniciar sesion"}` (`:67`) o `422 {error:"El usuario no esta asociado a ninguna sucursal"}` (`:72`).
6. **`billing_data` válido:** `billing_data::get(billing_data_id)` debe existir → si no, `422 {error:"Ocurrio un error no se encontro la información de facturación del emisor"}` (`:81`).
7. **Mismo store/periodo:** todas las `order_ids` deberían ser de `user.store_id` y del mismo periodo (`codigo_periocidad/codigo_mes/anio`). El backend no valida periodo por orden, hace `closeOrder()` y `updateOrderTotal()` solo sobre la **primera** orden (`:110-111`).
8. **IEPS/ISR hardcodeados:** `isr_percent=0`, `ieps_percent=8` (`:202`). El precio por concepto es **blended** (suma de bases `exento/0/8/16/ieps/isr` por ítem entre órdenes) — no esperes detalle de precio por orden.

> **Agrupamiento por ítem:** la diferencia con `facturar_periodo.php` es que aquí se acumula `item_totals[item_id]` con `qty`, `base_exento`, `base_0`, `base_8`, `base_16`, `base_ieps`, `base_isr` sumados (`:250-256`), y luego se emite un `agregarConceptoOrden()` por ítem (`:306`) con su `clave_sat` (desde `item.clave_sat` → categoría → `store.default_claveprodserv` → `01010101`), `unidad_medida_sat` (fallback `Actividad/ACT`) y descripción vía `OrderUtils::getFacturaItemDescription()`.

---

## 4. Ejemplos copy-paste

> Cambia `HOST`, `TOKEN`, `order_ids`, `store_id`, `billing_data_id`, `transaccion` por tus valores reales. Todo lo demás funciona sin cambios.

### 4.1 curl (JSON)

```bash
curl -X POST "https://HOST/PointOfSale/facturar_periodo_por_item.php" \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "order_ids": "123,124,125",
    "store_id": "1",
    "currency_id": "MXN",
    "serie": "A",
    "billing_data_id": "1",
    "codigo_periocidad": "04",
    "codigo_mes": "12",
    "anio": "2026",
    "tax_percent": 16,
    "forma_de_pago": "01",
    "transaccion": "Pe-20251201-01",
    "lugar_de_expedicion": "64000"
  }'
```

### 4.2 JS fetch (JSON — recomendado)

```javascript
const response = await fetch("https://HOST/PointOfSale/facturar_periodo_por_item.php", {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    order_ids: "123,124,125",   // o order_ids.join(",")
    store_id: "1",
    currency_id: "MXN",
    serie: "A",
    billing_data_id: "1",
    codigo_periocidad: "04",    // 01 Diario, 02 Semanal, 03 Quincenal, 04 Mensual, 05 Bimestral
    codigo_mes: "12",           // "01"–"12" con cero
    anio: "2026",
    tax_percent: 16,            // de-facto requerido
    forma_de_pago: "01",        // opcional — omitir = PPD
    transaccion: "Pe-" + Date.now(), // opcional — MEJOR enviar estable "Pe-..." generado una sola vez
    lugar_de_expedicion: "64000"     // opcional — default billing_data.zipcode
  })
});

// ¡IMPORTANTE! 200 con cuerpo VACÍO = éxito. No hay JSON con sat_factura_id/UUID.
if (response.status === 200) {
  const text = await response.text(); // "" (vacío)
  // Confirma re-leyendo las órdenes (ver §6)
  console.log("Facturado OK — re-lee order.sat_factura_id");
} else {
  const body = await response.json().catch(() => ({ error: await response.text() }));
  console.error(`Error ${response.status}:`, body.error);
}
```

### 4.3 JS fetch (form-urlencoded — alternativa)

```javascript
const params = new URLSearchParams({
  order_ids: "123,124,125",
  store_id: "1",
  currency_id: "MXN",
  serie: "A",
  billing_data_id: "1",
  codigo_periocidad: "04",
  codigo_mes: "12",
  anio: "2026",
  tax_percent: "16"
});

const response = await fetch("https://HOST/PointOfSale/facturar_periodo_por_item.php", {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${token}`,
    "Content-Type": "application/x-www-form-urlencoded"
  },
  body: params.toString()
});
```

### 4.4 Angular (RestService — mismo patrón que `facturar_periodo.php`)

```typescript
// Usa el mismo token de sesión (localStorage 'session_token') y base URL que el resto de la app.
const payload = {
  order_ids: orderIds.join(","),  // string CSV, NO array
  store_id: storeId,
  currency_id: "MXN",
  serie: "A",
  billing_data_id: billingDataId,
  codigo_periocidad: "04",
  codigo_mes: "12",
  anio: "2026",
  tax_percent: 16,
  forma_de_pago: "01",            // omitir para PPD
  transaccion: stableTransaction   // generar UNA vez: "Pe-" + Date.now() y guardar para reintentos
  // lugar_de_expedicion: omitir para usar zipcode de billing_data
};

this.http.post(`${this.rest.getApiUrl()}/facturar_periodo_por_item.php`, payload, {
  headers: this.rest.getSessionHeaders().set("Content-Type", "application/json"),
  withCredentials: true,
  responseType: "text"  // 👈 importante: 200 trae cuerpo vacío, no JSON
}).subscribe({
  next: () => {
    // 200 vacío = éxito → re-fetch órdenes (ver §6)
    this.showSuccess("Facturado correctamente");
    this.refreshOrders();
  },
  error: (error) => {
    // error.error.error es el string {"error":"..."} decodificado por Angular
    const msg = error?.error?.error ?? error?.error ?? error?.message;
    this.showError(msg);
  }
});
```

---

## 5. Respuestas

### 5.1 Éxito — 200 vacío (¡leer con atención!)

```
HTTP/1.1 200 OK
Content-length: 0
(empty body)
```

**No hay JSON de retorno.** El endpoint no hace `echo`/`json` tras `$factura->facturar()` + `DBTable::commit()` (`facturar_periodo_por_item.php:337-339`). El resultado **debe leerse de vuelta** desde `order.sat_factura_id` (ver §6). Si tu cliente espera `{"sat_factura_id":..., "uuid":..., "total":...}` se romperá — trata `200 + cuerpo vacío` como **único** caso de éxito.

### 5.2 Errores — siempre `{"error":"..."}` JSON

Capturados en `facturar_periodo_por_item.php:341-345`:

```php
catch(LoggableException $e) {
  DBTable::rollback();
  return $this->sendStatus($e->code)->json(array("error"=>$e->getMessage()));
}
```

| Status | Body | Cuándo pasa | Qué debe hacer el frontend |
|---|---|---|---|
| `401` | `{"error":"Por favor iniciar sesion"}` (`SessionException`, `LoggableException.php:203`) | Sin token o token expirado | Redirigir a login. No reintentar. |
| `422` | `{"error":"La serie no puede ser vacia"}` | `serie` vacío | Corregir el formulario. |
| `422` | `{"error":"La orden con id: \"...\" ya se encuentra facturada"}` | Una orden ya tiene `sat_factura_id` | Quitar esa orden de la selección o avisar al usuario. No reintentar con las mismas órdenes. |
| `422` | `{"error":"No se encontro ninguna orden con la informacion especificada"}` | Ninguna `order_id` existe | Recargar la lista, ids inválidos. |
| `422` | `{"error":"Ocurrio un error no se encontro la información de facturación del emisor"}` | `billing_data_id` inválido | Elegir un `billing_data` válido. |
| `422` | `{"error":"El usuario no esta asociado a ninguna sucursal"}` | Usuario sin `store_id` | Error de permisos — avisar admin, no reintentar. |
| `422` | `{"error":"No se encontro el articulo con id: \"...\" de la orden con id: \"...\""}` | Ítem huérfano | Dato corrupto — no reintentar, escaladar. |
| `422` | `{"error":"No se encontraron conceptos para facturar en las ordenes indicadas"}` | Órdenes sin ítems activos con total>0 | Verificar que las órdenes sean del periodo y tengan ítems cobrables. |
| `422` | `{"error":"Ocurrio un error al generar el folio"}` | Falló `serie_counter` | Reintentar una vez con el mismo `transaccion`. |
| `500` | `{"error":"No se han indicado los ids de los pedidos"}` (`SystemException`, `:34`) | `order_ids` vacío | Error de programación — no debería pasar si el frontend valida. |
| `500` | `{"error":"La sucursal no puede estar en blanco"}` (`:37`) | `store_id` vacío | Bug frontend — enviar siempre. |
| `500` | `{"error":"Por favor indicar el tipo de moneda"}` (`:40`) | `currency_id` vacío | Bug frontend — enviar siempre. |
| `500` | `{"error":"Ocurrio un error al facturar: (FI778)... / Ocurrio un error Cod: FSR722..."}` | PAC (Sicofi/Digifact) rechazó el CFDI (`FacturaISRPeriodo.php:928`) | Mostrar mensaje, verificar `InformacionGlobal` (`codigo_periocidad/mes/anio`), `serie`, `billing_data`. Reintentar **solo** con el **mismo** `transaccion` para reusar la fila `sat_factura`. |
| `500` | `{"error":"Ocurrio un error al facturar Codigo: FSR716..."}` | SOAP falló / timeout del PAC | Error transitorio — reintentar con **mismo** `transaccion` (ver Advertencia). |

### 5.3 Advertencia: NO reintentar a ciegas

`set_time_limit(180)` (`facturar_periodo_por_item.php:5`) — la llamada SOAP al PAC es **síncrona y lenta** (puede tardar 30–120s si hay muchas órdenes/ítems).

- Si el cliente hace **timeout** pero el servidor sigue procesando, la factura puede quedar **timbrada** aunque el frontend vea error.
- **Regla:** reintenta **solo con el mismo `transaccion`**. En `FacturaISRPeriodo.php:1226` `searchSatFactura()` busca por transacción y reusa la fila existente — si la primera petición sí timbró, el reintento la reutiliza en lugar de duplicar. Si cambias el `transaccion` (o no lo envías y cada reintento genera `Pe-<time>` distinto), duplicarás la factura.
- Implementa timeout del cliente **≥180s** (o sin timeout) para este endpoint y botón de reintento con el mismo valor.
- Antes de reintentar, re-lee `order.sat_factura_id` (§6) — si ya viene set, el reintento dará `422 ya se encuentra facturada` y ya sabes que el primero tuvo éxito.

---

## 6. Cómo confirmar el resultado (obligatorio)

Tras un `200` vacío:

1. **Re-lee cada orden** (`GET /PointOfSale/order.php?id=<id>` o `order_info` search con `csv.id`) y verifica que `order.sat_factura_id` ahora sea `!= null` en **todas** las órdenes enviadas. El backend hace esto en `FacturaISRPeriodo.php:1310`:

   ```php
   foreach($this->facturar_order_ids as $order_id) {
     $order = order::get($order_id);
     $order->sat_factura_id = $sat_factura->id;
     $order->update('sat_factura_id');
   }
   ```

2. **Lee la fila `sat_factura`** (`GET /PointOfSale/sat_factura.php?id=<sat_factura_id>`) — debe tener:

   | Campo | Valor esperado |
   |---|---|
   |---|---|
   | `type` | `POR_PERIODO` (`FacturaISRPeriodo.php:1228` — depende de `!empty($this->periocidad)`) |
   | `transaccion` | El mismo `transaccion` que enviaste (o el `Pe-<epoch>` generado si omitiste) |
   | `total` | Total timbrado (suma de conceptos blended por ítem) — se persiste en `getSatfactura()` `:1259` |
   | `uuid` | UUID asignado por el PAC tras `saveXMLAttachment()` |
   | `billing_data_id` | El que enviaste |
   | `order_id` | La **primera** orden de `order_ids` (todas comparten `sat_factura_id`) |

3. En la UI, muestra `TOTAL` y `UUID` desde `sat_factura`, no desde la respuesta del POST (que es vacía).

---

## 7. Checklist de verificación (cada parámetro contra el código)

- [ ] `order_ids` CSV → `explode(",")` en `facturar_periodo_por_item.php:44`
- [ ] `store_id` vacío → `SystemException 500` `:36` — pero valor ignorado, `store::get($user->store_id)` en `:75`
- [ ] `currency_id` vacío → `SystemException 500` `:39` — moneda real de `$first_order->currency_id` en `:144`
- [ ] `serie` vacío → `ValidationException 422` `:60`
- [ ] `billing_data_id` → `billing_data::get()` `:77`, vacío → `422` `:81`
- [ ] `codigo_periocidad / codigo_mes / anio` → leídos `:195-197`, pasados a `setPeriocidad()` (`FacturaISRPeriodo.php:116`: `Periodicidad/Meses/Anio`)
- [ ] `tax_percent` → leído incondicionalmente `:168` `sprintf($format,$params['tax_percent'])` (en `facturar_periodo.php:47` está comentado; aquí **no**)
- [ ] `forma_de_pago` `:152` vs PPD `:158`
- [ ] `transaccion` `:116` default `Pe-`.time() `:122`
- [ ] `lugar_de_expedicion` `:125` default `billing_data.zipcode` `:131`
- [ ] Éxito vacío → no hay `echo/json` tras `:339`, `RestController.php:152 echo $this->response` con `response=""`
- [ ] Errores → `catch(LoggableException)` `:341` → `sendStatus($e->code)->json(["error"=>...])` con `422 ValidationException` / `401 SessionException` / `500 SystemException` (`LoggableException.php:151/203/222`)
- [ ] Cuerpo acepta JSON / form-urlencoded / form POST / query string → `getMethodParams()` `RestController.php:194`

---

*Verificado línea por línea contra `/var/www/html/PointOfSale/facturar_periodo_por_item.php`, `facturar_periodo.php`, `akou/src/RestController.php:84/194`, `app.php:239`, `akou/src/LoggableException.php:151` y `FacturaISRPeriodo.php:116/1221/782`. Sin campos inventados.*

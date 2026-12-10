-- Item_Online load for store "Centro" — production-safe version.
-- Resolves everything by NAME (store name + item names), so it works on production
-- even if numeric ids differ from the test copy. Idempotent: re-running skips
-- rows that already exist (NOT EXISTS guard).
--
-- Source: test copy POS_elmejorpan, where all 122 names below verified ACTIVE.
-- Usage:  mysql -u<user> -p <PROD_DB> < item-online-centro-insert.sql
--
-- Name notes (DB spellings used below):
--   "Dona Maple"      (list said "Dona Mapple")
--   "Cappuccino"      (list said "Cappucino"), DB names include Chico/Grande
--   "Café Grande Descafeinado 16 oz" (list said "Café Descafeinado Grande 16 oz")

SET @store_id := (SELECT id FROM store WHERE name = 'Centro' LIMIT 1);
SET @uid := 1; -- created_by/updated_by user id (admin). Change to your user id if needed.

-- Sanity check: must return one row with the Centro store id. Abort if NULL/empty.
SELECT @store_id AS centro_store_id;

INSERT INTO item_online (created_by_user_id, item_id, store_id, preference, updated_by_user_id)
SELECT @uid, i.id, @store_id, 'SHOW', @uid
FROM item i
WHERE i.status = 'ACTIVE'
  AND i.name IN
(
'Concha Blanca',
'Concha Chocolate',
'Dona Chocolate',
'Cono',
'Oreja',
'Dona Maple',
'Dona Rosa',
'Niño Envuelto',
'Ojo de Buey',
'Manita de Piña',
'Cuerno Danés',
'Dona Azúcar',
'Muffin Chocolate',
'Dona Blanca',
'Sevillana',
'Rebanada',
'Mil Hojas',
'Elotito de Pasta',
'Empanada Crema',
'Empanada Piña',
'Dona Tocino',
'Banderilla',
'Canasta Manzana',
'Elotito de Piña',
'Bísquet',
'Canasta Piña',
'Almeja',
'Dona Coco Blanca',
'Ballenato',
'Cortadillo Gragea',
'Muffin Vainilla',
'Nueces',
'Mantecada',
'Dona Coco Chocolate',
'Dona Glaseada',
'Quequito',
'Rol Glaseado',
'Trenza Chocolate',
'Bigote',
'Cacahuate',
'Concha Rosa',
'Dedo de Ángel',
'Trenza Mapple',
'Canasta Queso',
'Trenza Glaseada',
'Birote',
'Cochito',
'Birote con Queso Crema y Rajas',
'Cake Dona',
'Pingüino',
'Cubilete de Queso',
'Ratones de Chocolate',
'Garibaldi Oreo',
'Tacos de Queso con Piña',
'Cake Dona Bombón',
'Empanada de Queso con Rajas',
'Empanada de Picadillo',
'Pay Limón Keto',
'Tarta de Nuez',
'Tarta Keto de Fruta',
'Brownie Keto',
'Muffin Guayaba Sugar Free',
'Bufadora',
'Galleta Keto',
'Muffin Piña Sugar Free',
'Muffin Plátano Sugar Free',
'Campechana Pan',
'Muffin Limón Queso Sugar Free',
'Multi Sugar Free',
'Muffin Chocolate Queso Sugar Free',
'Cochitos Integrales',
'Trenza de Higo',
'Concha Integral con Splenda',
'Orejas de Elefantes',
'Budín de Leche',
'Muffin Queso Gourmet',
'Chocolala 480 ml',
'Leche Lala Entera 480 ml',
'Leche Santa Clara Fresa 180 ml',
'Leche Santa Clara Helado Chocolate 180 ml',
'Leche Lala Entera 1.8 L',
'Leche Santa Clara Helado Vainilla 180 ml',
'Leche Lala 100 Cocoa Punch 330 ml',
'Leche Lala Entera 1 L',
'Yomi Lala Chocolate 180 ml',
'Chocolala 330 ml',
'Café con Lala Deslactosado 330 ml',
'Leche Lala Entera 3.78 L',
'Coca Cola 600 ml',
'Coca Cola Lata 355 ml',
'Agua Ciel 600 ml',
'Agua Epura 1 L',
'Coca Cola Sin Azúcar 600 ml',
'Agua Ciel 1 L',
'Agua Mineral Topo Chico 600 ml',
'Coca Cola 2 L',
'Agua Epura 600 ml',
'Gelatina de Vaso Mosaico',
'Gelatina de Café',
'Pastel Tres Leches Cuadro',
'Pastel Tres Leches Fruta #10',
'Pastel Tres Leches Cajeta #10',
'Pastel Zanahoria #10',
'Pastel Snicker #8',
'Pastel Tres Leches Cajeta Línea 100',
'Pastel Tres Leches Fruta #8',
'Café Descafeinado Chico 12 oz',
'Café Grande Descafeinado 16 oz',
'Café Canela Chico 12 oz',
'Café Canela Grande 16 oz',
'Café Gourmet Chico 12 oz',
'Café Gourmet Grande 16 oz',
'Cappuccino Chocolate Chico 12 oz',
'Cappuccino Chocolate Grande 16 oz',
'Cappuccino Crema Irlandesa Chico 12 oz',
'Cappuccino Crema Irlandesa Grande 16 oz',
'Cappuccino Moka Chico 12 oz',
'Cappuccino Moka Grande 16oz',
'Cappuccino Vainilla Chico 12 oz',
'Cappuccino Vainilla Grande 16oz',
'Cappuccino Original Chico 12 oz',
'Cappuccino Original Grande 16 oz'
)
  AND NOT EXISTS (
    SELECT 1 FROM item_online io
    WHERE io.store_id = @store_id AND io.item_id = i.id
  );

-- Verify: expect 122 rows for Centro after the insert.
SELECT COUNT(*) AS centro_online_rows FROM item_online WHERE store_id = @store_id;

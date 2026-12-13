-- ============================================================
-- AMIN PERFUMES — SUPABASE MIGRATION 007 (SHARED ML POOL + 3ml / 6ml / 12ml)
-- Run ONLY this file in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================

CREATE OR REPLACE FUNCTION parse_ml_amount(p_ml_size TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_num TEXT;
BEGIN
  v_num := SUBSTRING(COALESCE(p_ml_size, '') FROM '(\d+)');
  IF v_num IS NULL OR v_num = '' THEN
    RETURN 1;
  END IF;
  RETURN GREATEST(1, v_num::INTEGER);
END;
$$;

ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "stockMl" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lowStockMlThreshold" INTEGER NOT NULL DEFAULT 30;

ALTER TABLE "Variant"
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION sync_product_variant_stocks(p_product_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_stock_ml INTEGER;
BEGIN
  SELECT COALESCE("stockMl", 0) INTO v_stock_ml
  FROM "Product"
  WHERE "id" = p_product_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE "Variant"
  SET "stock" = GREATEST(0, FLOOR(v_stock_ml::NUMERIC / GREATEST(1, parse_ml_amount("mlSize")))::INTEGER),
      "updatedAt" = NOW()
  WHERE "productId" = p_product_id;
END;
$$;

DO $$
DECLARE
  v_prod RECORD;
  v_calc_ml INTEGER;
  v_base RECORD;
  v_size INTEGER;
  v_existing RECORD;
  v_new_price INTEGER;
  v_sku TEXT;
BEGIN
  FOR v_prod IN SELECT * FROM "Product"
  LOOP
    IF COALESCE(v_prod."stockMl", 0) = 0 THEN
      SELECT COALESCE(SUM(v."stock" * parse_ml_amount(v."mlSize")), 0)
      INTO v_calc_ml
      FROM "Variant" v
      WHERE v."productId" = v_prod."id";

      UPDATE "Product"
      SET "stockMl" = GREATEST(0, COALESCE(v_calc_ml, 0)),
          "updatedAt" = NOW()
      WHERE "id" = v_prod."id";
    END IF;

    SELECT v."pricePaise", parse_ml_amount(v."mlSize") AS ml_val
    INTO v_base
    FROM "Variant" v
    WHERE v."productId" = v_prod."id"
    ORDER BY parse_ml_amount(v."mlSize") ASC
    LIMIT 1;

    UPDATE "Variant"
    SET "isActive" = false, "updatedAt" = NOW()
    WHERE "productId" = v_prod."id"
      AND parse_ml_amount("mlSize") NOT IN (3, 6, 12);

    FOR v_size IN SELECT unnest(ARRAY[3, 6, 12])
    LOOP
      SELECT v."id" INTO v_existing
      FROM "Variant" v
      WHERE v."productId" = v_prod."id"
        AND parse_ml_amount(v."mlSize") = v_size
      LIMIT 1;

      IF FOUND THEN
        UPDATE "Variant"
        SET "mlSize" = v_size || 'ml',
            "isActive" = true,
            "updatedAt" = NOW()
        WHERE "id" = v_existing."id";
      ELSE
        v_new_price := GREATEST(
          19900,
          ROUND(
            (COALESCE(v_base."pricePaise", 89900)::NUMERIC / GREATEST(1, COALESCE(v_base.ml_val, 6))) * v_size / 100.0
          )::INTEGER * 100
        );
        v_sku := 'AMN-' ||
          UPPER(COALESCE(NULLIF(REGEXP_REPLACE(LEFT(v_prod."slug", 6), '[^a-zA-Z0-9]', '', 'g'), ''), 'PRF')) ||
          '-' || v_size || 'ML-' ||
          UPPER(LEFT(REPLACE(v_prod."id", '-', ''), 4));

        INSERT INTO "Variant" ("productId", "mlSize", "pricePaise", "stock", "sku", "lowStockThreshold", "isActive")
        VALUES (v_prod."id", v_size || 'ml', v_new_price, 0, v_sku, 5, true)
        ON CONFLICT ("sku") DO UPDATE
          SET "mlSize" = EXCLUDED."mlSize",
              "isActive" = true;
      END IF;
    END LOOP;

    PERFORM sync_product_variant_stocks(v_prod."id");
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION adjust_product_ml_stock_tx(
  p_product_id TEXT,
  p_amount_ml INTEGER,
  p_mode TEXT DEFAULT 'SET',
  p_user_id TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS TABLE ("productId" TEXT, "stockMl" INTEGER, "deltaMl" INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_curr_ml INTEGER;
  v_next_ml INTEGER;
  v_delta_ml INTEGER;
  v_primary_variant_id TEXT;
BEGIN
  SELECT p."stockMl" INTO v_curr_ml
  FROM "Product" p
  WHERE p."id" = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product % not found', p_product_id;
  END IF;

  IF UPPER(COALESCE(p_mode, 'SET')) = 'DELTA' THEN
    v_next_ml := v_curr_ml + p_amount_ml;
    v_delta_ml := p_amount_ml;
  ELSE
    v_next_ml := p_amount_ml;
    v_delta_ml := p_amount_ml - v_curr_ml;
  END IF;

  IF v_next_ml < 0 THEN
    RAISE EXCEPTION 'Insufficient ML stock (available: % ml)', v_curr_ml;
  END IF;

  UPDATE "Product"
  SET "stockMl" = v_next_ml, "updatedAt" = NOW()
  WHERE "id" = p_product_id;

  PERFORM sync_product_variant_stocks(p_product_id);

  SELECT v."id" INTO v_primary_variant_id
  FROM "Variant" v
  WHERE v."productId" = p_product_id
  ORDER BY v."isActive" DESC, parse_ml_amount(v."mlSize") ASC
  LIMIT 1;

  IF v_primary_variant_id IS NOT NULL AND v_delta_ml <> 0 THEN
    INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
    VALUES (
      v_primary_variant_id,
      v_delta_ml,
      v_next_ml,
      'MANUAL_ADJUST',
      'ML-EDIT-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MISS'),
      p_user_id,
      COALESCE(NULLIF(TRIM(p_note), ''), 'Inventory ML updated (' || v_curr_ml || 'ml -> ' || v_next_ml || 'ml)')
    );
  END IF;

  RETURN QUERY SELECT p_product_id, v_next_ml, v_delta_ml;
END;
$$;

CREATE OR REPLACE FUNCTION create_offline_bill_tx(
  p_idempotency_key TEXT,
  p_user_id TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_items JSONB,
  p_discount_paise INTEGER,
  p_payment_mode "OfflinePaymentMode",
  p_cash_amount_paise INTEGER DEFAULT NULL,
  p_upi_amount_paise INTEGER DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_bill_id TEXT;
  v_bill_id TEXT;
  v_bill_no TEXT;
  v_customer_id TEXT := NULL;
  v_clean_phone TEXT;
  v_item JSONB;
  v_variant RECORD;
  v_qty INTEGER;
  v_sold_ml INTEGER;
  v_curr_ml INTEGER;
  v_next_ml INTEGER;
  v_subtotal_paise INTEGER := 0;
  v_discount_clamped INTEGER := 0;
  v_total_paise INTEGER := 0;
BEGIN
  SELECT b."id" INTO v_existing_bill_id
  FROM "Bill" b
  WHERE b."idempotencyKey" = p_idempotency_key;
  IF FOUND THEN
    RETURN v_existing_bill_id;
  END IF;

  v_clean_phone := RIGHT(REGEXP_REPLACE(COALESCE(p_customer_phone, ''), '\D', '', 'g'), 10);
  IF LENGTH(v_clean_phone) = 10 THEN
    INSERT INTO "Customer" ("name", "phone")
    VALUES (COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Guest'), v_clean_phone)
    ON CONFLICT ("phone") DO NOTHING;

    SELECT c."id" INTO v_customer_id FROM "Customer" c WHERE c."phone" = v_clean_phone;
  END IF;

  v_bill_no := 'BILL-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(FLOOR(100 + RANDOM() * 900)::TEXT, 3, '0') || '-' || RIGHT(EXTRACT(EPOCH FROM NOW())::BIGINT::TEXT, 4);

  INSERT INTO "Bill" (
    "billNo", "idempotencyKey", "customerId", "customerName", "customerPhone",
    "subtotalPaise", "discountPaise", "totalPaise", "paymentMode",
    "cashAmountPaise", "upiAmountPaise", "createdById"
  )
  VALUES (
    v_bill_no, p_idempotency_key, v_customer_id,
    COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Guest'),
    COALESCE(NULLIF(v_clean_phone, ''), COALESCE(p_customer_phone, 'Walk-in')),
    0, 0, 0, p_payment_mode,
    p_cash_amount_paise, p_upi_amount_paise, p_user_id
  )
  RETURNING "id" INTO v_bill_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := GREATEST(1, (v_item->>'qty')::INTEGER);

    SELECT v."id", v."productId", v."mlSize", v."sku", v."pricePaise", p."name" AS product_name
    INTO v_variant
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE v."id" = (v_item->>'variantId');

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variant % not found', (v_item->>'variantId');
    END IF;

    SELECT p."stockMl" INTO v_curr_ml
    FROM "Product" p
    WHERE p."id" = v_variant."productId"
    FOR UPDATE;

    v_sold_ml := parse_ml_amount(v_variant."mlSize") * v_qty;
    v_next_ml := v_curr_ml - v_sold_ml;

    IF v_next_ml < 0 THEN
      RAISE EXCEPTION 'Insufficient ML stock for % (%). Needed: % ml, Available: % ml',
        v_variant.product_name, v_variant."mlSize", v_sold_ml, v_curr_ml;
    END IF;

    UPDATE "Product"
    SET "stockMl" = v_next_ml, "updatedAt" = NOW()
    WHERE "id" = v_variant."productId";

    PERFORM sync_product_variant_stocks(v_variant."productId");

    v_subtotal_paise := v_subtotal_paise + (v_variant."pricePaise" * v_qty);

    INSERT INTO "BillItem" ("billId", "variantId", "productName", "mlSize", "sku", "qty", "unitPricePaise")
    VALUES (v_bill_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty, v_variant."pricePaise");

    INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
    VALUES (
      v_variant."id",
      -v_sold_ml,
      v_next_ml,
      'OFFLINE_SALE',
      v_bill_no,
      p_user_id,
      'POS sale: ' || v_qty || ' x ' || v_variant."mlSize" || ' (-' || v_sold_ml || 'ml, ' || p_payment_mode::TEXT || ')'
    );
  END LOOP;

  v_discount_clamped := LEAST(v_subtotal_paise, GREATEST(0, COALESCE(p_discount_paise, 0)));
  v_total_paise := GREATEST(0, v_subtotal_paise - v_discount_clamped);

  UPDATE "Bill"
  SET "subtotalPaise" = v_subtotal_paise,
      "discountPaise" = v_discount_clamped,
      "totalPaise" = v_total_paise
  WHERE "id" = v_bill_id;

  RETURN v_bill_id;
END;
$$;

CREATE OR REPLACE FUNCTION cancel_bill_tx(
  p_bill_id TEXT,
  p_user_id TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_bill RECORD;
  v_item RECORD;
  v_product_id TEXT;
  v_restore_ml INTEGER;
  v_next_ml INTEGER;
BEGIN
  SELECT * INTO v_bill FROM "Bill" WHERE "id" = p_bill_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill % not found', p_bill_id;
  END IF;

  IF v_bill."isCancelled" THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM "BillItem" WHERE "billId" = p_bill_id
  LOOP
    SELECT v."productId" INTO v_product_id
    FROM "Variant" v
    WHERE v."id" = v_item."variantId";

    IF FOUND THEN
      v_restore_ml := parse_ml_amount(v_item."mlSize") * v_item."qty";

      UPDATE "Product"
      SET "stockMl" = "stockMl" + v_restore_ml, "updatedAt" = NOW()
      WHERE "id" = v_product_id
      RETURNING "stockMl" INTO v_next_ml;

      PERFORM sync_product_variant_stocks(v_product_id);

      INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
      VALUES (
        v_item."variantId",
        v_restore_ml,
        v_next_ml,
        'CANCEL_RETURN',
        v_bill."billNo",
        p_user_id,
        'ML restored on bill cancel (+' || v_restore_ml || 'ml)'
      );
    END IF;
  END LOOP;

  UPDATE "Bill" SET "isCancelled" = true WHERE "id" = p_bill_id;
END;
$$;

CREATE OR REPLACE FUNCTION create_online_order_tx(
  p_customer_id TEXT,
  p_customer_name TEXT,
  p_items JSONB,
  p_coupon_code TEXT,
  p_delivery_paise INTEGER,
  p_subtotal_paise INTEGER,
  p_discount_paise INTEGER,
  p_total_paise INTEGER,
  p_payment_status "PaymentStatus",
  p_razorpay_order_id TEXT,
  p_razorpay_payment_id TEXT,
  p_shipping_address JSONB
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_order_id TEXT;
  v_order_id TEXT;
  v_order_no TEXT;
  v_item JSONB;
  v_variant RECORD;
  v_qty INTEGER;
  v_sold_ml INTEGER;
  v_curr_ml INTEGER;
  v_next_ml INTEGER;
BEGIN
  IF p_razorpay_order_id IS NOT NULL THEN
    SELECT o."id" INTO v_existing_order_id
    FROM "Order" o
    WHERE o."razorpayOrderId" = p_razorpay_order_id;
    IF FOUND THEN
      RETURN v_existing_order_id;
    END IF;
  END IF;

  v_order_no := 'AMN-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(FLOOR(1000 + RANDOM() * 9000)::TEXT, 4, '0') || '-' || RIGHT(EXTRACT(EPOCH FROM NOW())::BIGINT::TEXT, 3);

  INSERT INTO "Order" (
    "orderNo", "customerId", "subtotalPaise", "discountPaise", "deliveryPaise",
    "totalPaise", "couponCode", "paymentStatus", "razorpayOrderId", "razorpayPaymentId",
    "orderStatus", "shippingAddress"
  )
  VALUES (
    v_order_no, p_customer_id, p_subtotal_paise, p_discount_paise, p_delivery_paise,
    p_total_paise, NULLIF(TRIM(COALESCE(p_coupon_code, '')), ''), p_payment_status,
    p_razorpay_order_id, p_razorpay_payment_id, 'PLACED', p_shipping_address
  )
  RETURNING "id" INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := GREATEST(1, (v_item->>'qty')::INTEGER);
    SELECT v."id", v."productId", v."mlSize", v."sku", v."pricePaise", p."name" AS product_name
    INTO v_variant
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE v."id" = (v_item->>'variantId');

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant % not found', (v_item->>'variantId');
    END IF;

    SELECT p."stockMl" INTO v_curr_ml
    FROM "Product" p
    WHERE p."id" = v_variant."productId"
    FOR UPDATE;

    v_sold_ml := parse_ml_amount(v_variant."mlSize") * v_qty;
    v_next_ml := v_curr_ml - v_sold_ml;

    IF v_next_ml < 0 THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: % ml',
        v_variant.product_name, v_variant."mlSize", v_curr_ml;
    END IF;

    UPDATE "Product"
    SET "stockMl" = v_next_ml, "updatedAt" = NOW()
    WHERE "id" = v_variant."productId";

    PERFORM sync_product_variant_stocks(v_variant."productId");

    INSERT INTO "OrderItem" ("orderId", "variantId", "productName", "mlSize", "sku", "qty", "unitPricePaise")
    VALUES (v_order_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty, v_variant."pricePaise");

    INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "note")
    VALUES (
      v_variant."id",
      -v_sold_ml,
      v_next_ml,
      'ONLINE_SALE',
      v_order_no,
      'Website order (' || v_qty || ' x ' || v_variant."mlSize" || ', -' || v_sold_ml || 'ml) by ' || p_customer_name
    );
  END LOOP;

  IF NULLIF(TRIM(COALESCE(p_coupon_code, '')), '') IS NOT NULL THEN
    UPDATE "Coupon" SET "usageCount" = "usageCount" + 1 WHERE "code" = UPPER(TRIM(p_coupon_code));
  END IF;

  RETURN v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION update_order_status_tx(
  p_order_id TEXT,
  p_next_status "OrderStatus",
  p_user_id TEXT DEFAULT NULL,
  p_mark_refunded BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order RECORD;
  v_item RECORD;
  v_product_id TEXT;
  v_restore_ml INTEGER;
  v_next_ml INTEGER;
BEGIN
  SELECT * INTO v_order FROM "Order" WHERE "id" = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id;
  END IF;

  IF p_next_status = 'CANCELLED' AND v_order."orderStatus" <> 'CANCELLED' THEN
    FOR v_item IN SELECT * FROM "OrderItem" WHERE "orderId" = p_order_id
    LOOP
      SELECT v."productId" INTO v_product_id
      FROM "Variant" v
      WHERE v."id" = v_item."variantId";

      IF FOUND THEN
        v_restore_ml := parse_ml_amount(v_item."mlSize") * v_item."qty";

        UPDATE "Product"
        SET "stockMl" = "stockMl" + v_restore_ml, "updatedAt" = NOW()
        WHERE "id" = v_product_id
        RETURNING "stockMl" INTO v_next_ml;

        PERFORM sync_product_variant_stocks(v_product_id);

        INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
        VALUES (
          v_item."variantId",
          v_restore_ml,
          v_next_ml,
          'CANCEL_RETURN',
          v_order."orderNo",
          p_user_id,
          'ML restored on order cancellation (+' || v_restore_ml || 'ml)'
        );
      END IF;
    END LOOP;
  END IF;

  UPDATE "Order"
  SET "orderStatus" = p_next_status,
      "paymentStatus" = CASE WHEN p_mark_refunded THEN 'REFUNDED'::"PaymentStatus" ELSE "paymentStatus" END,
      "updatedAt" = NOW()
  WHERE "id" = p_order_id;
END;
$$;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;

GRANT EXECUTE ON FUNCTION parse_ml_amount(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION sync_product_variant_stocks(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION adjust_product_ml_stock_tx(TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION create_offline_bill_tx(TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, "OfflinePaymentMode", INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION cancel_bill_tx(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION create_online_order_tx(TEXT, TEXT, JSONB, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, "PaymentStatus", TEXT, TEXT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION update_order_status_tx(TEXT, "OrderStatus", TEXT, BOOLEAN) TO service_role;

NOTIFY pgrst, 'reload schema';


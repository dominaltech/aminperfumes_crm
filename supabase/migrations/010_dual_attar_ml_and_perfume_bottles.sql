-- ============================================================================
-- Migration 010: Dual Stock Mode — Attar (ML Pool) & Perfume (Bottles/Pieces)
-- ============================================================================
-- Attars use "stockMode" = 'ML_POOL' (shared Product.stockMl pool across 3/6/12ml).
-- Perfumes use "stockMode" = 'BOTTLES' (per-bottle Variant.stock count in pieces,
-- e.g. 50ml = 10 pcs, 100ml = 15 pcs, 200ml = 8 pcs; each sale subtracts pieces).
-- ============================================================================

-- 1. Add stockMode column on Product (all existing attars stay 'ML_POOL')
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "stockMode" TEXT NOT NULL DEFAULT 'ML_POOL';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Product_stockMode_check'
  ) THEN
    ALTER TABLE "Product"
      ADD CONSTRAINT "Product_stockMode_check"
      CHECK ("stockMode" IN ('ML_POOL', 'BOTTLES'));
  END IF;
END $$;

-- 2. Only synchronize Variant.stock from stockMl for ML_POOL products
CREATE OR REPLACE FUNCTION sync_product_variant_stocks(p_product_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_stock_ml INTEGER;
  v_stock_mode TEXT;
BEGIN
  SELECT COALESCE("stockMl", 0), COALESCE("stockMode", 'ML_POOL')
  INTO v_stock_ml, v_stock_mode
  FROM "Product"
  WHERE "id" = p_product_id;

  IF NOT FOUND OR v_stock_mode = 'BOTTLES' THEN
    RETURN;
  END IF;

  UPDATE "Variant"
  SET "stock" = GREATEST(0, FLOOR(v_stock_ml::NUMERIC / GREATEST(1, parse_ml_amount("mlSize")))::INTEGER),
      "updatedAt" = NOW()
  WHERE "productId" = p_product_id;
END;
$$;

-- 3. Guard ML pool adjustments so BOTTLES perfumes use adjust_bottle_stock_tx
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
  v_stock_mode TEXT;
  v_next_ml INTEGER;
  v_delta_ml INTEGER;
  v_primary_variant_id TEXT;
BEGIN
  SELECT p."stockMl", COALESCE(p."stockMode", 'ML_POOL')
  INTO v_curr_ml, v_stock_mode
  FROM "Product" p
  WHERE p."id" = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product % not found', p_product_id;
  END IF;

  IF v_stock_mode = 'BOTTLES' THEN
    RAISE EXCEPTION 'Product % tracks per-bottle pieces instead of ML pool.', p_product_id;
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

-- 4. Atomic Per-Bottle Stock Edit / Set RPC for Perfumes ('BOTTLES')
CREATE OR REPLACE FUNCTION adjust_bottle_stock_tx(
  p_variant_id TEXT,
  p_amount INTEGER,
  p_mode TEXT DEFAULT 'SET',
  p_user_id TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS TABLE ("variantId" TEXT, "stock" INTEGER, "delta" INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_row RECORD;
  v_next INTEGER;
  v_delta INTEGER;
BEGIN
  SELECT v."id", v."stock", v."mlSize", p."name" AS product_name, COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
  INTO v_row
  FROM "Variant" v
  JOIN "Product" p ON p."id" = v."productId"
  WHERE v."id" = p_variant_id
  FOR UPDATE OF v;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant % not found', p_variant_id;
  END IF;

  IF v_row.stock_mode <> 'BOTTLES' THEN
    RAISE EXCEPTION 'Use ML pool stock adjustment for attar "%"', v_row.product_name;
  END IF;

  IF UPPER(COALESCE(p_mode, 'SET')) = 'DELTA' THEN
    v_next := COALESCE(v_row."stock", 0) + p_amount;
    v_delta := p_amount;
  ELSE
    v_next := p_amount;
    v_delta := p_amount - COALESCE(v_row."stock", 0);
  END IF;

  IF v_next < 0 THEN
    RAISE EXCEPTION 'Insufficient bottle pieces for % (%) (available: % pcs)',
      v_row.product_name, v_row."mlSize", COALESCE(v_row."stock", 0);
  END IF;

  UPDATE "Variant"
  SET "stock" = v_next, "updatedAt" = NOW()
  WHERE "id" = p_variant_id;

  IF v_delta <> 0 THEN
    INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
    VALUES (
      p_variant_id,
      v_delta,
      v_next,
      'MANUAL_ADJUST',
      'BTL-EDIT-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MISS'),
      p_user_id,
      COALESCE(
        NULLIF(TRIM(p_note), ''),
        'Bottle qty updated for ' || v_row."mlSize" || ' (' || COALESCE(v_row."stock", 0) || ' -> ' || v_next || ' pcs)'
      )
    );
  END IF;

  RETURN QUERY SELECT p_variant_id, v_next, v_delta;
END;
$$;

-- 5. Dual-mode Counter Bill Creation ('ML_POOL' deducts ml, 'BOTTLES' deducts pcs)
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
  v_curr_pcs INTEGER;
  v_next_pcs INTEGER;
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

    SELECT v."id", v."productId", v."mlSize", v."sku", v."pricePaise",
           p."name" AS product_name, COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
    INTO v_variant
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE v."id" = (v_item->>'variantId');

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variant % not found', (v_item->>'variantId');
    END IF;

    IF v_variant.stock_mode = 'BOTTLES' THEN
      SELECT v."stock" INTO v_curr_pcs
      FROM "Variant" v
      WHERE v."id" = v_variant."id"
      FOR UPDATE;

      v_next_pcs := COALESCE(v_curr_pcs, 0) - v_qty;
      IF v_next_pcs < 0 THEN
        RAISE EXCEPTION 'Insufficient bottle stock for % (%). Needed: % pcs, Available: % pcs',
          v_variant.product_name, v_variant."mlSize", v_qty, COALESCE(v_curr_pcs, 0);
      END IF;

      UPDATE "Variant"
      SET "stock" = v_next_pcs, "updatedAt" = NOW()
      WHERE "id" = v_variant."id";

      v_subtotal_paise := v_subtotal_paise + (v_variant."pricePaise" * v_qty);

      INSERT INTO "BillItem" ("billId", "variantId", "productName", "mlSize", "sku", "qty", "unitPricePaise")
      VALUES (v_bill_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty, v_variant."pricePaise");

      INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
      VALUES (
        v_variant."id",
        -v_qty,
        v_next_pcs,
        'OFFLINE_SALE',
        v_bill_no,
        p_user_id,
        'POS bottle sale: ' || v_qty || ' x ' || v_variant."mlSize" || ' (-' || v_qty || ' pcs, ' || p_payment_mode::TEXT || ')'
      );
    ELSE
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
    END IF;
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

-- 6. Dual-mode Atomic Bill Cancel restoring bottles or ML pool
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
  v_row RECORD;
  v_restore_ml INTEGER;
  v_next_ml INTEGER;
  v_next_pcs INTEGER;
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
    SELECT v."productId", COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
    INTO v_row
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE v."id" = v_item."variantId";

    IF FOUND THEN
      IF v_row.stock_mode = 'BOTTLES' THEN
        UPDATE "Variant"
        SET "stock" = "stock" + v_item."qty", "updatedAt" = NOW()
        WHERE "id" = v_item."variantId"
        RETURNING "stock" INTO v_next_pcs;

        INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
        VALUES (
          v_item."variantId",
          v_item."qty",
          v_next_pcs,
          'CANCEL_RETURN',
          v_bill."billNo",
          p_user_id,
          'Bottles restored on bill cancel (+' || v_item."qty" || ' pcs)'
        );
      ELSE
        v_restore_ml := parse_ml_amount(v_item."mlSize") * v_item."qty";

        UPDATE "Product"
        SET "stockMl" = "stockMl" + v_restore_ml, "updatedAt" = NOW()
        WHERE "id" = v_row."productId"
        RETURNING "stockMl" INTO v_next_ml;

        PERFORM sync_product_variant_stocks(v_row."productId");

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
    END IF;
  END LOOP;

  UPDATE "Bill" SET "isCancelled" = true WHERE "id" = p_bill_id;
END;
$$;

-- 7. Dual-mode Online Order Creation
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
  v_curr_pcs INTEGER;
  v_next_pcs INTEGER;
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
    SELECT v."id", v."productId", v."mlSize", v."sku", v."pricePaise",
           p."name" AS product_name, COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
    INTO v_variant
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE v."id" = (v_item->>'variantId');

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant % not found', (v_item->>'variantId');
    END IF;

    IF v_variant.stock_mode = 'BOTTLES' THEN
      SELECT v."stock" INTO v_curr_pcs
      FROM "Variant" v
      WHERE v."id" = v_variant."id"
      FOR UPDATE;

      v_next_pcs := COALESCE(v_curr_pcs, 0) - v_qty;
      IF v_next_pcs < 0 THEN
        RAISE EXCEPTION 'Insufficient bottle stock for % (%). Available: % pcs',
          v_variant.product_name, v_variant."mlSize", COALESCE(v_curr_pcs, 0);
      END IF;

      UPDATE "Variant"
      SET "stock" = v_next_pcs, "updatedAt" = NOW()
      WHERE "id" = v_variant."id";

      INSERT INTO "OrderItem" ("orderId", "variantId", "productName", "mlSize", "sku", "qty", "unitPricePaise")
      VALUES (v_order_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty, v_variant."pricePaise");

      INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "note")
      VALUES (
        v_variant."id",
        -v_qty,
        v_next_pcs,
        'ONLINE_SALE',
        v_order_no,
        'Website bottle order (' || v_qty || ' x ' || v_variant."mlSize" || ', -' || v_qty || ' pcs) by ' || p_customer_name
      );
    ELSE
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
    END IF;
  END LOOP;

  IF NULLIF(TRIM(COALESCE(p_coupon_code, '')), '') IS NOT NULL THEN
    UPDATE "Coupon" SET "usageCount" = "usageCount" + 1 WHERE "code" = UPPER(TRIM(p_coupon_code));
  END IF;

  RETURN v_order_id;
END;
$$;

-- 8. Dual-mode Online Order Cancel / Refund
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
  v_row RECORD;
  v_restore_ml INTEGER;
  v_next_ml INTEGER;
  v_next_pcs INTEGER;
BEGIN
  SELECT * INTO v_order FROM "Order" WHERE "id" = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id;
  END IF;

  IF p_next_status = 'CANCELLED' AND v_order."orderStatus" <> 'CANCELLED' THEN
    FOR v_item IN SELECT * FROM "OrderItem" WHERE "orderId" = p_order_id
    LOOP
      SELECT v."productId", COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
      INTO v_row
      FROM "Variant" v
      JOIN "Product" p ON p."id" = v."productId"
      WHERE v."id" = v_item."variantId";

      IF FOUND THEN
        IF v_row.stock_mode = 'BOTTLES' THEN
          UPDATE "Variant"
          SET "stock" = "stock" + v_item."qty", "updatedAt" = NOW()
          WHERE "id" = v_item."variantId"
          RETURNING "stock" INTO v_next_pcs;

          INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
          VALUES (
            v_item."variantId",
            v_item."qty",
            v_next_pcs,
            'CANCEL_RETURN',
            v_order."orderNo",
            p_user_id,
            'Bottles restored on order cancellation (+' || v_item."qty" || ' pcs)'
          );
        ELSE
          v_restore_ml := parse_ml_amount(v_item."mlSize") * v_item."qty";

          UPDATE "Product"
          SET "stockMl" = "stockMl" + v_restore_ml, "updatedAt" = NOW()
          WHERE "id" = v_row."productId"
          RETURNING "stockMl" INTO v_next_ml;

          PERFORM sync_product_variant_stocks(v_row."productId");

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

-- 9. Permissions & PostgREST schema reload
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;

GRANT EXECUTE ON FUNCTION adjust_bottle_stock_tx(TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';

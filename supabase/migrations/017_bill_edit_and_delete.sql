-- ============================================================
-- AMIN PERFUMES — SUPABASE MIGRATION 017 (BILL EDIT & DELETE + STOCK RESTORE)
-- Run ONLY this file in Supabase Dashboard -> SQL Editor -> New Query
-- Adds atomic delete_bill_tx and update_bill_tx RPC functions that
-- cleanly restore or adjust ML_POOL / BOTTLES / ITEMS inventory & StockLedger.
-- ============================================================

-- 1. Atomic Bill Delete (restores stock if bill was active, then deletes Bill + BillItem)
CREATE OR REPLACE FUNCTION delete_bill_tx(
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

  IF NOT COALESCE(v_bill."isCancelled", false) THEN
    FOR v_item IN SELECT * FROM "BillItem" WHERE "billId" = p_bill_id
    LOOP
      SELECT v."productId", COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
      INTO v_row
      FROM "Variant" v
      JOIN "Product" p ON p."id" = v."productId"
      WHERE v."id" = v_item."variantId";

      IF FOUND THEN
        IF v_row.stock_mode IN ('BOTTLES', 'ITEMS') THEN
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
            'Stock restored on bill delete (+' || v_item."qty" || ' pcs)'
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
            'ML restored on bill delete (+' || v_restore_ml || 'ml)'
          );
        END IF;
      END IF;
    END LOOP;
  END IF;

  DELETE FROM "Bill" WHERE "id" = p_bill_id;
END;
$$;

-- 2. Atomic Bill Edit (restores prior items, replaces BillItem rows, deducts new stock, updates totals)
CREATE OR REPLACE FUNCTION update_bill_tx(
  p_bill_id TEXT,
  p_user_id TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_items JSONB,
  p_discount_paise INTEGER,
  p_overall_discount_paise INTEGER,
  p_overall_discount_percent NUMERIC,
  p_overall_discount_flat_paise INTEGER,
  p_payment_mode "OfflinePaymentMode",
  p_cash_amount_paise INTEGER DEFAULT NULL,
  p_upi_amount_paise INTEGER DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_bill RECORD;
  v_old_item RECORD;
  v_row RECORD;
  v_item JSONB;
  v_variant RECORD;
  v_qty INTEGER;
  v_restore_ml INTEGER;
  v_sold_ml INTEGER;
  v_curr_ml INTEGER;
  v_next_ml INTEGER;
  v_curr_pcs INTEGER;
  v_next_pcs INTEGER;
  v_clean_phone TEXT;
  v_customer_id TEXT := NULL;
  v_line_gross_paise INTEGER;
  v_item_pct NUMERIC(5,2);
  v_item_flat_paise INTEGER;
  v_item_disc_paise INTEGER;
  v_subtotal_paise INTEGER := 0;
  v_item_discounts_paise INTEGER := 0;
  v_after_items_paise INTEGER := 0;
  v_overall_disc_paise INTEGER := 0;
  v_discount_clamped INTEGER := 0;
  v_total_paise INTEGER := 0;
BEGIN
  SELECT * INTO v_bill FROM "Bill" WHERE "id" = p_bill_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill % not found', p_bill_id;
  END IF;

  IF NOT COALESCE(v_bill."isCancelled", false) THEN
    FOR v_old_item IN SELECT * FROM "BillItem" WHERE "billId" = p_bill_id
    LOOP
      SELECT v."productId", COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
      INTO v_row
      FROM "Variant" v
      JOIN "Product" p ON p."id" = v."productId"
      WHERE v."id" = v_old_item."variantId";

      IF FOUND THEN
        IF v_row.stock_mode IN ('BOTTLES', 'ITEMS') THEN
          UPDATE "Variant"
          SET "stock" = "stock" + v_old_item."qty", "updatedAt" = NOW()
          WHERE "id" = v_old_item."variantId";
        ELSE
          v_restore_ml := parse_ml_amount(v_old_item."mlSize") * v_old_item."qty";
          UPDATE "Product"
          SET "stockMl" = "stockMl" + v_restore_ml, "updatedAt" = NOW()
          WHERE "id" = v_row."productId";
          PERFORM sync_product_variant_stocks(v_row."productId");
        END IF;
      END IF;
    END LOOP;
  END IF;

  DELETE FROM "BillItem" WHERE "billId" = p_bill_id;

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

    v_line_gross_paise := COALESCE(v_variant."pricePaise", 0) * v_qty;
    v_item_pct := LEAST(100, GREATEST(0, COALESCE(NULLIF(v_item->>'discountPercent', '')::NUMERIC, 0)));
    v_item_flat_paise := GREATEST(0, COALESCE(NULLIF(v_item->>'discountFlatPaise', '')::INTEGER, 0));

    IF (v_item ? 'discountPaise') AND NULLIF(v_item->>'discountPaise', '') IS NOT NULL THEN
      v_item_disc_paise := LEAST(
        v_line_gross_paise,
        GREATEST(0, (v_item->>'discountPaise')::INTEGER)
      );
    ELSE
      v_item_disc_paise := LEAST(
        v_line_gross_paise,
        GREATEST(0, ROUND((v_line_gross_paise * v_item_pct) / 100.0)::INTEGER + v_item_flat_paise)
      );
    END IF;

    IF NOT COALESCE(v_bill."isCancelled", false) THEN
      IF v_variant.stock_mode IN ('BOTTLES', 'ITEMS') THEN
        SELECT v."stock" INTO v_curr_pcs
        FROM "Variant" v
        WHERE v."id" = v_variant."id"
        FOR UPDATE;

        v_next_pcs := COALESCE(v_curr_pcs, 0) - v_qty;
        IF v_next_pcs < 0 THEN
          RAISE EXCEPTION 'Insufficient stock for % (%). Needed: % pcs, Available: % pcs',
            v_variant.product_name, v_variant."mlSize", v_qty, COALESCE(v_curr_pcs, 0);
        END IF;

        UPDATE "Variant"
        SET "stock" = v_next_pcs, "updatedAt" = NOW()
        WHERE "id" = v_variant."id";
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
      END IF;
    END IF;

    v_subtotal_paise := v_subtotal_paise + v_line_gross_paise;
    v_item_discounts_paise := v_item_discounts_paise + v_item_disc_paise;

    INSERT INTO "BillItem" (
      "billId", "variantId", "productName", "mlSize", "sku", "qty",
      "unitPricePaise", "discountPaise", "discountPercent", "discountFlatPaise"
    )
    VALUES (
      p_bill_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty,
      v_variant."pricePaise", v_item_disc_paise, v_item_pct, v_item_flat_paise
    );
  END LOOP;

  v_clean_phone := RIGHT(REGEXP_REPLACE(COALESCE(p_customer_phone, ''), '\D', '', 'g'), 10);
  IF LENGTH(v_clean_phone) = 10 THEN
    INSERT INTO "Customer" ("name", "phone")
    VALUES (COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Guest'), v_clean_phone)
    ON CONFLICT ("phone") DO NOTHING;
    SELECT c."id" INTO v_customer_id FROM "Customer" c WHERE c."phone" = v_clean_phone;
  END IF;

  v_after_items_paise := GREATEST(0, v_subtotal_paise - v_item_discounts_paise);
  v_overall_disc_paise := LEAST(
    v_after_items_paise,
    GREATEST(0, COALESCE(p_overall_discount_paise, GREATEST(0, COALESCE(p_discount_paise, 0) - v_item_discounts_paise)))
  );
  v_discount_clamped := v_item_discounts_paise + v_overall_disc_paise;
  v_total_paise := GREATEST(0, v_subtotal_paise - v_discount_clamped);

  UPDATE "Bill"
  SET "customerId" = v_customer_id,
      "customerName" = COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Guest'),
      "customerPhone" = COALESCE(NULLIF(v_clean_phone, ''), COALESCE(NULLIF(TRIM(p_customer_phone), ''), 'Walk-in')),
      "subtotalPaise" = v_subtotal_paise,
      "discountPaise" = v_discount_clamped,
      "overallDiscountPaise" = v_overall_disc_paise,
      "overallDiscountPercent" = LEAST(100, GREATEST(0, COALESCE(p_overall_discount_percent, 0))),
      "overallDiscountFlatPaise" = GREATEST(0, COALESCE(p_overall_discount_flat_paise, 0)),
      "totalPaise" = v_total_paise,
      "paymentMode" = p_payment_mode,
      "cashAmountPaise" = CASE WHEN p_payment_mode = 'SPLIT' THEN p_cash_amount_paise ELSE NULL END,
      "upiAmountPaise" = CASE WHEN p_payment_mode = 'SPLIT' THEN p_upi_amount_paise ELSE NULL END,
      "note" = NULLIF(TRIM(COALESCE(p_note, '')), '')
  WHERE "id" = p_bill_id;

  RETURN p_bill_id;
END;
$$;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;

NOTIFY pgrst, 'reload schema';


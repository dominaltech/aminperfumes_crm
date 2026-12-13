-- ============================================================
-- AMIN PERFUMES — SUPABASE MIGRATION 005 (CRM PRODUCTION CRUD ENHANCEMENTS)
-- Run ONLY this file in Supabase Dashboard -> SQL Editor -> New Query
-- Adds optional Customer email/notes, Bill notes, and service_role grants
-- ============================================================

ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "notes" TEXT;

ALTER TABLE "Bill"
  ADD COLUMN IF NOT EXISTS "note" TEXT;

CREATE INDEX IF NOT EXISTS "Customer_name_idx" ON "Customer"("name");

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;

NOTIFY pgrst, 'reload schema';


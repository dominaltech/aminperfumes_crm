-- ============================================================================
-- Migration 008: Update Owner Display Name to Mudassar Shaikh
-- Safe idempotent SQL update (preserves existing login ID & password hash)
-- ============================================================================

UPDATE "User"
SET "name" = 'Mudassar Shaikh',
    "updatedAt" = now()
WHERE "role" = 'ADMIN'
  AND ("id" = 'usr-admin-1' OR "name" ILIKE 'Amin Khan%');

NOTIFY pgrst, 'reload schema';


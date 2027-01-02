-- Add admin sub-role and granular permission array for multi-admin access control
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "admin_sub_role" TEXT,
  ADD COLUMN IF NOT EXISTS "admin_permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

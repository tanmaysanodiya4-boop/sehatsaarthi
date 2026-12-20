-- ============================================================================
-- Migration 001: Extensions and Shared Helper Functions
-- ============================================================================
-- Purpose:
--   Sets up PostgreSQL extensions and reusable utility functions used across
--   all modules (timestamps, geolocation distance, and role checks).
--
-- Notes for Beginners:
--   - UUID primary keys use gen_random_uuid() (built into Postgres 13+ / Supabase).
--   - We use plain latitude/longitude + Haversine formula so distance search
--     works on every Supabase project with zero extra GIS setup.
-- ============================================================================

-- Enable cryptographic helpers (hashing, random bytes, optional symmetric encryption)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Trigger function: automatically update `updated_at` whenever a row changes
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_updated_at() IS
    'Automatically sets updated_at to the current UTC timestamp on row UPDATE.';

-- ----------------------------------------------------------------------------
-- Helper function: detect trusted backend / platform admin execution context
-- ----------------------------------------------------------------------------
-- SECURITY INVOKER so `current_user` and `auth.role()` accurately reflect the caller.
-- Regular `anon` and `authenticated` users ALWAYS evaluate to FALSE.
CREATE OR REPLACE FUNCTION public.is_platform_service_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT COALESCE(auth.role(), '') = 'service_role'
        OR current_user IN ('postgres', 'supabase_admin');
$$;

COMMENT ON FUNCTION public.is_platform_service_role() IS
    'Returns TRUE only for Supabase service_role or database migration/admin roles.';

-- ----------------------------------------------------------------------------
-- Helper function: Haversine distance in kilometers between two coordinates
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.haversine_distance_km(
    lat1 DOUBLE PRECISION,
    lon1 DOUBLE PRECISION,
    lat2 DOUBLE PRECISION,
    lon2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN NULL
        ELSE 6371.0 * 2.0 * asin(
            sqrt(
                LEAST(
                    1.0,
                    power(sin(radians((lat2 - lat1) / 2.0)), 2)
                    + cos(radians(lat1))
                    * cos(radians(lat2))
                    * power(sin(radians((lon2 - lon1) / 2.0)), 2)
                )
            )
        )
    END;
$$;

COMMENT ON FUNCTION public.haversine_distance_km(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) IS
    'Calculates great-circle distance in kilometers between two latitude/longitude points.';

-- ----------------------------------------------------------------------------
-- Trigger function: prevent non-privileged users from self-verifying records
-- ----------------------------------------------------------------------------
-- Used on hospitals, doctors, hospital_rooms, and hospital_prices so hospital
-- admins can submit/edit data as pending/unverified, while only trusted
-- platform verification (service_role) can mark records as `verified`.
CREATE OR REPLACE FUNCTION public.guard_verification_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
    IF public.is_platform_service_role() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.verification_status = 'verified' THEN
            RAISE EXCEPTION 'Only platform verification (service_role) can set verification_status to verified.';
        END IF;
        NEW.verified_at := NULL;
        NEW.verified_by := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.verification_status = 'verified'
           AND OLD.verification_status IS DISTINCT FROM 'verified' THEN
            RAISE EXCEPTION 'Only platform verification (service_role) can mark a record as verified.';
        END IF;

        IF (NEW.verified_at IS DISTINCT FROM OLD.verified_at)
           OR (NEW.verified_by IS DISTINCT FROM OLD.verified_by) THEN
            RAISE EXCEPTION 'Only platform verification (service_role) can modify verified_at or verified_by.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.guard_verification_status() IS
    'Blocks regular users and hospital admins from marking records as verified or altering verification metadata.';

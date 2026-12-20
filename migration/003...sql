-- ============================================================================
-- Migration 003: Hospitals, Admins, Rooms & Inventory (Module B - Part 1)
-- ============================================================================
-- Tables created:
--   1. public.specialties     - Normalized medical specialties lookup
--   2. public.hospitals       - Hospital/clinic/diagnostic center directory
--   3. public.hospital_admins - Authorization map (auth.users -> hospitals)
--   4. public.hospital_rooms  - Room categories & published daily rates
--   5. public.room_inventory  - Live bed availability counts per room category
--
-- Note: `hospital_facilities` and `hospital_services` are added in Phase 2
--       (per the phased implementation plan).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. specialties (shared lookup to prevent spelling mismatches)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.specialties (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    specialty_code TEXT NOT NULL UNIQUE CHECK (specialty_code ~ '^[a-z0-9_]+$'),
    specialty_name TEXT NOT NULL UNIQUE CHECK (char_length(trim(specialty_name)) >= 2),
    description    TEXT,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.specialties IS
    'Standardized list of medical specialties shared across doctors, hospitals, emergencies, and insurance.';

DROP TRIGGER IF EXISTS trg_specialties_updated_at ON public.specialties;
CREATE TRIGGER trg_specialties_updated_at
    BEFORE UPDATE ON public.specialties
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. hospitals
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospitals (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                 TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
    slug                 TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
    facility_type        TEXT NOT NULL DEFAULT 'hospital' CHECK (facility_type IN ('hospital', 'clinic', 'diagnostic_center')),
    ownership_type       TEXT NOT NULL DEFAULT 'private' CHECK (ownership_type IN ('private', 'public', 'trust', 'charitable', 'other')),
    tier_classification  TEXT CHECK (tier_classification IS NULL OR tier_classification IN ('tier_1', 'tier_2', 'tier_3')),
    address_line1        TEXT NOT NULL,
    address_line2        TEXT,
    city                 TEXT NOT NULL,
    state                TEXT NOT NULL,
    pincode              TEXT CHECK (pincode IS NULL OR pincode ~ '^[1-9][0-9]{5}$'),
    latitude             DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
    longitude            DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
    specialties_summary  TEXT[] NOT NULL DEFAULT '{}',
    phone_primary        TEXT,
    phone_emergency      TEXT,
    email                TEXT,
    website              TEXT,
    operating_hours      JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_24x7              BOOLEAN NOT NULL DEFAULT FALSE,
    emergency_available  BOOLEAN NOT NULL DEFAULT FALSE,
    verification_status  TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'suspended', 'rejected')),
    verified_at          TIMESTAMPTZ,
    verified_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_hospitals_coords_pair CHECK ((latitude IS NULL) = (longitude IS NULL))
);

COMMENT ON TABLE public.hospitals IS
    'Healthcare facilities (hospitals, clinics, diagnostic centers). Supports Tier 1/2/3 classification and demo flags.';

DROP TRIGGER IF EXISTS trg_hospitals_updated_at ON public.hospitals;
CREATE TRIGGER trg_hospitals_updated_at
    BEFORE UPDATE ON public.hospitals
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hospitals_guard_verification ON public.hospitals;
CREATE TRIGGER trg_hospitals_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospitals
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 3. hospital_admins
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_admins (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role        TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'billing_staff', 'emergency_desk', 'staff')),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    invited_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_hospital_admins_hospital_user UNIQUE (hospital_id, user_id)
);

COMMENT ON TABLE public.hospital_admins IS
    'Maps Supabase auth users to the specific hospitals and roles they are authorized to manage.';

DROP TRIGGER IF EXISTS trg_hospital_admins_updated_at ON public.hospital_admins;
CREATE TRIGGER trg_hospital_admins_updated_at
    BEFORE UPDATE ON public.hospital_admins
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- SECURITY DEFINER helper avoids infinite RLS recursion on hospital_admins
CREATE OR REPLACE FUNCTION public.is_hospital_admin(
    target_hospital_id UUID,
    allowed_roles TEXT[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.hospital_admins ha
        WHERE ha.hospital_id = target_hospital_id
          AND ha.user_id = auth.uid()
          AND ha.is_active = TRUE
          AND (allowed_roles IS NULL OR ha.role = ANY(allowed_roles))
    );
$$;

COMMENT ON FUNCTION public.is_hospital_admin(UUID, TEXT[]) IS
    'Returns TRUE if the authenticated user is an active admin of target_hospital_id (optionally matching allowed_roles).';

-- ----------------------------------------------------------------------------
-- 4. hospital_rooms
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_rooms (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id         UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    category_name       TEXT NOT NULL CHECK (char_length(trim(category_name)) >= 2),
    room_type           TEXT NOT NULL CHECK (room_type IN ('general_ward', 'semi_private', 'private_non_ac', 'private_ac', 'deluxe', 'icu', 'hdu', 'nicu', 'picu', 'ccu', 'daycare', 'other')),
    daily_rate          NUMERIC(12, 2) NOT NULL CHECK (daily_rate >= 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    amenities           TEXT[] NOT NULL DEFAULT '{}',
    description         TEXT,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at         TIMESTAMPTZ,
    verified_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    last_updated_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_hospital_rooms_category UNIQUE (hospital_id, category_name)
);

COMMENT ON TABLE public.hospital_rooms IS
    'Room categories and published daily room charges per hospital.';

DROP TRIGGER IF EXISTS trg_hospital_rooms_updated_at ON public.hospital_rooms;
CREATE TRIGGER trg_hospital_rooms_updated_at
    BEFORE UPDATE ON public.hospital_rooms
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hospital_rooms_guard_verification ON public.hospital_rooms;
CREATE TRIGGER trg_hospital_rooms_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospital_rooms
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 5. room_inventory
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_inventory (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_room_id UUID NOT NULL UNIQUE REFERENCES public.hospital_rooms(id) ON DELETE CASCADE,
    hospital_id      UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    total_beds       INTEGER NOT NULL DEFAULT 0 CHECK (total_beds >= 0),
    available_beds   INTEGER NOT NULL DEFAULT 0 CHECK (available_beds >= 0),
    occupied_beds    INTEGER NOT NULL DEFAULT 0 CHECK (occupied_beds >= 0),
    reserved_beds    INTEGER NOT NULL DEFAULT 0 CHECK (reserved_beds >= 0),
    maintenance_beds INTEGER NOT NULL DEFAULT 0 CHECK (maintenance_beds >= 0),
    last_updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_room_inventory_totals CHECK (
        available_beds + occupied_beds + reserved_beds + maintenance_beds <= total_beds
    )
);

COMMENT ON TABLE public.room_inventory IS
    'Live bed availability counts per hospital room category with non-negative and total-capacity constraints.';

-- Ensure room_inventory.hospital_id always matches hospital_rooms.hospital_id
CREATE OR REPLACE FUNCTION public.validate_room_inventory_hospital()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    room_hospital_id UUID;
BEGIN
    SELECT hr.hospital_id INTO room_hospital_id
    FROM public.hospital_rooms hr
    WHERE hr.id = NEW.hospital_room_id;

    IF room_hospital_id IS NULL THEN
        RAISE EXCEPTION 'Referenced hospital_room_id % does not exist.', NEW.hospital_room_id;
    END IF;

    IF NEW.hospital_id <> room_hospital_id THEN
        RAISE EXCEPTION 'room_inventory.hospital_id (%) must match hospital_rooms.hospital_id (%).',
            NEW.hospital_id, room_hospital_id;
    END IF;

    NEW.last_updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_room_inventory_validate_hospital ON public.room_inventory;
CREATE TRIGGER trg_room_inventory_validate_hospital
    BEFORE INSERT OR UPDATE ON public.room_inventory
    FOR EACH ROW EXECUTE FUNCTION public.validate_room_inventory_hospital();

DROP TRIGGER IF EXISTS trg_room_inventory_updated_at ON public.room_inventory;
CREATE TRIGGER trg_room_inventory_updated_at
    BEFORE UPDATE ON public.room_inventory
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_hospitals_city_state ON public.hospitals(city, state);
CREATE INDEX IF NOT EXISTS idx_hospitals_status_active ON public.hospitals(verification_status, is_active);
CREATE INDEX IF NOT EXISTS idx_hospitals_emergency ON public.hospitals(emergency_available, verification_status) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospitals_lat_lng ON public.hospitals(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hospital_admins_user_id ON public.hospital_admins(user_id) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospital_admins_hospital_id ON public.hospital_admins(hospital_id) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospital_rooms_hospital_type ON public.hospital_rooms(hospital_id, room_type) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_room_inventory_hospital_avail ON public.room_inventory(hospital_id, available_beds);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.specialties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_inventory ENABLE ROW LEVEL SECURITY;

-- specialties: public read of active items; platform service_role manages catalog
DROP POLICY IF EXISTS specialties_select_public ON public.specialties;
CREATE POLICY specialties_select_public ON public.specialties
    FOR SELECT TO anon, authenticated
    USING (is_active = TRUE);

-- hospitals: public sees active verified hospitals; admins see/edit own hospital
DROP POLICY IF EXISTS hospitals_select_public_verified ON public.hospitals;
CREATE POLICY hospitals_select_public_verified ON public.hospitals
    FOR SELECT TO anon, authenticated
    USING (
        (verification_status = 'verified' AND is_active = TRUE)
        OR public.is_hospital_admin(id)
    );

DROP POLICY IF EXISTS hospitals_update_admin ON public.hospitals;
CREATE POLICY hospitals_update_admin ON public.hospitals
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(id, ARRAY['owner', 'admin']))
    WITH CHECK (public.is_hospital_admin(id, ARRAY['owner', 'admin']));

-- Note: Creating new hospitals and approving verification_status is performed via
-- trusted backend (service_role) so untrusted users cannot spam fake hospitals.

-- hospital_admins: users see their own memberships; owners/admins manage their own hospital
DROP POLICY IF EXISTS hospital_admins_select_own_or_admin ON public.hospital_admins;
CREATE POLICY hospital_admins_select_own_or_admin ON public.hospital_admins
    FOR SELECT TO authenticated
    USING (
        user_id = auth.uid()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin'])
    );

DROP POLICY IF EXISTS hospital_admins_insert_owner ON public.hospital_admins;
CREATE POLICY hospital_admins_insert_owner ON public.hospital_admins
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_hospital_admin(hospital_id, ARRAY['owner'])
        OR (
            public.is_hospital_admin(hospital_id, ARRAY['admin'])
            AND role <> 'owner'
        )
    );

DROP POLICY IF EXISTS hospital_admins_update_owner ON public.hospital_admins;
CREATE POLICY hospital_admins_update_owner ON public.hospital_admins
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner']));

DROP POLICY IF EXISTS hospital_admins_delete_owner ON public.hospital_admins;
CREATE POLICY hospital_admins_delete_owner ON public.hospital_admins
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner']));

-- hospital_rooms: public reads active rooms of verified hospitals; hospital admins manage own
DROP POLICY IF EXISTS hospital_rooms_select_public_or_admin ON public.hospital_rooms;
CREATE POLICY hospital_rooms_select_public_or_admin ON public.hospital_rooms
    FOR SELECT TO anon, authenticated
    USING (
        (
            is_active = TRUE
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.verification_status = 'verified'
                  AND h.is_active = TRUE
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS hospital_rooms_insert_admin ON public.hospital_rooms;
CREATE POLICY hospital_rooms_insert_admin ON public.hospital_rooms
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_rooms_update_admin ON public.hospital_rooms;
CREATE POLICY hospital_rooms_update_admin ON public.hospital_rooms
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_rooms_delete_admin ON public.hospital_rooms;
CREATE POLICY hospital_rooms_delete_admin ON public.hospital_rooms
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- room_inventory: public reads inventory of verified hospitals; admins/emergency desk update
DROP POLICY IF EXISTS room_inventory_select_public_or_admin ON public.room_inventory;
CREATE POLICY room_inventory_select_public_or_admin ON public.room_inventory
    FOR SELECT TO anon, authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.hospitals h
            WHERE h.id = hospital_id
              AND h.verification_status = 'verified'
              AND h.is_active = TRUE
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS room_inventory_insert_admin ON public.room_inventory;
CREATE POLICY room_inventory_insert_admin ON public.room_inventory
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'emergency_desk', 'staff']));

DROP POLICY IF EXISTS room_inventory_update_admin ON public.room_inventory;
CREATE POLICY room_inventory_update_admin ON public.room_inventory
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'emergency_desk', 'staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'emergency_desk', 'staff']));

DROP POLICY IF EXISTS room_inventory_delete_admin ON public.room_inventory;
CREATE POLICY room_inventory_delete_admin ON public.room_inventory
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

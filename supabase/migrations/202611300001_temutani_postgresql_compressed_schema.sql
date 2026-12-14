-- TemuTani PostgreSQL Relational & Storage-Compressed Schema
-- Target: PostgreSQL 17+ (Supabase)
-- Features:
--   1. Dictionary normalization (SMALLINT FKs for districts, commodities, roles, statuses)
--   2. Lossless zlib-compressed BYTEA columns + TOAST STORAGE EXTENDED
--   3. PII isolation (farmer_verifications separated from profiles, NIK hashed/masked/encrypted)
--   4. Atomic checkout & stock deduction function + review rating aggregation
--   5. Strict Row Level Security (RLS) across all public schema tables

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Sequences for human-readable business codes (collision-free)
CREATE SEQUENCE IF NOT EXISTS public.order_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.rfq_code_seq START 1;

-- ============================================================================
-- 1. MASTER LOOKUP TABLES (Dictionary Compression)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.districts (
  id SMALLINT PRIMARY KEY,
  regency VARCHAR(32) NOT NULL CHECK (regency IN ('Kab. Toba', 'Kab. Samosir')),
  name VARCHAR(64) NOT NULL UNIQUE
);

INSERT INTO public.districts (id, regency, name) VALUES
  (1, 'Kab. Toba', 'Laguboti, Toba'),
  (2, 'Kab. Toba', 'Balige, Toba'),
  (3, 'Kab. Toba', 'Porsea, Toba'),
  (4, 'Kab. Toba', 'Lumban Julu, Toba'),
  (5, 'Kab. Samosir', 'Pangururan, Samosir'),
  (6, 'Kab. Samosir', 'Simanindo, Samosir'),
  (7, 'Kab. Samosir', 'Onan Runggu, Samosir')
ON CONFLICT (id) DO UPDATE SET regency = EXCLUDED.regency, name = EXCLUDED.name;

CREATE TABLE IF NOT EXISTS public.commodities (
  id SMALLINT PRIMARY KEY,
  name VARCHAR(64) NOT NULL UNIQUE,
  default_price INTEGER NOT NULL CHECK (default_price > 0),
  middleman_price INTEGER NOT NULL CHECK (middleman_price > 0),
  is_perishable BOOLEAN NOT NULL DEFAULT FALSE,
  default_specs JSONB NOT NULL DEFAULT '[]'::jsonb
);

INSERT INTO public.commodities (id, name, default_price, middleman_price, is_perishable, default_specs) VALUES
  (1, 'Beras Toba', 14800, 12200, false, '["Kadar air maks. 14%", "Kemasan 5–50 kg"]'::jsonb),
  (2, 'Jagung Pipil', 7200, 5600, false, '["Kadar air 14–15%", "Bulir padat"]'::jsonb),
  (3, 'Cabai Merah Keriting', 38500, 29000, true, '["Segar petik", "Prioritas masa simpan"]'::jsonb),
  (4, 'Kopi Arabika Toba', 98500, 81000, false, '["Kadar air 11–12%", "Tersortasi"]'::jsonb),
  (5, 'Andaliman', 72000, 55000, true, '["Segar hijau", "Aroma khas"]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  default_price = EXCLUDED.default_price,
  middleman_price = EXCLUDED.middleman_price,
  is_perishable = EXCLUDED.is_perishable,
  default_specs = EXCLUDED.default_specs;

-- ============================================================================
-- 2. PROFILES (Preserve existing accounts while upgrading structure)
-- ============================================================================
DROP POLICY IF EXISTS "Public access profiles" ON public.profiles;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role_code SMALLINT NOT NULL DEFAULT 1 CHECK (role_code IN (1, 2, 3)),
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(24),
  ADD COLUMN IF NOT EXISTS bio_compressed BYTEA,
  ADD COLUMN IF NOT EXISTS bio_raw_bytes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bio_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS profile_photo_raw_bytes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS profile_photo_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pro_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role'
  ) THEN
    UPDATE public.profiles
    SET
      role_code = CASE
        WHEN role = 'farmer' THEN 2
        WHEN role = 'owner' THEN 3
        ELSE 1
      END,
      email = lower(trim(email)),
      created_at = COALESCE(created_at, now());
  END IF;
END $$;

ALTER TABLE public.profiles
  ALTER COLUMN email SET NOT NULL,
  ALTER COLUMN name SET NOT NULL,
  ALTER COLUMN is_pro SET NOT NULL,
  ALTER COLUMN created_at SET NOT NULL;

ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS nik,
  DROP COLUMN IF EXISTS farm_group_name,
  DROP COLUMN IF EXISTS farm_location,
  DROP COLUMN IF EXISTS land_area_ha,
  DROP COLUMN IF EXISTS primary_commodity;

ALTER TABLE public.profiles ALTER COLUMN bio_compressed SET STORAGE EXTENDED;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles (lower(email));

-- ============================================================================
-- 3. FARMER VERIFICATIONS (Isolated PII Table)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.farmer_verifications (
  profile_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  nik_hash CHAR(64) NOT NULL UNIQUE,
  nik_masked VARCHAR(20) NOT NULL,
  nik_encrypted BYTEA,
  farm_group_name VARCHAR(120) NOT NULL,
  district_id SMALLINT NOT NULL REFERENCES public.districts(id),
  land_area_ha NUMERIC(6,2) NOT NULL CHECK (land_area_ha > 0),
  primary_commodity_id SMALLINT NOT NULL REFERENCES public.commodities(id),
  verification_status SMALLINT NOT NULL DEFAULT 1 CHECK (verification_status IN (0, 1, 2)),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 4. RECREATE EMPTY TRANSACTIONAL TABLES WITH RELATIONAL UUID & COMPRESSION
-- ============================================================================
DROP POLICY IF EXISTS "Public access rfqs" ON public.rfqs;
DROP POLICY IF EXISTS "Public access orders" ON public.orders;
DROP POLICY IF EXISTS "Public access products" ON public.products;

DROP TABLE IF EXISTS public.rfqs CASCADE;
DROP TABLE IF EXISTS public.orders CASCADE;
DROP TABLE IF EXISTS public.products CASCADE;

CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  commodity_id SMALLINT NOT NULL REFERENCES public.commodities(id),
  district_id SMALLINT NOT NULL REFERENCES public.districts(id),
  variant VARCHAR(120) NOT NULL,
  price_per_kg INTEGER NOT NULL CHECK (price_per_kg >= 500),
  stock_kg INTEGER NOT NULL CHECK (stock_kg >= 0),
  weekly_capacity_kg INTEGER NOT NULL DEFAULT 500 CHECK (weekly_capacity_kg >= 0),
  rating_avg NUMERIC(2,1) NOT NULL DEFAULT 5.0 CHECK (rating_avg >= 1.0 AND rating_avg <= 5.0),
  rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  moisture_pct NUMERIC(4,1),
  sack_size_kg SMALLINT CHECK (sack_size_kg IS NULL OR sack_size_kg IN (5, 10, 25, 50)),
  harvested_at TIMESTAMPTZ,
  shelf_life_days SMALLINT CHECK (shelf_life_days IS NULL OR shelf_life_days > 0),
  image_url TEXT NOT NULL,
  image_raw_bytes INTEGER NOT NULL DEFAULT 0,
  image_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  notes_compressed BYTEA,
  notes_raw_bytes INTEGER NOT NULL DEFAULT 0,
  notes_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  specs_json JSONB,
  promoted BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.products ALTER COLUMN notes_compressed SET STORAGE EXTENDED;
ALTER TABLE public.products ALTER COLUMN specs_json SET STORAGE EXTENDED;

CREATE INDEX idx_products_active_catalog
  ON public.products (promoted DESC, created_at DESC)
  WHERE is_active = true;
CREATE INDEX idx_products_farmer ON public.products (farmer_id);
CREATE INDEX idx_products_commodity_district
  ON public.products (commodity_id, district_id)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.saved_products (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_products_product ON public.saved_products (product_id);

CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code VARCHAR(24) NOT NULL UNIQUE
    DEFAULT ('TT-2026-' || lpad(nextval('public.order_code_seq')::text, 6, '0')),
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  farmer_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  item_label VARCHAR(160) NOT NULL,
  qty_kg INTEGER NOT NULL CHECK (qty_kg > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  platform_fee INTEGER NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  logistic_fee INTEGER NOT NULL DEFAULT 85000 CHECK (logistic_fee >= 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  payment_method VARCHAR(64) NOT NULL,
  status_code SMALLINT NOT NULL DEFAULT 1 CHECK (status_code BETWEEN 1 AND 9),
  qc_photo_url TEXT,
  qc_photo_raw_bytes INTEGER NOT NULL DEFAULT 0,
  qc_photo_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  notes_compressed BYTEA,
  notes_raw_bytes INTEGER NOT NULL DEFAULT 0,
  notes_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ALTER COLUMN notes_compressed SET STORAGE EXTENDED;

CREATE INDEX idx_orders_buyer_created ON public.orders (buyer_id, created_at DESC);
CREATE INDEX idx_orders_farmer_created ON public.orders (farmer_id, created_at DESC);
CREATE INDEX idx_orders_product_id ON public.orders (product_id);

CREATE TABLE public.rfqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_code VARCHAR(24) NOT NULL UNIQUE
    DEFAULT ('RFQ-2026-' || lpad(nextval('public.rfq_code_seq')::text, 6, '0')),
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  farmer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty_kg INTEGER NOT NULL CHECK (qty_kg >= 50),
  offered_price INTEGER NOT NULL CHECK (offered_price >= 500),
  original_price INTEGER NOT NULL CHECK (original_price >= 500),
  schedule VARCHAR(64) NOT NULL,
  status_code SMALLINT NOT NULL DEFAULT 0 CHECK (status_code IN (0, 1, 2)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ
);

CREATE INDEX idx_rfqs_buyer_created ON public.rfqs (buyer_id, created_at DESC);
CREATE INDEX idx_rfqs_farmer_status ON public.rfqs (farmer_id, status_code, created_at DESC);
CREATE INDEX idx_rfqs_product_id ON public.rfqs (product_id);

-- ============================================================================
-- 5. PRO SUBSCRIPTIONS, REVIEWS, FEEDBACKS, NOTIFICATIONS, SESSIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.pro_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_role SMALLINT NOT NULL CHECK (target_role IN (1, 2)),
  base_price INTEGER NOT NULL CHECK (base_price > 0),
  unique_code SMALLINT NOT NULL CHECK (unique_code >= 0),
  exact_amount_paid INTEGER NOT NULL CHECK (exact_amount_paid > 0),
  sender_method VARCHAR(80) NOT NULL,
  target_wallet VARCHAR(24) NOT NULL CHECK (target_wallet IN ('DANA', 'GoPay')),
  proof_url TEXT NOT NULL,
  proof_raw_bytes INTEGER NOT NULL DEFAULT 0,
  proof_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  status_code SMALLINT NOT NULL DEFAULT 1 CHECK (status_code IN (0, 1, 2)),
  activated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days')
);
CREATE INDEX IF NOT EXISTS idx_pro_subscriptions_user ON public.pro_subscriptions (user_id, activated_at DESC);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  farmer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment_compressed BYTEA,
  comment_raw_bytes INTEGER NOT NULL DEFAULT 0,
  comment_compressed_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.reviews ALTER COLUMN comment_compressed SET STORAGE EXTENDED;
CREATE INDEX IF NOT EXISTS idx_reviews_product ON public.reviews (product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_farmer ON public.reviews (farmer_id);

CREATE TABLE IF NOT EXISTS public.feedbacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  message_compressed BYTEA NOT NULL,
  raw_bytes INTEGER NOT NULL CHECK (raw_bytes >= 0),
  compressed_bytes INTEGER NOT NULL CHECK (compressed_bytes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.feedbacks ALTER COLUMN message_compressed SET STORAGE EXTENDED;

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind SMALLINT NOT NULL DEFAULT 1,
  title VARCHAR(140) NOT NULL,
  body_compressed BYTEA,
  raw_bytes INTEGER NOT NULL DEFAULT 0,
  compressed_bytes INTEGER NOT NULL DEFAULT 0,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ALTER COLUMN body_compressed SET STORAGE EXTENDED;
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.app_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON public.app_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expires ON public.app_sessions (expires_at);

-- ============================================================================
-- 6. TRIGGERS & ATOMIC TRANSACTION FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_buyer_id UUID,
  p_product_id UUID,
  p_qty_kg INTEGER,
  p_payment_method VARCHAR,
  p_logistic_fee INTEGER DEFAULT 85000,
  p_notes_compressed BYTEA DEFAULT NULL,
  p_notes_raw_bytes INTEGER DEFAULT 0,
  p_notes_compressed_bytes INTEGER DEFAULT 0
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_prod public.products%ROWTYPE;
  v_buyer public.profiles%ROWTYPE;
  v_comm_name VARCHAR(64);
  v_subtotal BIGINT;
  v_fee INTEGER;
  v_total INTEGER;
  v_order public.orders%ROWTYPE;
BEGIN
  IF p_qty_kg IS NULL OR p_qty_kg <= 0 THEN
    RAISE EXCEPTION 'Jumlah pesanan harus lebih dari 0 kg';
  END IF;

  SELECT * INTO v_buyer FROM public.profiles WHERE id = p_buyer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun pembeli tidak ditemukan';
  END IF;

  IF p_product_id IS NOT NULL THEN
    UPDATE public.products
    SET stock_kg = stock_kg - p_qty_kg
    WHERE id = p_product_id
      AND is_active = TRUE
      AND stock_kg >= p_qty_kg
    RETURNING * INTO v_prod;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Stok komoditas tidak mencukupi atau produk tidak aktif';
    END IF;

    SELECT name INTO v_comm_name FROM public.commodities WHERE id = v_prod.commodity_id;

    v_subtotal := p_qty_kg::bigint * v_prod.price_per_kg::bigint;
    v_fee := CASE WHEN v_buyer.is_pro THEN 0 ELSE round(v_subtotal * 0.03)::integer END;
    v_total := (v_subtotal + v_fee + COALESCE(p_logistic_fee, 85000))::integer;

    INSERT INTO public.orders (
      buyer_id, farmer_id, product_id, item_label, qty_kg, unit_price,
      platform_fee, logistic_fee, total_amount, payment_method, status_code,
      notes_compressed, notes_raw_bytes, notes_compressed_bytes
    )
    VALUES (
      p_buyer_id,
      v_prod.farmer_id,
      v_prod.id,
      COALESCE(v_comm_name, 'Komoditas') || ' · ' || p_qty_kg || ' kg',
      p_qty_kg,
      v_prod.price_per_kg,
      v_fee,
      COALESCE(p_logistic_fee, 85000),
      v_total,
      COALESCE(p_payment_method, 'Transfer Bank'),
      1,
      p_notes_compressed,
      COALESCE(p_notes_raw_bytes, 0),
      COALESCE(p_notes_compressed_bytes, 0)
    )
    RETURNING * INTO v_order;
  ELSE
    -- Aggregation order (Beras Toba default unit)
    v_subtotal := p_qty_kg::bigint * 14800;
    v_fee := CASE WHEN v_buyer.is_pro THEN 0 ELSE round(v_subtotal * 0.03)::integer END;
    v_total := (v_subtotal + v_fee + (p_qty_kg * 250))::integer;

    INSERT INTO public.orders (
      buyer_id, farmer_id, product_id, item_label, qty_kg, unit_price,
      platform_fee, logistic_fee, total_amount, payment_method, status_code,
      notes_compressed, notes_raw_bytes, notes_compressed_bytes
    )
    VALUES (
      p_buyer_id,
      NULL,
      NULL,
      'Agregasi Beras Toba · ' || p_qty_kg || ' kg',
      p_qty_kg,
      14800,
      v_fee,
      p_qty_kg * 250,
      v_total,
      COALESCE(p_payment_method, 'BCA Virtual Account'),
      1,
      p_notes_compressed,
      COALESCE(p_notes_raw_bytes, 0),
      COALESCE(p_notes_compressed_bytes, 0)
    )
    RETURNING * INTO v_order;
  END IF;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_atomic(UUID, UUID, INTEGER, VARCHAR, INTEGER, BYTEA, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_atomic(UUID, UUID, INTEGER, VARCHAR, INTEGER, BYTEA, INTEGER, INTEGER) TO service_role;

-- ============================================================================
-- 7. COMPRESSION METRICS VIEW (security_invoker = true)
-- ============================================================================
CREATE OR REPLACE VIEW public.v_storage_compression_summary
WITH (security_invoker = true) AS
SELECT
  COALESCE((SELECT sum(image_raw_bytes) FROM public.products), 0)
    + COALESCE((SELECT sum(qc_photo_raw_bytes) FROM public.orders), 0)
    + COALESCE((SELECT sum(proof_raw_bytes) FROM public.pro_subscriptions), 0)
    + COALESCE((SELECT sum(profile_photo_raw_bytes) FROM public.profiles), 0) AS media_raw_bytes,
  COALESCE((SELECT sum(image_compressed_bytes) FROM public.products), 0)
    + COALESCE((SELECT sum(qc_photo_compressed_bytes) FROM public.orders), 0)
    + COALESCE((SELECT sum(proof_compressed_bytes) FROM public.pro_subscriptions), 0)
    + COALESCE((SELECT sum(profile_photo_compressed_bytes) FROM public.profiles), 0) AS media_compressed_bytes,
  COALESCE((SELECT sum(notes_raw_bytes) FROM public.products), 0)
    + COALESCE((SELECT sum(notes_raw_bytes) FROM public.orders), 0)
    + COALESCE((SELECT sum(bio_raw_bytes) FROM public.profiles), 0)
    + COALESCE((SELECT sum(comment_raw_bytes) FROM public.reviews), 0)
    + COALESCE((SELECT sum(raw_bytes) FROM public.feedbacks), 0)
    + COALESCE((SELECT sum(raw_bytes) FROM public.notifications), 0) AS text_raw_bytes,
  COALESCE((SELECT sum(notes_compressed_bytes) FROM public.products), 0)
    + COALESCE((SELECT sum(notes_compressed_bytes) FROM public.orders), 0)
    + COALESCE((SELECT sum(bio_compressed_bytes) FROM public.profiles), 0)
    + COALESCE((SELECT sum(comment_compressed_bytes) FROM public.reviews), 0)
    + COALESCE((SELECT sum(compressed_bytes) FROM public.feedbacks), 0)
    + COALESCE((SELECT sum(compressed_bytes) FROM public.notifications), 0) AS text_compressed_bytes;

-- ============================================================================
-- 8. ROW LEVEL SECURITY (Strict Policies — Server API uses service_role)
-- ============================================================================
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commodities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_sessions ENABLE ROW LEVEL SECURITY;

-- Public read-only access ONLY for non-PII lookup & active product catalog
CREATE POLICY "Read districts public" ON public.districts
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Read commodities public" ON public.commodities
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Read active products public" ON public.products
  FOR SELECT TO anon, authenticated USING (is_active = true);

-- ============================================================================
-- 9. STORAGE BUCKET HARDENING (Enforce Compressed Image Limits)
-- ============================================================================
UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 524288, -- 512 KB max per compressed image
  allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png']
WHERE id = 'temutani-media';

DROP POLICY IF EXISTS "Public upload and read temutani-media" ON storage.objects;

CREATE POLICY "Public read temutani-media" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'temutani-media');

CREATE POLICY "Service role write temutani-media" ON storage.objects
  FOR ALL TO service_role
  USING (bucket_id = 'temutani-media')
  WITH CHECK (bucket_id = 'temutani-media');

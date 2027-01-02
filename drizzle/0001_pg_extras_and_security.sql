-- Custom SQL migration file, put your code below! --
-- Extension สำหรับ GiST range constraint (มีอยู่แล้วก็ไม่พัง)
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- FK เชื่อม Supabase Auth (อยู่นอก Drizzle schema)
ALTER TABLE public.profiles
  ADD CONSTRAINT fk_profiles_auth_user
  FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Check constraints สำคัญ
ALTER TABLE public.services
  ADD CONSTRAINT chk_services_duration CHECK (duration_minutes > 0),
  ADD CONSTRAINT chk_services_price CHECK (price >= 0);

ALTER TABLE public.business_settings
  ADD CONSTRAINT chk_settings_singleton CHECK (id = 1),
  ADD CONSTRAINT chk_settings_hours CHECK (opening_time < closing_time),
  ADD CONSTRAINT chk_settings_buffer CHECK (buffer_minutes >= 0),
  ADD CONSTRAINT chk_settings_interval CHECK (slot_interval_minutes > 0 AND slot_interval_minutes <= 120),
  ADD CONSTRAINT chk_settings_working_days CHECK (
    cardinality(working_days) > 0 AND working_days <@ ARRAY[0,1,2,3,4,5,6]
  );

ALTER TABLE public.google_calendar_tokens
  ADD CONSTRAINT chk_gcal_singleton CHECK (id = 1),
  ADD CONSTRAINT chk_gcal_status CHECK (connection_status IN ('connected', 'disconnected', 'error'));

ALTER TABLE public.bookings
  ADD CONSTRAINT chk_booking_times CHECK (ends_at > starts_at),
  ADD CONSTRAINT chk_booking_owner_or_demo CHECK (is_demo = true OR user_id IS NOT NULL),
  ADD CONSTRAINT chk_booking_price CHECK (price_snapshot >= 0),
  ADD CONSTRAINT chk_booking_buffer CHECK (buffer_minutes_snapshot >= 0);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_services_updated_at BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_business_settings_updated_at BEFORE UPDATE ON public.business_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_bookings_updated_at BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_gcal_tokens_updated_at BEFORE UPDATE ON public.google_calendar_tokens
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- กันจองซ้อนระดับ PostgreSQL (คอลัมน์ occupied_range คุมด้วย Trigger)
ALTER TABLE public.bookings ADD COLUMN occupied_range tstzrange NOT NULL;

CREATE OR REPLACE FUNCTION public.compute_booking_range()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.occupied_range := tstzrange(
    NEW.starts_at,
    NEW.ends_at + make_interval(mins => NEW.buffer_minutes_snapshot),
    '[)'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bookings_compute_range
  BEFORE INSERT OR UPDATE OF starts_at, ends_at, buffer_minutes_snapshot
  ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.compute_booking_range();

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (occupied_range WITH &&)
  WHERE (status IN ('pending', 'confirmed') AND is_demo = false);

-- Partial index สำหรับคิว sync failed
CREATE INDEX idx_bookings_sync_failed
  ON public.bookings (calendar_sync_status)
  WHERE calendar_sync_status = 'failed';

-- สร้าง profile อัตโนมัติเมื่อลูกค้า Login ครั้งแรก (fix role = 'customer')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', NEW.raw_user_meta_data ->> 'picture'),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- เปิด RLS แบบ deny-all ต่อ PostgREST (กัน ANON_KEY ยิงตรง)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_calendar_tokens ENABLE ROW LEVEL SECURITY;

-- Storage buckets (ปลอดภัยแม้ bucket เดิมยังอยู่)
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('service-images', 'service-images', true),
  ('gallery-images', 'gallery-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "storage_public_read" ON storage.objects;
CREATE POLICY "storage_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('service-images', 'gallery-images'));

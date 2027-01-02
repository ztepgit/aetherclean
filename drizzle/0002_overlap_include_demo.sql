-- Custom SQL migration file, put your code below! --
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_no_overlap;
--> statement-breakpoint
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (occupied_range WITH &&)
  WHERE (status IN ('pending', 'confirmed'));

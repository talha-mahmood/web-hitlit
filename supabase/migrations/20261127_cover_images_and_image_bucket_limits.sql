-- 1) Cover images. The photo picked on Create Team / Club / Training Camp /
--    Game / Tournament / Event is the banner at the top of its detail page.
--    The small icon keeps being the auto-generated one (icon_url).
alter table public.games  add column if not exists cover_url text;
alter table public.squads add column if not exists cover_url text;
alter table public.events add column if not exists cover_url text;

-- 2) Storage limits for every bucket the app uploads images to: 5 MB max,
--    images only. The app converts every upload to WebP; JPEG/PNG stay
--    allowed so builds already in the stores keep working until users update.
--    squad-icons / game-icons also hold the auto-generated SVG icons.
--    Read/write policies on these buckets are unchanged (public read,
--    owner-only write).
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png']
 where id in ('avatars', 'venue-images', 'court-images', 'event-icons');

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/svg+xml']
 where id in ('squad-icons', 'game-icons');

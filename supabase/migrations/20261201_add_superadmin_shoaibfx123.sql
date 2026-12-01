-- Make shoaibfx123@gmail.com a super admin.
-- The account must already exist (signed up in the app at least once).
-- profiles_type_lockdown only lets an existing superadmin change a profile's
-- type, and the SQL Editor has no logged-in user — so it is switched off for
-- this one update only, inside the same transaction.
begin;

alter table public.profiles disable trigger profiles_type_lockdown;

update public.profiles
set type = 'superadmin', updated_at = now()
where lower(email) = lower('shoaibfx123@gmail.com');

alter table public.profiles enable trigger profiles_type_lockdown;

commit;

-- Check: should return one row with type = superadmin.
select id, full_name, email, type from public.profiles where lower(email) = lower('shoaibfx123@gmail.com');

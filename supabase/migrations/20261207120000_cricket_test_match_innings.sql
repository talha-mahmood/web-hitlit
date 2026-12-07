-- Test format (stored as format = 'Club'): each side bats twice, so a match
-- can have up to 4 innings instead of 2.
alter table public.cricket_innings drop constraint if exists cricket_innings_innings_number_check;
alter table public.cricket_innings
  add constraint cricket_innings_innings_number_check check (innings_number = any (array[1, 2, 3, 4]));

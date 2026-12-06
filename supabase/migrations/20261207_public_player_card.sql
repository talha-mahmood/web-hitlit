-- Public player profile — backs https://www.hitlit.pk/player/<name>-<CODE>
-- (the shareable player profile link + QR code) and the app's own deep-link
-- resolution of that link.
--
-- Callable without signing in (anon), so it returns ONLY public-safe fields:
-- no email, phone, address, date of birth or coordinates. A player whose
-- Profile Visibility is "private" (Account Settings) gets
-- { status: "private" } with nothing else, and an unknown / deleted /
-- deactivated player gets { status: "not_found" }.
--
-- Accepts either the bare player ID ("9BSQAM") or the full link slug
-- ("waqas-khan-9BSQAM") — only the part after the last "-" is used, so a
-- shared link keeps working even after the player changes their name.

create or replace function public.get_public_player_card(p_code text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  v_code text;
  v_profile record;
  v_stats record;
  v_teams jsonb;
  v_imported jsonb;
begin
  v_code := upper(btrim(regexp_replace(coalesce(p_code, ''), '^.*-', '')));
  if v_code !~ '^[A-Z0-9]{4,16}$' then
    return jsonb_build_object('status', 'not_found');
  end if;

  select p.id, p.full_name, p.avatar, p.user_code, p.city, p.jersey_number, p.visibility, p.created_at
    into v_profile
    from public.profiles p
   where upper(p.user_code) = v_code
     and p.deleted_at is null
     and coalesce(p.isactive, true)
   limit 1;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if coalesce(v_profile.visibility, 'public') <> 'public' then
    return jsonb_build_object('status', 'private', 'user_code', v_profile.user_code);
  end if;

  select * into v_stats from public.get_player_public_stats(v_profile.id, null);

  -- Teams/clubs the player is an active member (or owner) of.
  select coalesce(jsonb_agg(t order by t->>'group_type' desc, t->>'name'), '[]'::jsonb)
    into v_teams
    from (
      select distinct jsonb_build_object(
               'name', s.name,
               'group_type', s.group_type,
               'sport', sp.name
             ) as t
        from public.squads s
        left join public.sports sp on sp.id = s.sport_id
       where s.deleted_at is null
         and s.group_type in ('team', 'club')
         and (
           s.squad_owner_id = v_profile.id
           or exists (
             select 1 from public.squad_members sm
              where sm.squad_id = s.id and sm.user_id = v_profile.id
                and sm.status = 'ACTIVE'::public.squad_member_status_type
           )
         )
       limit 10
    ) teams;

  -- Career cricket stats imported by a superadmin (per cricket sub-sport).
  select coalesce(jsonb_agg(jsonb_build_object('sport', sp.name, 'stats', i.stats)), '[]'::jsonb)
    into v_imported
    from public.player_imported_cricket_stats i
    left join public.sports sp on sp.id = i.sport_id
   where i.user_id = v_profile.id;

  return jsonb_build_object(
    'status', 'ok',
    'id', v_profile.id,
    'full_name', v_profile.full_name,
    'avatar', v_profile.avatar,
    'user_code', v_profile.user_code,
    'city', v_profile.city,
    'jersey_number', v_profile.jersey_number,
    'member_since', v_profile.created_at,
    'stats', jsonb_build_object(
      'games_played', coalesce(v_stats.games_played, 0),
      'tournaments_played', coalesce(v_stats.tournaments_played, 0),
      'games_hosted', coalesce(v_stats.games_hosted, 0),
      'hours_played', coalesce(v_stats.hours_played, 0),
      'matches_played', coalesce(v_stats.matches_played, 0),
      'matches_won', coalesce(v_stats.matches_won, 0),
      'total_runs', coalesce(v_stats.total_runs, 0),
      'total_wickets', coalesce(v_stats.total_wickets, 0),
      'total_goals', coalesce(v_stats.total_goals, 0),
      'total_assists', coalesce(v_stats.total_assists, 0),
      'sport_breakdown', coalesce(v_stats.sport_breakdown, '[]'::jsonb)
    ),
    'teams', v_teams,
    'imported_cricket', v_imported
  );
end;
$function$;

revoke all on function public.get_public_player_card(text) from public;
grant execute on function public.get_public_player_card(text) to anon, authenticated;

notify pgrst, 'reload schema';

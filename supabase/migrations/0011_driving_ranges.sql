-- Tee Jam: Longest Drive on the driving ranges (D-68).
-- Each week Longest Drive is played on one of twelve driving ranges, in turn. Every finished drive
-- now keeps the range it was hit on and where the ball stopped, so the game can mark this week's
-- best drives on the range, and keep each range's world record: the longest drive ever hit there,
-- held over from week to week.
-- Run after 0001-0010. Safe to run more than once.

alter table public.teejam_daily add column if not exists arena integer check (arena is null or arena between 0 and 11);
alter table public.teejam_daily add column if not exists spot_x real;
alter table public.teejam_daily add column if not exists spot_z real;
create index if not exists teejam_daily_arena on public.teejam_daily (kind, arena, score desc, created_at) where arena is not null;

-- Records a finished Longest Drive: its yards, the range it was hit on (0-11) and where it stopped
-- (metres on that range). Only that golfer's try, only once, within 15 minutes of starting.
create or replace function public.teejam_drive_finish(p_token uuid, p_id bigint, p_score integer, p_arena integer, p_x real, p_z real)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_try public.teejam_daily;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select * into v_try from public.teejam_daily where id = p_id and player = v_player and kind = 'drive' for update;
  if not found or v_try.score is not null or v_try.created_at < now() - interval '15 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'no-try');
  end if;
  if p_score is null or p_score < 0 or p_score > 700 then return jsonb_build_object('ok', false, 'reason', 'bad-score'); end if;
  if p_arena is null or p_arena < 0 or p_arena > 11 then return jsonb_build_object('ok', false, 'reason', 'bad-arena'); end if;
  if p_x is null or p_z is null or abs(p_x) > 2000 or abs(p_z) > 2000 then return jsonb_build_object('ok', false, 'reason', 'bad-spot'); end if;
  update public.teejam_daily set score = p_score, arena = p_arena, spot_x = p_x, spot_z = p_z where id = v_try.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- This week's Longest Drive board on a range: each golfer's best (with where it stopped), best
-- first, ten at most; the range's world record (the longest drive ever hit there, any week); last
-- week's top three with what they won; and, with a session, the tries left today.
create or replace function public.teejam_drive_board(p_token uuid, p_arena integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_week integer := public.teejam_week();
  v_player uuid;
  v_left integer;
begin
  if p_arena is null or p_arena < 0 or p_arena > 11 then return jsonb_build_object('ok', false, 'reason', 'bad-arena'); end if;
  if p_token is not null then
    select player into v_player from public.teejam_sessions where token = p_token;
    if v_player is not null then
      select 5 - count(*) into v_left from public.teejam_daily where player = v_player and kind = 'drive' and created_at >= date_trunc('day', now());
    end if;
  end if;
  return jsonb_build_object(
    'ok', true, 'week', v_week, 'left', greatest(v_left, 0),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('tag', tag, 'score', score, 'photo', photo, 'x', spot_x, 'z', spot_z) order by score desc, at) from (
        select * from (
          select distinct on (d.player) p.tag, p.photo, d.score, d.spot_x, d.spot_z, d.created_at as at
          from public.teejam_daily d join public.teejam_players p on p.id = d.player
          where d.kind = 'drive' and d.week = v_week and d.score is not null
          order by d.player, d.score desc, d.created_at
        ) best order by score desc, at limit 10
      ) top), '[]'::jsonb),
    'record', (
      select jsonb_build_object('tag', p.tag, 'score', d.score, 'x', d.spot_x, 'z', d.spot_z, 'week', d.week)
      from public.teejam_daily d join public.teejam_players p on p.id = d.player
      where d.kind = 'drive' and d.arena = p_arena and d.score is not null and d.score > 0
      order by d.score desc, d.created_at limit 1),
    'last', coalesce((
      select jsonb_agg(jsonb_build_object('tag', p.tag, 'place', z.place, 'rep', z.rep) order by z.place, p.tag)
      from public.teejam_daily_prizes z join public.teejam_players p on p.id = z.player
      where z.kind = 'drive' and z.week = v_week - 1), '[]'::jsonb));
end;
$$;

revoke all on function public.teejam_drive_finish(uuid, bigint, integer, integer, real, real), public.teejam_drive_board(uuid, integer) from public;
grant execute on function public.teejam_drive_finish(uuid, bigint, integer, integer, real, real), public.teejam_drive_board(uuid, integer) to anon, authenticated;

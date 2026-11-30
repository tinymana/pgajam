-- Tee Jam weekly closest to the pin: one approach shot, the same for everyone, five tries a day.
-- The nearest ball of the week wins rep, collected the next time the winner signs in.
-- Run after 0001-0004. Safe to run more than once.
--
-- Weeks run Sunday to Sunday (UTC), numbered as the game numbers its Drop Sunday weeks.

create table if not exists public.teejam_ctp (
  id bigint generated always as identity primary key,
  player uuid not null references public.teejam_players (id) on delete cascade,
  week integer not null,
  -- How far from the hole the ball stopped, in centimetres. Null: the try was started but missed the green (or was abandoned).
  cm integer check (cm is null or cm between 0 and 20000),
  created_at timestamptz not null default now()
);
create index if not exists teejam_ctp_week on public.teejam_ctp (week, cm, created_at);
create index if not exists teejam_ctp_player on public.teejam_ctp (player, created_at desc);

create table if not exists public.teejam_ctp_prizes (
  week integer primary key,
  player uuid not null references public.teejam_players (id) on delete cascade,
  cm integer not null,
  rep integer not null,
  claimed boolean not null default false
);

alter table public.teejam_ctp enable row level security;
alter table public.teejam_ctp_prizes enable row level security;
revoke all on public.teejam_ctp, public.teejam_ctp_prizes from anon, authenticated;

create or replace function public.teejam_week()
returns integer
language sql
stable
set search_path = public
as $$ select floor((extract(epoch from now()) / 86400 - 3) / 7)::integer; $$;

-- Starts a try: it is spent whether or not the shot is finished. { ok, week, left } or
-- { ok: false, reason }: 'session', or 'no-tries' (five a day, UTC).
create or replace function public.teejam_ctp_start(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_today integer;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select count(*) into v_today from public.teejam_ctp where player = v_player and created_at >= date_trunc('day', now());
  if v_today >= 5 then return jsonb_build_object('ok', false, 'reason', 'no-tries', 'left', 0); end if;
  insert into public.teejam_ctp (player, week) values (v_player, public.teejam_week());
  return jsonb_build_object('ok', true, 'week', public.teejam_week(), 'left', 4 - v_today);
end;
$$;

-- Records where the try just started finished (centimetres from the hole; null for a missed green).
-- Only the golfer's latest try, only if it has no result yet and was started in the last ten minutes.
create or replace function public.teejam_ctp_finish(p_token uuid, p_cm integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_try public.teejam_ctp;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select * into v_try from public.teejam_ctp where player = v_player order by created_at desc, id desc limit 1 for update;
  if not found or v_try.cm is not null or v_try.created_at < now() - interval '10 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'no-try');
  end if;
  if p_cm is null then return jsonb_build_object('ok', true); end if;
  if p_cm not between 0 and 20000 then return jsonb_build_object('ok', false, 'reason', 'bad-distance'); end if;
  update public.teejam_ctp set cm = p_cm where id = v_try.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- This week's board (each golfer's nearest ball, nearest first), last week's winner, and, with a
-- session, how many tries the golfer has left today.
create or replace function public.teejam_ctp_board(p_token uuid default null)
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
  if p_token is not null then
    select player into v_player from public.teejam_sessions where token = p_token;
    if v_player is not null then
      select 5 - count(*) into v_left from public.teejam_ctp where player = v_player and created_at >= date_trunc('day', now());
    end if;
  end if;
  return jsonb_build_object(
    'ok', true, 'week', v_week, 'left', greatest(v_left, 0),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('tag', tag, 'cm', cm, 'photo', photo) order by cm, at) from (
        select * from (
          select distinct on (c.player) p.tag, p.photo, c.cm, c.created_at as at
          from public.teejam_ctp c join public.teejam_players p on p.id = c.player
          where c.week = v_week and c.cm is not null
          order by c.player, c.cm, c.created_at
        ) best order by cm, at limit 10
      ) top), '[]'::jsonb),
    'last', (
      select jsonb_build_object('tag', p.tag, 'cm', c.cm)
      from public.teejam_ctp c join public.teejam_players p on p.id = c.player
      where c.week = v_week - 1 and c.cm is not null order by c.cm, c.created_at limit 1));
end;
$$;

-- Settles finished weeks (the nearest ball wins 1,000 rep) and hands the signed-in golfer any
-- winnings not yet collected. { ok, rep, weeks } — the game adds `rep` to the golfer's balance.
create or replace function public.teejam_ctp_claim(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_rep integer;
  v_weeks integer;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  insert into public.teejam_ctp_prizes (week, player, cm, rep)
  select distinct on (c.week) c.week, c.player, c.cm, 1000
  from public.teejam_ctp c
  where c.week < public.teejam_week() and c.cm is not null
  order by c.week, c.cm, c.created_at
  on conflict (week) do nothing;
  with mine as (
    update public.teejam_ctp_prizes set claimed = true where player = v_player and not claimed returning rep
  )
  select coalesce(sum(rep), 0), count(*) into v_rep, v_weeks from mine;
  return jsonb_build_object('ok', true, 'rep', v_rep, 'weeks', v_weeks);
end;
$$;

revoke all on function public.teejam_week(), public.teejam_ctp_start(uuid), public.teejam_ctp_finish(uuid, integer), public.teejam_ctp_board(uuid), public.teejam_ctp_claim(uuid) from public;
grant execute on function public.teejam_week(), public.teejam_ctp_start(uuid), public.teejam_ctp_finish(uuid, integer), public.teejam_ctp_board(uuid), public.teejam_ctp_claim(uuid) to anon, authenticated;

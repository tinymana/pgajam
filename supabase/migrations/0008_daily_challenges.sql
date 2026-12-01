-- Tee Jam daily challenges: Target Practice, Bullseye Drive and Long Putt join Closest to the Pin.
-- Each has five tries a day (UTC) and a weekly board. Every week (Sunday to Sunday, UTC, as in 0005)
-- each challenge pays its top three 1,000 / 500 / 250 rep. Golfers tied on the same score share
-- the prizes for the places they cover (two tied for first get 750 each, and the next is third).
-- Closest to the pin's own prize (0005) moves to this top-three payout from the current week on.
-- Run after 0001-0007. Safe to run more than once.

create table if not exists public.teejam_daily (
  id bigint generated always as identity primary key,
  player uuid not null references public.teejam_players (id) on delete cascade,
  kind text not null check (kind in ('targets', 'drive', 'putt')),
  week integer not null,
  -- Higher is better. Targets: points, 0-450. Drive: yards plus ring bonus, 0-700. Putt: 3,000 less
  -- the centimetres from the cup it stopped (3,000 is holed). Null: started, not finished.
  score integer check (score is null or score between 0 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists teejam_daily_week on public.teejam_daily (kind, week, score desc, created_at);
create index if not exists teejam_daily_player on public.teejam_daily (player, kind, created_at desc);

-- Weekly payouts for all four challenges ('pin', 'targets', 'drive', 'putt'), one row per golfer paid.
create table if not exists public.teejam_daily_prizes (
  week integer not null,
  kind text not null,
  player uuid not null references public.teejam_players (id) on delete cascade,
  place integer not null,
  rep integer not null,
  claimed boolean not null default false,
  primary key (week, kind, player)
);
-- Which weeks of which challenge have been settled (so a week with no prize is not settled again).
create table if not exists public.teejam_daily_settled (
  week integer not null,
  kind text not null,
  primary key (week, kind)
);

alter table public.teejam_daily enable row level security;
alter table public.teejam_daily_prizes enable row level security;
alter table public.teejam_daily_settled enable row level security;
revoke all on public.teejam_daily, public.teejam_daily_prizes, public.teejam_daily_settled from anon, authenticated;

-- Starts a try at 'targets', 'drive' or 'putt': spent whether or not it is finished. { ok, id, left }
create or replace function public.teejam_daily_start(p_token uuid, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_today integer;
  v_id bigint;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_kind is null or p_kind not in ('targets', 'drive', 'putt') then return jsonb_build_object('ok', false, 'reason', 'bad-kind'); end if;
  select count(*) into v_today from public.teejam_daily where player = v_player and kind = p_kind and created_at >= date_trunc('day', now());
  if v_today >= 5 then return jsonb_build_object('ok', false, 'reason', 'no-tries', 'left', 0); end if;
  insert into public.teejam_daily (player, kind, week) values (v_player, p_kind, public.teejam_week()) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'left', 4 - v_today);
end;
$$;

-- Records a finished try's score: only that golfer's, only once, within 15 minutes of starting.
create or replace function public.teejam_daily_finish(p_token uuid, p_id bigint, p_score integer)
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
  select * into v_try from public.teejam_daily where id = p_id and player = v_player for update;
  if not found or v_try.score is not null or v_try.created_at < now() - interval '15 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'no-try');
  end if;
  if p_score is null or p_score < 0 or p_score > (case v_try.kind when 'targets' then 450 when 'drive' then 700 else 3000 end) then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  update public.teejam_daily set score = p_score where id = v_try.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- A challenge's board this week (each golfer's best, best first, ten at most), last week's top
-- three with what they won, and, with a session, the tries the golfer has left today.
create or replace function public.teejam_daily_board(p_token uuid, p_kind text)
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
  if p_kind is null or p_kind not in ('targets', 'drive', 'putt') then return jsonb_build_object('ok', false, 'reason', 'bad-kind'); end if;
  if p_token is not null then
    select player into v_player from public.teejam_sessions where token = p_token;
    if v_player is not null then
      select 5 - count(*) into v_left from public.teejam_daily where player = v_player and kind = p_kind and created_at >= date_trunc('day', now());
    end if;
  end if;
  return jsonb_build_object(
    'ok', true, 'week', v_week, 'left', greatest(v_left, 0),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('tag', tag, 'score', score, 'photo', photo) order by score desc, at) from (
        select * from (
          select distinct on (d.player) p.tag, p.photo, d.score, d.created_at as at
          from public.teejam_daily d join public.teejam_players p on p.id = d.player
          where d.kind = p_kind and d.week = v_week and d.score is not null
          order by d.player, d.score desc, d.created_at
        ) best order by score desc, at limit 10
      ) top), '[]'::jsonb),
    'last', coalesce((
      select jsonb_agg(jsonb_build_object('tag', p.tag, 'place', z.place, 'rep', z.rep) order by z.place, p.tag)
      from public.teejam_daily_prizes z join public.teejam_players p on p.id = z.player
      where z.kind = p_kind and z.week = v_week - 1), '[]'::jsonb));
end;
$$;

-- Pays a finished week of one challenge: 1,000 / 500 / 250 to the top three, shared on ties.
-- p_best holds each golfer's best score that week, higher is better (closest to the pin passes
-- centimetres negated).
create or replace function public.teejam_daily_pay(p_week integer, p_kind text, p_best jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_prizes integer[] := array[1000, 500, 250];
  v_place integer := 1;
  v_group record;
  v_pot integer;
  v_size integer;
begin
  insert into public.teejam_daily_settled (week, kind) values (p_week, p_kind) on conflict do nothing;
  if not found then return; end if;
  for v_group in
    select (b ->> 'score')::integer as score, array_agg((b ->> 'player')::uuid) as players
    from jsonb_array_elements(p_best) b
    group by (b ->> 'score')::integer
    order by (b ->> 'score')::integer desc
  loop
    exit when v_place > 3;
    v_size := array_length(v_group.players, 1);
    v_pot := 0;
    for i in v_place .. least(3, v_place + v_size - 1) loop v_pot := v_pot + v_prizes[i]; end loop;
    insert into public.teejam_daily_prizes (week, kind, player, place, rep)
    select p_week, p_kind, unnest(v_group.players), v_place, v_pot / v_size
    on conflict do nothing;
    v_place := v_place + v_size;
  end loop;
end;
$$;

-- Settles every finished week of every challenge, pays the signed-in golfer whatever is theirs and
-- not yet collected (straight into their rep on the server), and says how much. { ok, rep, weeks }
create or replace function public.teejam_daily_claim(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_now integer := public.teejam_week();
  v_week record;
  v_rep integer;
  v_count integer;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  -- Targets, drive and putt: the best score per golfer.
  for v_week in
    select distinct d.kind, d.week from public.teejam_daily d
    where d.week < v_now and d.score is not null
      and not exists (select 1 from public.teejam_daily_settled s where s.week = d.week and s.kind = d.kind)
  loop
    perform public.teejam_daily_pay(v_week.week, v_week.kind, (
      select coalesce(jsonb_agg(jsonb_build_object('player', player, 'score', best)), '[]'::jsonb)
      from (select player, max(score) as best from public.teejam_daily where kind = v_week.kind and week = v_week.week and score is not null group by player) b));
  end loop;
  -- Closest to the pin: nearest ball per golfer, for weeks the old single prize (0005) never paid.
  for v_week in
    select distinct c.week from public.teejam_ctp c
    where c.week < v_now and c.cm is not null
      and not exists (select 1 from public.teejam_ctp_prizes o where o.week = c.week)
      and not exists (select 1 from public.teejam_daily_settled s where s.week = c.week and s.kind = 'pin')
  loop
    perform public.teejam_daily_pay(v_week.week, 'pin', (
      select coalesce(jsonb_agg(jsonb_build_object('player', player, 'score', -nearest)), '[]'::jsonb)
      from (select player, min(cm) as nearest from public.teejam_ctp where week = v_week.week and cm is not null group by player) b));
  end loop;
  with mine as (
    update public.teejam_daily_prizes set claimed = true where player = v_player and not claimed returning rep
  )
  select coalesce(sum(rep), 0), count(*) into v_rep, v_count from mine;
  if v_rep > 0 then
    update public.teejam_players set rep = rep + v_rep, rep_earned = rep_earned + v_rep where id = v_player;
  end if;
  return jsonb_build_object('ok', true, 'rep', v_rep, 'weeks', v_count);
end;
$$;

-- Replaces 0006's version: claims closest-to-the-pin winnings the old way (weeks already paid under
-- 0005) and, through teejam_daily_claim, every challenge's top-three payouts. The game calls this one.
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
  v_daily jsonb;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  -- Old single prizes, for weeks settled before this file: still collectable.
  with mine as (
    update public.teejam_ctp_prizes set claimed = true where player = v_player and not claimed returning rep
  )
  select coalesce(sum(rep), 0), count(*) into v_rep, v_weeks from mine;
  if v_rep > 0 then
    update public.teejam_players set rep = rep + v_rep, rep_earned = rep_earned + v_rep where id = v_player;
  end if;
  v_daily := public.teejam_daily_claim(p_token);
  return jsonb_build_object('ok', true, 'rep', v_rep + coalesce((v_daily ->> 'rep')::integer, 0), 'weeks', v_weeks + coalesce((v_daily ->> 'weeks')::integer, 0));
end;
$$;

revoke all on function public.teejam_daily_start(uuid, text), public.teejam_daily_finish(uuid, bigint, integer), public.teejam_daily_board(uuid, text),
  public.teejam_daily_pay(integer, text, jsonb), public.teejam_daily_claim(uuid), public.teejam_ctp_claim(uuid) from public;
grant execute on function public.teejam_daily_start(uuid, text), public.teejam_daily_finish(uuid, bigint, integer), public.teejam_daily_board(uuid, text),
  public.teejam_daily_claim(uuid), public.teejam_ctp_claim(uuid) to anon, authenticated;

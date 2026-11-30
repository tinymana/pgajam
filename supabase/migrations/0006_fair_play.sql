-- Fair play: the server stops believing whatever the game sends it.
--
-- The game runs on the player's machine, so a determined cheat can always send made-up numbers.
-- These checks make that hard to do by accident and slow to do on purpose:
--
--   * A score needs a round ticket. The game asks for one when a round starts (teejam_round_start),
--     and a score is only taken for a ticket at least 20 seconds per hole old, used once.
--   * A score's par total (strokes minus score to par) must be one a real course could have: 3 to 5
--     a hole. The same goes for a challenge's score.
--   * Rep can only grow so fast: 2,000 at once plus 300 a minute since the last save (raised to 7,000
--     at once by 0007, when a hole in one went up to 5,000). The weekly closest-to-the-pin prize is now paid in by the server itself.
--   * A skill build (career.skills) must have been affordable from the rep the golfer has earned.
--
-- Safe to run more than once.

create table if not exists public.teejam_rounds (
  id bigint generated always as identity primary key,
  player uuid not null references public.teejam_players (id) on delete cascade,
  course text not null,
  holes integer not null,
  started_at timestamptz not null default now(),
  used boolean not null default false
);
create index if not exists teejam_rounds_player on public.teejam_rounds (player, started_at desc);
alter table public.teejam_rounds enable row level security;
revoke all on public.teejam_rounds from anon, authenticated;

alter table public.teejam_players add column if not exists rep_saved_at timestamptz not null default now();

-- A round is starting: hands back a ticket for its score. { ok, ticket }
create or replace function public.teejam_round_start(p_token uuid, p_course text, p_holes integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_id bigint;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_course is null or char_length(p_course) not between 1 and 80 or p_holes is null or p_holes not between 1 and 18 then
    return jsonb_build_object('ok', false, 'reason', 'bad-round');
  end if;
  -- Tickets older than a day are no use to anyone.
  delete from public.teejam_rounds where player = v_player and started_at < now() - interval '1 day';
  if (select count(*) from public.teejam_rounds where player = v_player and started_at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('ok', false, 'reason', 'too-many');
  end if;
  insert into public.teejam_rounds (player, course, holes) values (v_player, p_course, p_holes) returning id into v_id;
  return jsonb_build_object('ok', true, 'ticket', v_id);
end;
$$;

-- Could a real course of this many holes have this par? (Holes are par 3 to 5.)
create or replace function public.teejam_par_ok(p_holes integer, p_strokes integer, p_to_par integer)
returns boolean
language sql
immutable
as $$
  select p_strokes - p_to_par between 3 * p_holes and 5 * p_holes;
$$;

-- Replaces 0002's version: now needs a round ticket, and a par a real course could have.
drop function if exists public.teejam_post_score(uuid, text, integer, integer, integer);
create or replace function public.teejam_post_score(p_token uuid, p_course text, p_holes integer, p_strokes integer, p_to_par integer, p_ticket bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_ticket bigint;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_course is null or char_length(p_course) not between 1 and 80
     or p_holes is null or p_holes not between 1 and 18
     or p_strokes is null or p_strokes not between p_holes and p_holes * 15
     or p_to_par is null or p_to_par not between -3 * p_holes and 12 * p_holes
     or not public.teejam_par_ok(p_holes, p_strokes, p_to_par) then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  update public.teejam_rounds set used = true
  where id = p_ticket and player = v_player and course = p_course and holes = p_holes and not used
    and started_at < now() - make_interval(secs => 20 * p_holes)
  returning id into v_ticket;
  if v_ticket is null then return jsonb_build_object('ok', false, 'reason', 'no-round'); end if;
  if exists (select 1 from public.teejam_scores where player = v_player and created_at > now() - interval '20 seconds') then
    return jsonb_build_object('ok', false, 'reason', 'too-soon');
  end if;
  insert into public.teejam_scores (player, course, holes, strokes, to_par) values (v_player, p_course, p_holes, p_strokes, p_to_par);
  return jsonb_build_object('ok', true);
end;
$$;

-- Replaces 0001's version: rep can only grow so fast (see the top of this file). A save that claims
-- more is cut back to what was possible rather than refused, so an honest game is never stuck.
create or replace function public.teejam_save(p_token uuid, p_rep integer, p_rep_earned integer, p_locker jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_row public.teejam_players%rowtype;
  v_cap integer;
  v_earned integer;
  v_rep integer;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_rep is null or p_rep < 0 or p_rep_earned is null or p_rep_earned < p_rep or p_locker is null
     or jsonb_typeof(p_locker) <> 'object' or pg_column_size(p_locker) > 200000 then
    return jsonb_build_object('ok', false, 'reason', 'bad-save');
  end if;
  select * into v_row from public.teejam_players where id = v_player for update;
  if v_row.created_at > now() - interval '10 minutes' then
    -- A new account may bring the rep this device had before it signed up.
    v_earned := greatest(v_row.rep_earned, p_rep_earned);
    v_rep := p_rep;
  else
    v_cap := v_row.rep_earned + 2000 + (300 * extract(epoch from (now() - v_row.rep_saved_at)) / 60)::integer;
    v_earned := greatest(v_row.rep_earned, least(p_rep_earned, v_cap));
    -- Rep to spend grows no faster than rep earned (nothing in the game pays rep back).
    v_rep := least(p_rep, v_row.rep + (v_earned - v_row.rep_earned));
    if v_rep < 0 then v_rep := 0; end if;
  end if;
  update public.teejam_players
  set rep = v_rep, rep_earned = v_earned, locker = p_locker, rep_saved_at = now(), updated_at = now()
  where id = v_player;
  update public.teejam_sessions set seen_at = now() where token = p_token;
  return jsonb_build_object('ok', true, 'rep', v_rep, 'rep_earned', v_earned);
end;
$$;

-- The least rep a skill build could have cost: every level's price, less the three dearest (the
-- three free points). Prices as in the game's skills.ts (LEVEL_PRICE).
create or replace function public.teejam_build_cost(p_career jsonb)
returns integer
language plpgsql
immutable
as $$
declare
  v_prices integer[] := array[0, 0, 1000, 1500, 2000, 3000, 4000, 5000, 6500, 8000, 10000];
  v_paid integer[] := '{}';
  v_level integer;
  v_skill jsonb;
  v_total integer := 0;
begin
  if p_career is null or jsonb_typeof(p_career -> 'skills') <> 'array' then return 0; end if;
  for v_skill in select * from jsonb_array_elements(p_career -> 'skills') loop
    if jsonb_typeof(v_skill) <> 'number' then continue; end if;
    v_level := least(10, greatest(1, round((v_skill #>> '{}')::numeric)::integer));
    for i in 2..v_level loop v_paid := v_paid || v_prices[i + 1]; end loop; -- SQL arrays count from 1
  end loop;
  select coalesce(sum(p), 0) into v_total from (select p from unnest(v_paid) p order by p desc offset 3) cheaper;
  return v_total;
end;
$$;

-- Replaces 0004's version: a skill build must have been affordable.
create or replace function public.teejam_save_profile(p_token uuid, p_career jsonb, p_momentum jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_earned integer;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_career is null or jsonb_typeof(p_career) <> 'object' or pg_column_size(p_career) > 200000
     or (p_momentum is not null and (jsonb_typeof(p_momentum) <> 'object' or pg_column_size(p_momentum) > 2000)) then
    return jsonb_build_object('ok', false, 'reason', 'bad-save');
  end if;
  select rep_earned into v_earned from public.teejam_players where id = v_player;
  if public.teejam_build_cost(p_career) > v_earned then
    return jsonb_build_object('ok', false, 'reason', 'bad-build');
  end if;
  update public.teejam_players set career = p_career, momentum = p_momentum, updated_at = now() where id = v_player;
  return jsonb_build_object('ok', true);
end;
$$;

-- Replaces 0003's version: a challenge's score needs a par a real course could have.
create or replace function public.teejam_challenge(p_token uuid, p_to_tag text, p_course text, p_name text, p_spec jsonb, p_holes integer, p_strokes integer, p_to_par integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_from uuid;
  v_to uuid;
  v_id bigint;
begin
  select player into v_from from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select id into v_to from public.teejam_players where tag = upper(trim(coalesce(p_to_tag, '')));
  if not found then return jsonb_build_object('ok', false, 'reason', 'no-such-tag'); end if;
  if v_to = v_from then return jsonb_build_object('ok', false, 'reason', 'yourself'); end if;
  if p_course is null or char_length(p_course) not between 1 and 80
     or p_name is null or char_length(p_name) not between 1 and 60
     or p_spec is null or jsonb_typeof(p_spec) <> 'object' or pg_column_size(p_spec) > 2000
     or p_holes is null or p_holes not between 1 and 18
     or p_strokes is null or p_strokes not between p_holes and p_holes * 15
     or p_to_par is null or p_to_par not between -3 * p_holes and 12 * p_holes
     or not public.teejam_par_ok(p_holes, p_strokes, p_to_par) then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  if (select count(*) from public.teejam_challenges where from_player = v_from and to_player = v_to and answered_at is null) >= 5
     or (select count(*) from public.teejam_challenges where from_player = v_from and created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('ok', false, 'reason', 'too-many');
  end if;
  insert into public.teejam_challenges (from_player, to_player, course, name, spec, holes, from_strokes, from_to_par)
  values (v_from, v_to, p_course, p_name, p_spec, p_holes, p_strokes, p_to_par) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Replaces 0005's version: the prize goes straight into the winner's rep on the server, as well as
-- being reported to the game, so the rep check above never mistakes a prize for a cheat.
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
  if v_rep > 0 then
    update public.teejam_players set rep = rep + v_rep, rep_earned = rep_earned + v_rep where id = v_player;
  end if;
  return jsonb_build_object('ok', true, 'rep', v_rep, 'weeks', v_weeks);
end;
$$;

revoke all on function public.teejam_round_start(uuid, text, integer), public.teejam_post_score(uuid, text, integer, integer, integer, bigint),
  public.teejam_save(uuid, integer, integer, jsonb), public.teejam_save_profile(uuid, jsonb, jsonb),
  public.teejam_challenge(uuid, text, text, text, jsonb, integer, integer, integer), public.teejam_ctp_claim(uuid),
  public.teejam_par_ok(integer, integer, integer), public.teejam_build_cost(jsonb) from public;
grant execute on function public.teejam_round_start(uuid, text, integer), public.teejam_post_score(uuid, text, integer, integer, integer, bigint),
  public.teejam_save(uuid, integer, integer, jsonb), public.teejam_save_profile(uuid, jsonb, jsonb),
  public.teejam_challenge(uuid, text, text, text, jsonb, integer, integer, integer), public.teejam_ctp_claim(uuid) to anon, authenticated;

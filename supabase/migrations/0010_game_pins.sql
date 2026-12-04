-- Tee Jam tee times: a golfer starts a tee time on a course and gets a 4-digit code to send to
-- friends, instead of daring them by tag. Anyone signed in who has the code plays the same course,
-- holes, wind and luck in their own time, and everyone who plays lands on that tee time's own
-- leaderboard. A code lasts a week, then frees up for reuse.
-- Run after 0001-0009. Safe to run more than once.

create table if not exists public.teejam_games (
  id bigint generated always as identity primary key,
  pin text not null check (pin ~ '^[0-9]{4}$'),
  player uuid not null references public.teejam_players (id) on delete cascade,
  course text not null check (char_length(course) between 1 and 80),
  name text not null check (char_length(name) between 1 and 60),
  -- How to build the course again (as teejam_challenges.spec).
  spec jsonb not null,
  holes integer not null check (holes between 1 and 18),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index if not exists teejam_games_pin on public.teejam_games (pin, expires_at desc);
create index if not exists teejam_games_player on public.teejam_games (player, created_at desc);

create table if not exists public.teejam_game_scores (
  game bigint not null references public.teejam_games (id) on delete cascade,
  player uuid not null references public.teejam_players (id) on delete cascade,
  strokes integer not null,
  to_par integer not null,
  played_at timestamptz not null default now(),
  primary key (game, player)
);
create index if not exists teejam_game_scores_player on public.teejam_game_scores (player, played_at desc);

alter table public.teejam_games enable row level security;
alter table public.teejam_game_scores enable row level security;
revoke all on public.teejam_games, public.teejam_game_scores from anon, authenticated;

-- A PIN's board: everyone who has played it, best first (fewest strokes; ties to whoever got there first).
create or replace function public.teejam_game_board(p_game bigint)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce(jsonb_agg(jsonb_build_object('tag', p.tag, 'photo', p.photo, 'strokes', s.strokes, 'to_par', s.to_par) order by s.strokes, s.played_at), '[]'::jsonb)
  from public.teejam_game_scores s join public.teejam_players p on p.id = s.player
  where s.game = p_game;
$$;

-- Starts a tee time: a game with a fresh code. With a score (a round already played), it goes on
-- the board first; without one (p_strokes null), the board starts empty.
-- { ok, pin } or { ok: false, reason }: 'session', 'bad-score', 'too-many' (twenty in an hour), 'full'.
create or replace function public.teejam_game_create(p_token uuid, p_course text, p_name text, p_spec jsonb, p_holes integer, p_strokes integer, p_to_par integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid;
  v_pin text;
  v_id bigint;
  v_try integer := 0;
begin
  select player into v_me from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_course is null or char_length(p_course) not between 1 and 80
     or p_name is null or char_length(p_name) not between 1 and 60
     or p_spec is null or jsonb_typeof(p_spec) <> 'object' or pg_column_size(p_spec) > 2000
     or p_holes is null or p_holes not between 1 and 18
     or (p_strokes is not null and (p_strokes not between p_holes and p_holes * 15
         or p_to_par is null or p_to_par not between -3 * p_holes and 12 * p_holes
         or not public.teejam_par_ok(p_holes, p_strokes, p_to_par))) then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  if (select count(*) from public.teejam_games where player = v_me and created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'too-many');
  end if;
  -- A random PIN no live game holds. (Leading zeros are fine: '0427'.)
  loop
    v_try := v_try + 1;
    if v_try > 40 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
    v_pin := lpad((floor(random() * 10000))::integer::text, 4, '0');
    exit when not exists (select 1 from public.teejam_games where pin = v_pin and expires_at > now());
  end loop;
  insert into public.teejam_games (pin, player, course, name, spec, holes)
  values (v_pin, v_me, p_course, p_name, p_spec, p_holes) returning id into v_id;
  if p_strokes is not null then
    insert into public.teejam_game_scores (game, player, strokes, to_par) values (v_id, v_me, p_strokes, p_to_par);
  end if;
  return jsonb_build_object('ok', true, 'pin', v_pin);
end;
$$;

-- Looks a PIN up: the course to build and its board so far.
-- { ok, pin, from, course, name, spec, holes, days_left, played, board: [{ tag, photo, strokes, to_par }] }
-- or { ok: false, reason }: 'session', 'no-such-pin' (never made, or out of date).
create or replace function public.teejam_game_open(p_token uuid, p_pin text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid;
  v_game public.teejam_games;
begin
  select player into v_me from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select * into v_game from public.teejam_games
   where pin = regexp_replace(coalesce(p_pin, ''), '[^0-9]', '', 'g') and expires_at > now()
   order by created_at desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no-such-pin'); end if;
  return jsonb_build_object(
    'ok', true, 'pin', v_game.pin,
    'from', (select tag from public.teejam_players where id = v_game.player),
    'course', v_game.course, 'name', v_game.name, 'spec', v_game.spec, 'holes', v_game.holes,
    'days_left', greatest(0, ceil(extract(epoch from v_game.expires_at - now()) / 86400))::integer,
    'played', exists (select 1 from public.teejam_game_scores where game = v_game.id and player = v_me),
    'board', public.teejam_game_board(v_game.id));
end;
$$;

-- Puts a round on a PIN's board. A golfer keeps their best round there; playing again can only
-- improve it. { ok, place, of, board } or { ok: false, reason }: 'session', 'no-such-pin', 'bad-score'.
create or replace function public.teejam_game_score(p_token uuid, p_pin text, p_strokes integer, p_to_par integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid;
  v_game public.teejam_games;
  v_place integer;
  v_of integer;
begin
  select player into v_me from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select * into v_game from public.teejam_games
   where pin = regexp_replace(coalesce(p_pin, ''), '[^0-9]', '', 'g') and expires_at > now()
   order by created_at desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no-such-pin'); end if;
  if p_strokes is null or p_strokes not between v_game.holes and v_game.holes * 15
     or p_to_par is null or p_to_par not between -3 * v_game.holes and 12 * v_game.holes
     or not public.teejam_par_ok(v_game.holes, p_strokes, p_to_par) then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  insert into public.teejam_game_scores (game, player, strokes, to_par) values (v_game.id, v_me, p_strokes, p_to_par)
  on conflict (game, player) do update
    set strokes = excluded.strokes, to_par = excluded.to_par, played_at = now()
    where excluded.strokes < public.teejam_game_scores.strokes;
  select count(*) into v_of from public.teejam_game_scores where game = v_game.id;
  select 1 + count(*) into v_place from public.teejam_game_scores s, public.teejam_game_scores mine
   where s.game = v_game.id and mine.game = v_game.id and mine.player = v_me
     and (s.strokes < mine.strokes or (s.strokes = mine.strokes and s.played_at < mine.played_at));
  return jsonb_build_object('ok', true, 'place', v_place, 'of', v_of, 'board', public.teejam_game_board(v_game.id));
end;
$$;

-- The signed-in golfer's tee times this week (started or played), newest first, up to 20.
-- { ok, rows: [{ pin, from, name, holes, days_left, of, place, mine_to_par, best_tag, best_to_par }] }
-- (place and mine_to_par are null where the golfer hasn't played it; best_* where nobody has.)
create or replace function public.teejam_games(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid;
begin
  select player into v_me from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(row order by at desc) from (
      select coalesce(mine.played_at, g.created_at) as at, jsonb_build_object(
        'pin', g.pin,
        'from', (select tag from public.teejam_players where id = g.player),
        'name', g.name, 'holes', g.holes,
        'days_left', greatest(0, ceil(extract(epoch from g.expires_at - now()) / 86400))::integer,
        'of', (select count(*) from public.teejam_game_scores where game = g.id),
        'place', case when mine.player is null then null else 1 + (select count(*) from public.teejam_game_scores s where s.game = g.id
                       and (s.strokes < mine.strokes or (s.strokes = mine.strokes and s.played_at < mine.played_at))) end,
        'mine_to_par', mine.to_par,
        'best_tag', (select p.tag from public.teejam_game_scores s join public.teejam_players p on p.id = s.player
                      where s.game = g.id order by s.strokes, s.played_at limit 1),
        'best_to_par', (select s.to_par from public.teejam_game_scores s where s.game = g.id order by s.strokes, s.played_at limit 1)) as row
      from public.teejam_games g
      left join public.teejam_game_scores mine on mine.game = g.id and mine.player = v_me
      where (g.player = v_me or mine.player is not null) and g.expires_at > now()
      order by coalesce(mine.played_at, g.created_at) desc
      limit 20
    ) recent), '[]'::jsonb));
end;
$$;

revoke all on function public.teejam_game_board(bigint) from public, anon, authenticated;
revoke all on function public.teejam_game_create(uuid, text, text, jsonb, integer, integer, integer), public.teejam_game_open(uuid, text), public.teejam_game_score(uuid, text, integer, integer), public.teejam_games(uuid) from public;
grant execute on function public.teejam_game_create(uuid, text, text, jsonb, integer, integer, integer), public.teejam_game_open(uuid, text), public.teejam_game_score(uuid, text, integer, integer), public.teejam_games(uuid) to anon, authenticated;

-- Tee Jam: daily pots and weekly backing bets on every challenge (D-72).
--
-- Daily pots: each challenge (Closest to the Pin 'pin', Longest Drive 'drive', Long Putt 'putt')
-- has a pot for each day (UTC). A golfer stakes rep on their attempt that day; the best attempt of
-- the day among those who staked takes that day's pot. If none of them has a score that counts (no
-- ball on the green, no drive on the fairway, no putt holed), every stake is refunded.
-- "Best": Closest to the Pin, the nearest ball; Longest Drive and Long Putt, the highest score.
--
-- Weekly backing bets, as Long Putt's (0012), now on Closest to the Pin and Longest Drive too:
-- back any golfer who has played the challenge that week, until a day before the week ends. The
-- week's winner is the top of that challenge's board. Backers of the winner get their stake back
-- plus a share of the losing bets in proportion to their stakes; if nobody backed the winner, the
-- losing bets go to the winner; a week with no winner refunds every bet.
--
-- Rep staked comes off in the game, and is saved with the golfer's rep. Winnings go into rep here
-- and are collected by teejam_putt_claim, which now collects everything owed.
-- Run after 0001-0012. Safe to run more than once.

alter table public.teejam_putt_pot add column if not exists game text not null default 'putt';
alter table public.teejam_putt_pot drop constraint if exists teejam_putt_pot_game_check;
alter table public.teejam_putt_pot add constraint teejam_putt_pot_game_check check (game in ('putt', 'pin', 'drive'));

create table if not exists public.teejam_day_pots (
  id bigint generated always as identity primary key,
  -- Days since 1970 (UTC).
  day integer not null,
  game text not null check (game in ('pin', 'drive', 'putt')),
  player uuid not null references public.teejam_players (id) on delete cascade,
  amount integer not null check (amount > 0 and amount <= 100000),
  created_at timestamptz not null default now()
);
create index if not exists teejam_day_pots_day on public.teejam_day_pots (day, game);

create table if not exists public.teejam_wager_settled (
  -- 'day' or 'week', which day or week, which challenge.
  span text not null check (span in ('day', 'week')),
  at integer not null,
  game text not null,
  primary key (span, at, game)
);

alter table public.teejam_day_pots enable row level security;
alter table public.teejam_wager_settled enable row level security;
revoke all on public.teejam_day_pots, public.teejam_wager_settled from anon, authenticated;

create or replace function public.teejam_today() returns integer language sql stable as $$ select floor(extract(epoch from now()) / 86400)::integer $$;

-- A golfer's best that counts in a challenge between two times: lower is better for 'pin' (so it
-- is negated, to make higher better everywhere). Null if none counts.
create or replace function public.teejam_wager_best(p_game text, p_player uuid, p_from timestamptz, p_to timestamptz)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case p_game
    when 'pin' then (select -min(cm) from public.teejam_ctp where player = p_player and cm is not null and created_at >= p_from and created_at < p_to)
    when 'drive' then (select max(score) from public.teejam_daily where player = p_player and kind = 'drive' and score > 0 and created_at >= p_from and created_at < p_to)
    else (select max(score) from public.teejam_daily where player = p_player and kind = 'putt' and arena = -1 and score > 0 and created_at >= p_from and created_at < p_to)
  end;
$$;

-- The time a day, or a week (as teejam_week counts them), begins.
create or replace function public.teejam_day_start(p_day integer) returns timestamptz language sql immutable as $$ select to_timestamp(p_day::double precision * 86400) $$;
create or replace function public.teejam_week_start(p_week integer) returns timestamptz language sql immutable as $$ select to_timestamp((p_week::double precision * 7 + 3) * 86400) $$;

-- Pays out a set of backing bets on a winner (or refunds them all when there is none).
create or replace function public.teejam_wager_pay_bets(p_week integer, p_game text, p_winner uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_losing integer;
  v_backing integer;
  v_bet record;
begin
  if p_winner is null then
    insert into public.teejam_putt_payouts (week, player, rep, why)
    select p_week, player, sum(amount), 'BETS REFUNDED' from public.teejam_putt_pot where week = p_week and game = p_game and kind = 'bet' group by player;
    return;
  end if;
  select coalesce(sum(amount), 0) into v_losing from public.teejam_putt_pot where week = p_week and game = p_game and kind = 'bet' and backed <> p_winner;
  select coalesce(sum(amount), 0) into v_backing from public.teejam_putt_pot where week = p_week and game = p_game and kind = 'bet' and backed = p_winner;
  if v_backing = 0 then
    if v_losing > 0 then insert into public.teejam_putt_payouts (week, player, rep, why) values (p_week, p_winner, v_losing, 'NOBODY BACKED YOU: THE BETS ARE YOURS'); end if;
  else
    for v_bet in select player, sum(amount) as stake from public.teejam_putt_pot where week = p_week and game = p_game and kind = 'bet' and backed = p_winner group by player loop
      insert into public.teejam_putt_payouts (week, player, rep, why)
      values (p_week, v_bet.player, v_bet.stake + floor(v_losing::numeric * v_bet.stake / v_backing)::integer, 'BET WON');
    end loop;
  end if;
end;
$$;

-- Settles every finished day's pots and every finished week's Closest to the Pin and Longest
-- Drive bets not yet settled. (Long Putt's week is settled by teejam_putt_settle, from 0012.)
create or replace function public.teejam_wagers_settle()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today integer := public.teejam_today();
  v_week integer := public.teejam_week();
  v_row record;
  v_winner uuid;
  v_best integer;
  v_pot integer;
begin
  -- Daily pots.
  for v_row in
    select distinct p.day, p.game from public.teejam_day_pots p
    where p.day < v_today and not exists (select 1 from public.teejam_wager_settled s where s.span = 'day' and s.at = p.day and s.game = p.game)
    order by p.day
  loop
    insert into public.teejam_wager_settled (span, at, game) values ('day', v_row.day, v_row.game);
    select sum(amount) into v_pot from public.teejam_day_pots where day = v_row.day and game = v_row.game;
    -- The best of the day among the stakers; the first to set it wins a tie.
    select s.player, s.best into v_winner, v_best from (
      select p.player, public.teejam_wager_best(v_row.game, p.player, public.teejam_day_start(v_row.day), public.teejam_day_start(v_row.day + 1)) as best, min(p.created_at) as at
      from public.teejam_day_pots p where p.day = v_row.day and p.game = v_row.game group by p.player
    ) s where s.best is not null order by s.best desc, s.at limit 1;
    if v_winner is null then
      insert into public.teejam_putt_payouts (week, player, rep, why)
      select v_row.day, player, sum(amount), 'DAILY POT REFUNDED' from public.teejam_day_pots where day = v_row.day and game = v_row.game group by player;
    else
      insert into public.teejam_putt_payouts (week, player, rep, why) values (v_row.day, v_winner, v_pot, 'DAILY POT WON');
    end if;
  end loop;
  -- Weekly backing bets on Closest to the Pin and Longest Drive.
  for v_row in
    select distinct p.week, p.game from public.teejam_putt_pot p
    where p.game in ('pin', 'drive') and p.week < v_week
      and not exists (select 1 from public.teejam_wager_settled s where s.span = 'week' and s.at = p.week and s.game = p.game)
    order by p.week
  loop
    insert into public.teejam_wager_settled (span, at, game) values ('week', v_row.week, v_row.game);
    v_winner := null;
    if v_row.game = 'pin' then
      select player into v_winner from public.teejam_ctp where week = v_row.week and cm is not null order by cm, created_at limit 1;
    else
      select player into v_winner from public.teejam_daily where kind = 'drive' and week = v_row.week and score > 0 order by score desc, created_at limit 1;
    end if;
    perform public.teejam_wager_pay_bets(v_row.week, v_row.game, v_winner);
  end loop;
end;
$$;

-- Stakes rep on today's attempt at a challenge (into today's pot). { ok, pot }
create or replace function public.teejam_wager_stake(p_token uuid, p_game text, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_today integer := public.teejam_today();
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_game is null or p_game not in ('pin', 'drive', 'putt') then return jsonb_build_object('ok', false, 'reason', 'bad-game'); end if;
  if p_amount is null or p_amount < 10 or p_amount > 100000 then return jsonb_build_object('ok', false, 'reason', 'bad-amount'); end if;
  if (select rep from public.teejam_players where id = v_player) < p_amount then return jsonb_build_object('ok', false, 'reason', 'no-rep'); end if;
  insert into public.teejam_day_pots (day, game, player, amount) values (v_today, p_game, v_player, p_amount);
  return jsonb_build_object('ok', true, 'pot', (select sum(amount) from public.teejam_day_pots where day = v_today and game = p_game));
end;
$$;

-- Backs a golfer to win this week's challenge. Long Putt's bets go through here too. { ok } or a reason.
create or replace function public.teejam_wager_back(p_token uuid, p_game text, p_tag text, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_backed uuid;
  v_week integer := public.teejam_week();
begin
  if p_game = 'putt' then return public.teejam_putt_bet(p_token, p_tag, p_amount); end if;
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_game is null or p_game not in ('pin', 'drive') then return jsonb_build_object('ok', false, 'reason', 'bad-game'); end if;
  if extract(epoch from now()) / 86400 >= v_week * 7 + 9 then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if p_amount is null or p_amount < 10 or p_amount > 100000 then return jsonb_build_object('ok', false, 'reason', 'bad-amount'); end if;
  if (select rep from public.teejam_players where id = v_player) < p_amount then return jsonb_build_object('ok', false, 'reason', 'no-rep'); end if;
  select p.id into v_backed from public.teejam_players p where p.tag = p_tag
    and (case p_game
      when 'pin' then exists (select 1 from public.teejam_ctp c where c.player = p.id and c.week = v_week and c.cm is not null)
      else exists (select 1 from public.teejam_daily d where d.player = p.id and d.kind = 'drive' and d.week = v_week and d.score is not null) end);
  if v_backed is null then return jsonb_build_object('ok', false, 'reason', 'not-on-board'); end if;
  insert into public.teejam_putt_pot (week, player, kind, backed, amount, game) values (v_week, v_player, 'bet', v_backed, p_amount, p_game);
  return jsonb_build_object('ok', true);
end;
$$;

-- A challenge's wagers: today's pot (total, stakers, the leader among them and their best, the
-- golfer's own stake), and this week's backing (how much rides on each golfer, the golfer's own
-- bets, whether bets are open). For 'pin' a best is centimetres from the hole.
create or replace function public.teejam_wager_board(p_token uuid, p_game text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today integer := public.teejam_today();
  v_week integer := public.teejam_week();
  v_player uuid;
begin
  if p_game is null or p_game not in ('pin', 'drive', 'putt') then return jsonb_build_object('ok', false, 'reason', 'bad-game'); end if;
  perform public.teejam_wagers_settle();
  if p_token is not null then select player into v_player from public.teejam_sessions where token = p_token; end if;
  return jsonb_build_object(
    'ok', true,
    'pot', coalesce((select sum(amount) from public.teejam_day_pots where day = v_today and game = p_game), 0),
    'mine', coalesce((select sum(amount) from public.teejam_day_pots where day = v_today and game = p_game and player = v_player), 0),
    'stakers', (select count(distinct player) from public.teejam_day_pots where day = v_today and game = p_game),
    'leader', (
      select jsonb_build_object('tag', p.tag, 'best', case when p_game = 'pin' then -s.best else s.best end) from (
        select d.player, public.teejam_wager_best(p_game, d.player, public.teejam_day_start(v_today), public.teejam_day_start(v_today + 1)) as best, min(d.created_at) as at
        from public.teejam_day_pots d where d.day = v_today and d.game = p_game group by d.player
      ) s join public.teejam_players p on p.id = s.player where s.best is not null order by s.best desc, s.at limit 1),
    'backing', coalesce((
      select jsonb_agg(jsonb_build_object('tag', p.tag, 'amount', b.total))
      from (select backed, sum(amount) as total from public.teejam_putt_pot where week = v_week and game = p_game and kind = 'bet' group by backed) b
      join public.teejam_players p on p.id = b.backed), '[]'::jsonb),
    'bets', coalesce((
      select jsonb_agg(jsonb_build_object('tag', p.tag, 'amount', b.amount) order by b.created_at)
      from public.teejam_putt_pot b join public.teejam_players p on p.id = b.backed
      where b.week = v_week and b.game = p_game and b.kind = 'bet' and b.player = v_player), '[]'::jsonb),
    'betsOpen', extract(epoch from now()) / 86400 < v_week * 7 + 9);
end;
$$;

-- 0012's bets and entries are Long Putt's: keep them to that game.
create or replace function public.teejam_putt_pot_of(p_week integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.teejam_putt_house()
    + coalesce((select sum(amount) from public.teejam_putt_pot where week = p_week and game = 'putt' and kind = 'entry'), 0)::integer
    + coalesce((select pot from public.teejam_putt_weeks where week = p_week - 1 and rolled), 0);
$$;

-- Replaces 0012's: Long Putt's week settles from its own bets and entries only.
create or replace function public.teejam_putt_settle()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_now integer := public.teejam_week();
  v_week integer;
  v_pot integer;
  v_winner uuid;
  v_score integer;
begin
  for v_week in
    select w from (
      select distinct week as w from public.teejam_putt_pot where game = 'putt'
      union select distinct week from public.teejam_daily where kind = 'putt' and arena = -1
    ) weeks
    where w < v_now and not exists (select 1 from public.teejam_putt_weeks s where s.week = w)
    order by w
  loop
    v_pot := public.teejam_putt_pot_of(v_week);
    v_winner := null;
    v_score := null;
    select d.player, d.score into v_winner, v_score from public.teejam_daily d
    where d.kind = 'putt' and d.arena = -1 and d.week = v_week and d.score > 0
    order by d.score desc, d.created_at limit 1;
    insert into public.teejam_putt_weeks (week, winner, score, pot, rolled) values (v_week, v_winner, v_score, v_pot, v_winner is null);
    if v_winner is not null then
      insert into public.teejam_putt_payouts (week, player, rep, why) values (v_week, v_winner, v_pot, 'LONG PUTT POT');
    end if;
    perform public.teejam_wager_pay_bets(v_week, 'putt', v_winner);
  end loop;
end;
$$;

-- Replaces 0012's: collects everything owed (Long Putt, daily pots, every challenge's bets).
create or replace function public.teejam_putt_claim(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_rep integer;
  v_lines jsonb;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  perform public.teejam_putt_settle();
  perform public.teejam_wagers_settle();
  with mine as (
    update public.teejam_putt_payouts set claimed = true where player = v_player and not claimed returning rep, why
  )
  select coalesce(sum(rep), 0), coalesce(jsonb_agg(jsonb_build_object('why', why, 'rep', rep)), '[]'::jsonb) into v_rep, v_lines from mine;
  if v_rep > 0 then
    update public.teejam_players set rep = rep + v_rep, rep_earned = rep_earned + v_rep where id = v_player;
  end if;
  return jsonb_build_object('ok', true, 'rep', v_rep, 'lines', v_lines);
end;
$$;

revoke all on function public.teejam_today(), public.teejam_wager_best(text, uuid, timestamptz, timestamptz), public.teejam_day_start(integer), public.teejam_week_start(integer),
  public.teejam_wager_pay_bets(integer, text, uuid), public.teejam_wagers_settle(), public.teejam_wager_stake(uuid, text, integer),
  public.teejam_wager_back(uuid, text, text, integer), public.teejam_wager_board(uuid, text) from public;
grant execute on function public.teejam_wager_stake(uuid, text, integer), public.teejam_wager_back(uuid, text, text, integer), public.teejam_wager_board(uuid, text) to anon, authenticated;

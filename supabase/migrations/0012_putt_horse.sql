-- Tee Jam: Long Putt becomes HORSE on a giant green, with a pot and side bets (D-70).
-- Each week has one giant green. A golfer picks any spot on it and putts; a holed putt scores its
-- length in tenths of a foot (50.1 ft is 501), a miss scores 0. The longest holed putt wins.
--
-- The pot: every counted try puts 100 rep in, and the house adds 1,000 a week. The week's winner
-- takes it all. If nobody holes a putt all week, it rolls over to the next week.
-- Side bets: anyone signed in can back a golfer on the board with rep, until a day before the week
-- ends. Backers of the winner get their stake back plus a share of every losing bet, in
-- proportion to their stake. If nobody backed the winner, the losing bets go to the winner. On a
-- week with no winner every bet is refunded.
--
-- Rep spent (entries and bets) is taken off by the game, as a shop purchase is, and saved with
-- the golfer's rep; this records it. Winnings are paid here, into rep, and collected by the game
-- with teejam_putt_claim, as the weekly prizes are (0008).
-- The old fixed top-three prize no longer pays for Long Putt from the week this is first used.
-- Run after 0001-0011. Safe to run more than once.

create table if not exists public.teejam_putt_pot (
  id bigint generated always as identity primary key,
  week integer not null,
  player uuid not null references public.teejam_players (id) on delete cascade,
  kind text not null check (kind in ('entry', 'bet')),
  -- For a bet: the golfer backed.
  backed uuid references public.teejam_players (id) on delete cascade,
  amount integer not null check (amount > 0 and amount <= 100000),
  created_at timestamptz not null default now()
);
create index if not exists teejam_putt_pot_week on public.teejam_putt_pot (week, kind);

create table if not exists public.teejam_putt_weeks (
  week integer primary key,
  winner uuid references public.teejam_players (id) on delete set null,
  score integer,
  pot integer not null,
  rolled boolean not null,
  settled_at timestamptz not null default now()
);

create table if not exists public.teejam_putt_payouts (
  id bigint generated always as identity primary key,
  week integer not null,
  player uuid not null references public.teejam_players (id) on delete cascade,
  rep integer not null check (rep > 0),
  why text not null,
  claimed boolean not null default false
);
create index if not exists teejam_putt_payouts_player on public.teejam_putt_payouts (player, claimed);

alter table public.teejam_putt_pot enable row level security;
alter table public.teejam_putt_weeks enable row level security;
alter table public.teejam_putt_payouts enable row level security;
revoke all on public.teejam_putt_pot, public.teejam_putt_weeks, public.teejam_putt_payouts from anon, authenticated;

-- The house's part of every week's pot, and a try's entry.
create or replace function public.teejam_putt_house() returns integer language sql immutable as $$ select 1000 $$;
create or replace function public.teejam_putt_entry() returns integer language sql immutable as $$ select 100 $$;

-- What a week's pot holds: the house's 1,000, every entry, and whatever rolled over into it.
create or replace function public.teejam_putt_pot_of(p_week integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.teejam_putt_house()
    + coalesce((select sum(amount) from public.teejam_putt_pot where week = p_week and kind = 'entry'), 0)::integer
    + coalesce((select pot from public.teejam_putt_weeks where week = p_week - 1 and rolled), 0);
$$;

-- Settles every finished week not yet settled, oldest first: the pot to the winner (or rolled
-- over), bets paid or refunded. Called by the board and the claim.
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
  v_losing integer;
  v_backing integer;
  v_bet record;
begin
  for v_week in
    select w from (
      select distinct week as w from public.teejam_putt_pot
      union select distinct week from public.teejam_daily where kind = 'putt' and arena = -1
    ) weeks
    where w < v_now and not exists (select 1 from public.teejam_putt_weeks s where s.week = w)
    order by w
  loop
    v_pot := public.teejam_putt_pot_of(v_week);
    -- The longest holed putt of the week; the first to hole it wins a tie.
    select d.player, d.score into v_winner, v_score from public.teejam_daily d
    where d.kind = 'putt' and d.arena = -1 and d.week = v_week and d.score > 0
    order by d.score desc, d.created_at limit 1;
    if v_winner is null then
      insert into public.teejam_putt_weeks (week, winner, score, pot, rolled) values (v_week, null, null, v_pot, true);
      -- Every bet back.
      insert into public.teejam_putt_payouts (week, player, rep, why)
      select v_week, player, sum(amount), 'BETS REFUNDED' from public.teejam_putt_pot where week = v_week and kind = 'bet' group by player;
      continue;
    end if;
    insert into public.teejam_putt_weeks (week, winner, score, pot, rolled) values (v_week, v_winner, v_score, v_pot, false);
    insert into public.teejam_putt_payouts (week, player, rep, why) values (v_week, v_winner, v_pot, 'LONG PUTT POT');
    select coalesce(sum(amount), 0) into v_losing from public.teejam_putt_pot where week = v_week and kind = 'bet' and backed <> v_winner;
    select coalesce(sum(amount), 0) into v_backing from public.teejam_putt_pot where week = v_week and kind = 'bet' and backed = v_winner;
    if v_backing = 0 then
      if v_losing > 0 then insert into public.teejam_putt_payouts (week, player, rep, why) values (v_week, v_winner, v_losing, 'NOBODY BACKED YOU: THE BETS ARE YOURS'); end if;
    else
      for v_bet in
        select player, sum(amount) as stake from public.teejam_putt_pot where week = v_week and kind = 'bet' and backed = v_winner group by player
      loop
        insert into public.teejam_putt_payouts (week, player, rep, why)
        values (v_week, v_bet.player, v_bet.stake + floor(v_losing::numeric * v_bet.stake / v_backing)::integer, 'BET WON');
      end loop;
    end if;
  end loop;
end;
$$;

-- Starts a counted Long Putt try: five a day, and the entry goes in the pot. { ok, id, left, pot }
create or replace function public.teejam_putt_start(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
  v_today integer;
  v_id bigint;
  v_week integer := public.teejam_week();
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select count(*) into v_today from public.teejam_daily where player = v_player and kind = 'putt' and created_at >= date_trunc('day', now());
  if v_today >= 5 then return jsonb_build_object('ok', false, 'reason', 'no-tries', 'left', 0); end if;
  -- (arena -1 marks a HORSE putt: the old Long Putt rows have none.)
  insert into public.teejam_daily (player, kind, week, arena) values (v_player, 'putt', v_week, -1) returning id into v_id;
  insert into public.teejam_putt_pot (week, player, kind, amount) values (v_week, v_player, 'entry', public.teejam_putt_entry());
  -- From now on this week's Long Putt is paid from the pot, not the old fixed prize.
  insert into public.teejam_daily_settled (week, kind) values (v_week, 'putt') on conflict do nothing;
  return jsonb_build_object('ok', true, 'id', v_id, 'left', 4 - v_today, 'pot', public.teejam_putt_pot_of(v_week));
end;
$$;

-- Records a finished Long Putt: tenths of a foot if holed (0 if not), and where it was putted from.
create or replace function public.teejam_putt_finish(p_token uuid, p_id bigint, p_score integer, p_x real, p_z real)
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
  select * into v_try from public.teejam_daily where id = p_id and player = v_player and kind = 'putt' and arena = -1 for update;
  if not found or v_try.score is not null or v_try.created_at < now() - interval '15 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'no-try');
  end if;
  if p_score is null or p_score < 0 or p_score > 3000 then return jsonb_build_object('ok', false, 'reason', 'bad-score'); end if;
  if p_x is null or p_z is null or abs(p_x) > 2000 or abs(p_z) > 2000 then return jsonb_build_object('ok', false, 'reason', 'bad-spot'); end if;
  update public.teejam_daily set score = p_score, spot_x = p_x, spot_z = p_z where id = v_try.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Backs a golfer on this week's board with rep. Bets close a day before the week ends.
create or replace function public.teejam_putt_bet(p_token uuid, p_tag text, p_amount integer)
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
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  -- The week runs (week * 7 + 3) days to (week * 7 + 10) days from 1970; bets close at day 9 of it.
  if extract(epoch from now()) / 86400 >= v_week * 7 + 9 then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if p_amount is null or p_amount < 10 or p_amount > 100000 then return jsonb_build_object('ok', false, 'reason', 'bad-amount'); end if;
  if (select rep from public.teejam_players where id = v_player) < p_amount then return jsonb_build_object('ok', false, 'reason', 'no-rep'); end if;
  select p.id into v_backed from public.teejam_players p
  where p.tag = p_tag and exists (select 1 from public.teejam_daily d where d.player = p.id and d.kind = 'putt' and d.arena = -1 and d.week = v_week and d.score is not null);
  if v_backed is null then return jsonb_build_object('ok', false, 'reason', 'not-on-board'); end if;
  insert into public.teejam_putt_pot (week, player, kind, backed, amount) values (v_week, v_player, 'bet', v_backed, p_amount);
  return jsonb_build_object('ok', true);
end;
$$;

-- This week's Long Putt: the pot (and what rolled into it), each golfer's best (longest holed,
-- where from, how much is riding on them), the signed-in golfer's bets and tries left, whether
-- bets are open, and how last week went.
create or replace function public.teejam_putt_board(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_week integer := public.teejam_week();
  v_player uuid;
  v_left integer;
begin
  perform public.teejam_putt_settle();
  if p_token is not null then
    select player into v_player from public.teejam_sessions where token = p_token;
    if v_player is not null then
      select 5 - count(*) into v_left from public.teejam_daily where player = v_player and kind = 'putt' and created_at >= date_trunc('day', now());
    end if;
  end if;
  return jsonb_build_object(
    'ok', true, 'week', v_week, 'left', greatest(v_left, 0),
    'pot', public.teejam_putt_pot_of(v_week),
    'rolled', coalesce((select pot from public.teejam_putt_weeks where week = v_week - 1 and rolled), 0),
    'betsOpen', extract(epoch from now()) / 86400 < v_week * 7 + 9,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('tag', tag, 'score', score, 'photo', photo, 'x', spot_x, 'z', spot_z,
        'backing', coalesce((select sum(amount) from public.teejam_putt_pot b where b.week = v_week and b.kind = 'bet' and b.backed = best.player), 0)) order by score desc, at) from (
        select * from (
          select distinct on (d.player) d.player, p.tag, p.photo, d.score, d.spot_x, d.spot_z, d.created_at as at
          from public.teejam_daily d join public.teejam_players p on p.id = d.player
          where d.kind = 'putt' and d.arena = -1 and d.week = v_week and d.score is not null
          order by d.player, d.score desc, d.created_at
        ) bests order by score desc, at limit 10
      ) best), '[]'::jsonb),
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('tag', p.tag, 'amount', b.amount) order by b.created_at)
      from public.teejam_putt_pot b join public.teejam_players p on p.id = b.backed
      where b.week = v_week and b.kind = 'bet' and b.player = v_player), '[]'::jsonb),
    'last', (
      select jsonb_build_object('tag', p.tag, 'score', w.score, 'pot', w.pot, 'rolled', w.rolled)
      from public.teejam_putt_weeks w left join public.teejam_players p on p.id = w.winner
      where w.week = v_week - 1));
end;
$$;

-- Settles finished weeks and pays the signed-in golfer whatever is theirs and not yet collected,
-- straight into their rep. { ok, rep, lines: [{ why, rep }] }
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

-- The range check on teejam_daily.arena (0011) allows 0-11; HORSE putts are marked -1.
alter table public.teejam_daily drop constraint if exists teejam_daily_arena_check;
alter table public.teejam_daily add constraint teejam_daily_arena_check check (arena is null or arena between -1 and 11);

revoke all on function public.teejam_putt_house(), public.teejam_putt_entry(), public.teejam_putt_pot_of(integer), public.teejam_putt_settle(),
  public.teejam_putt_start(uuid), public.teejam_putt_finish(uuid, bigint, integer, real, real), public.teejam_putt_bet(uuid, text, integer),
  public.teejam_putt_board(uuid), public.teejam_putt_claim(uuid) from public;
grant execute on function public.teejam_putt_start(uuid), public.teejam_putt_finish(uuid, bigint, integer, real, real), public.teejam_putt_bet(uuid, text, integer),
  public.teejam_putt_board(uuid), public.teejam_putt_claim(uuid) to anon, authenticated;

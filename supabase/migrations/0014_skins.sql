-- Tee Jam skins: a tee time can be played for skins. Whoever starts it sets the ante (rep a hole).
-- Each golfer's FIRST round there is their skins card; they ante that many rep for every hole.
-- Each hole is worth the ante times the number of cards. The lowest score on a hole, alone,
-- wins it. A tie carries the hole's worth on to the next. Whatever is still carried after the
-- last hole is split among the golfers tied for lowest on it.
-- Skins are paid when the tee time runs out (a week) or when its starter settles them, into
-- teejam_putt_payouts, and collected at sign-in like every other pot.
-- Run after 0001-0013. Safe to run more than once.

alter table public.teejam_games add column if not exists skins integer not null default 0;
alter table public.teejam_games add column if not exists skins_settled boolean not null default false;
alter table public.teejam_games drop constraint if exists teejam_games_skins_check;
alter table public.teejam_games add constraint teejam_games_skins_check check (skins between 0 and 1000);
alter table public.teejam_game_scores add column if not exists card integer[];
alter table public.teejam_game_scores add column if not exists card_at timestamptz;

-- A skins tee time's table: every hole and who took it, and each golfer's ante, winnings and net.
-- { ante, cards, holes: [{ hole, tag (null when carried), worth }], players: [{ tag, photo, card, ante, won, net }], left, settled }
create or replace function public.teejam_skins_table(p_game bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_game public.teejam_games;
  v_cards integer;
  v_carry integer := 0;
  v_holes jsonb := '[]'::jsonb;
  v_won jsonb := '{}'::jsonb;
  v_low integer;
  v_lows integer;
  v_winner text;
  v_tied text[];
  v_share integer;
  v_h integer;
begin
  select * into v_game from public.teejam_games where id = p_game;
  if not found or v_game.skins = 0 then return null; end if;
  select count(*) into v_cards from public.teejam_game_scores where game = p_game and card is not null;
  for v_h in 1 .. v_game.holes loop
    v_carry := v_carry + v_game.skins * v_cards;
    select min(card[v_h]) into v_low from public.teejam_game_scores where game = p_game and card is not null;
    select count(*), min(p.tag), array_agg(p.tag order by s.card_at) into v_lows, v_winner, v_tied
      from public.teejam_game_scores s join public.teejam_players p on p.id = s.player
     where s.game = p_game and s.card is not null and s.card[v_h] = v_low;
    if v_cards > 0 and v_lows = 1 then
      v_holes := v_holes || jsonb_build_object('hole', v_h, 'tag', v_winner, 'worth', v_carry);
      v_won := jsonb_set(v_won, array[v_winner], to_jsonb(coalesce((v_won ->> v_winner)::integer, 0) + v_carry));
      v_carry := 0;
    else
      v_holes := v_holes || jsonb_build_object('hole', v_h, 'tag', null, 'worth', v_carry);
      -- Still carried after the last hole: split among those tied for lowest on it (the odd rep to the first card in).
      if v_h = v_game.holes and v_cards > 0 and v_carry > 0 then
        v_share := v_carry / v_lows;
        for v_h in 1 .. v_lows loop
          v_won := jsonb_set(v_won, array[v_tied[v_h]], to_jsonb(coalesce((v_won ->> v_tied[v_h])::integer, 0) + v_share + case when v_h = 1 then v_carry - v_share * v_lows else 0 end));
        end loop;
        v_carry := 0;
        exit;
      end if;
    end if;
  end loop;
  return jsonb_build_object(
    'ante', v_game.skins, 'cards', v_cards, 'holes', v_holes, 'settled', v_game.skins_settled,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('tag', p.tag, 'photo', p.photo, 'card', to_jsonb(s.card),
               'ante', v_game.skins * v_game.holes,
               'won', coalesce((v_won ->> p.tag)::integer, 0),
               'net', coalesce((v_won ->> p.tag)::integer, 0) - v_game.skins * v_game.holes)
             order by coalesce((v_won ->> p.tag)::integer, 0) desc, s.card_at)
        from public.teejam_game_scores s join public.teejam_players p on p.id = s.player
       where s.game = p_game and s.card is not null), '[]'::jsonb));
end;
$$;

-- Pays out skins tee times that are over (run out, or settled by their starter) and not yet paid.
create or replace function public.teejam_skins_settle(p_game bigint default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_game public.teejam_games;
  v_table jsonb;
  v_row jsonb;
begin
  for v_game in
    select * from public.teejam_games
     where skins > 0 and not skins_settled and (expires_at <= now() or id = p_game)
     for update skip locked
  loop
    v_table := public.teejam_skins_table(v_game.id);
    for v_row in select * from jsonb_array_elements(coalesce(v_table -> 'players', '[]'::jsonb)) loop
      if (v_row ->> 'won')::integer > 0 then
        insert into public.teejam_putt_payouts (week, player, rep, why)
        select public.teejam_week(), p.id, (v_row ->> 'won')::integer, 'SKINS · TEE TIME ' || v_game.pin
          from public.teejam_players p where p.tag = v_row ->> 'tag';
      end if;
    end loop;
    update public.teejam_games set skins_settled = true where id = v_game.id;
  end loop;
end;
$$;

-- Starts a skins tee time: as teejam_game_create (no round yet), with an ante of p_skins rep a hole.
create or replace function public.teejam_game_create_skins(p_token uuid, p_course text, p_name text, p_spec jsonb, p_holes integer, p_skins integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_made jsonb;
begin
  if p_skins is null or p_skins not between 1 and 1000 then return jsonb_build_object('ok', false, 'reason', 'bad-score'); end if;
  v_made := public.teejam_game_create(p_token, p_course, p_name, p_spec, p_holes, null, null);
  if (v_made ->> 'ok')::boolean then
    update public.teejam_games set skins = p_skins
     where id = (select id from public.teejam_games where pin = v_made ->> 'pin' and expires_at > now() order by created_at desc limit 1);
  end if;
  return v_made;
end;
$$;

-- A golfer's skins card: the strokes on each hole of their first round there. They must hold the
-- ante (the client takes it off their rep). { ok, skins } or { ok: false, reason }: 'session',
-- 'no-such-pin', 'not-skins', 'settled', 'already' (the first round is the card), 'bad-score'
-- (including no round posted there yet), 'no-rep'.
create or replace function public.teejam_skins_card(p_token uuid, p_pin text, p_card integer[])
returns jsonb
language plpgsql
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
  if v_game.skins = 0 then return jsonb_build_object('ok', false, 'reason', 'not-skins'); end if;
  if v_game.skins_settled then return jsonb_build_object('ok', false, 'reason', 'settled'); end if;
  if p_card is null or coalesce(array_length(p_card, 1), 0) <> v_game.holes
     or exists (select 1 from unnest(p_card) n where n is null or n not between 1 and 15) then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  if exists (select 1 from public.teejam_game_scores where game = v_game.id and player = v_me and card is not null) then
    return jsonb_build_object('ok', false, 'reason', 'already');
  end if;
  if (select rep from public.teejam_players where id = v_me) < v_game.skins * v_game.holes then
    return jsonb_build_object('ok', false, 'reason', 'no-rep');
  end if;
  -- The round goes on the board first (teejam_game_score); the card rides on that row, and can't
  -- add up to less than the best round posted there.
  update public.teejam_game_scores set card = p_card, card_at = now()
   where game = v_game.id and player = v_me and strokes <= (select sum(n) from unnest(p_card) n);
  if not found then return jsonb_build_object('ok', false, 'reason', 'bad-score'); end if;
  return jsonb_build_object('ok', true, 'skins', public.teejam_skins_table(v_game.id));
end;
$$;

-- The starter pays the skins out now, instead of waiting for the week to run out.
-- { ok, skins } or { ok: false, reason }: 'session', 'no-such-pin', 'not-yours', 'not-skins'.
create or replace function public.teejam_skins_close(p_token uuid, p_pin text)
returns jsonb
language plpgsql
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
  if v_game.player <> v_me then return jsonb_build_object('ok', false, 'reason', 'not-yours'); end if;
  if v_game.skins = 0 then return jsonb_build_object('ok', false, 'reason', 'not-skins'); end if;
  perform public.teejam_skins_settle(v_game.id);
  return jsonb_build_object('ok', true, 'skins', public.teejam_skins_table(v_game.id));
end;
$$;

-- teejam_game_open, as in 0010, now with the skins table (null for stroke play).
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
    'carded', exists (select 1 from public.teejam_game_scores where game = v_game.id and player = v_me and card is not null),
    'skins', public.teejam_skins_table(v_game.id),
    'board', public.teejam_game_board(v_game.id));
end;
$$;

-- The claim (0012, 0013) also pays out finished skins games.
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
  perform public.teejam_skins_settle();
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

revoke all on function public.teejam_skins_table(bigint), public.teejam_skins_settle(bigint) from public, anon, authenticated;
revoke all on function public.teejam_game_create_skins(uuid, text, text, jsonb, integer, integer), public.teejam_skins_card(uuid, text, integer[]), public.teejam_skins_close(uuid, text) from public;
grant execute on function public.teejam_game_create_skins(uuid, text, text, jsonb, integer, integer), public.teejam_skins_card(uuid, text, integer[]), public.teejam_skins_close(uuid, text) to anon, authenticated;

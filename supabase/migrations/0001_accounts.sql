-- Tee Jam accounts: a tag and a PIN, arcade style, with an optional email for recovery later.
-- Holds each golfer's rep and wardrobe. Everything is prefixed teejam_ so it can share a project.
--
-- Nothing here is readable or writable directly: row level security is on with no policies, and
-- the game talks only to the three functions at the bottom.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.teejam_players (
  id uuid primary key default gen_random_uuid(),
  tag text not null unique check (tag ~ '^[A-Z0-9]{3,12}$'),
  pin_hash text not null,
  email text,
  rep integer not null default 0 check (rep >= 0),
  rep_earned integer not null default 0 check (rep_earned >= 0),
  locker jsonb not null default '{}'::jsonb,
  failed_pins integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.teejam_sessions (
  token uuid primary key default gen_random_uuid(),
  player uuid not null references public.teejam_players (id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists teejam_sessions_player on public.teejam_sessions (player);

alter table public.teejam_players enable row level security;
alter table public.teejam_sessions enable row level security;
revoke all on public.teejam_players, public.teejam_sessions from anon, authenticated;

-- Signs a golfer in, or makes the account if the tag is new.
-- Returns { ok, token, tag, created, rep, rep_earned, locker } or { ok: false, reason }.
-- reason: 'tag' (3-12 letters or digits), 'pin' (4 digits), 'wrong-pin', 'locked' (too many wrong PINs; wait).
create or replace function public.teejam_sign_in(p_tag text, p_pin text, p_email text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tag text := upper(trim(coalesce(p_tag, '')));
  v_player public.teejam_players;
  v_token uuid;
  v_created boolean := false;
begin
  if v_tag !~ '^[A-Z0-9]{3,12}$' then return jsonb_build_object('ok', false, 'reason', 'tag'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return jsonb_build_object('ok', false, 'reason', 'pin'); end if;

  select * into v_player from public.teejam_players where tag = v_tag for update;
  if not found then
    insert into public.teejam_players (tag, pin_hash, email)
    values (v_tag, crypt(p_pin, gen_salt('bf', 8)), nullif(trim(coalesce(p_email, '')), ''))
    returning * into v_player;
    v_created := true;
  else
    if v_player.locked_until is not null and v_player.locked_until > now() then
      return jsonb_build_object('ok', false, 'reason', 'locked', 'seconds', ceil(extract(epoch from v_player.locked_until - now())));
    end if;
    if v_player.pin_hash <> crypt(p_pin, v_player.pin_hash) then
      -- Five wrong PINs in a row lock the tag for five minutes; a PIN is only four digits.
      update public.teejam_players
      set failed_pins = case when failed_pins + 1 >= 5 then 0 else failed_pins + 1 end,
          locked_until = case when failed_pins + 1 >= 5 then now() + interval '5 minutes' else null end
      where id = v_player.id;
      return jsonb_build_object('ok', false, 'reason', 'wrong-pin');
    end if;
    update public.teejam_players set failed_pins = 0, locked_until = null where id = v_player.id;
  end if;

  -- A golfer keeps at most five sessions (five devices); the oldest go.
  delete from public.teejam_sessions where token in (
    select token from public.teejam_sessions where player = v_player.id order by seen_at desc offset 4
  );
  insert into public.teejam_sessions (player) values (v_player.id) returning token into v_token;
  return jsonb_build_object('ok', true, 'token', v_token, 'tag', v_player.tag, 'created', v_created,
    'rep', v_player.rep, 'rep_earned', v_player.rep_earned, 'locker', v_player.locker);
end;
$$;

-- What the server holds for a signed-in golfer. { ok: false, reason: 'session' } when the token is not known.
create or replace function public.teejam_load(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player public.teejam_players;
begin
  update public.teejam_sessions set seen_at = now() where token = p_token;
  select p.* into v_player from public.teejam_players p join public.teejam_sessions s on s.player = p.id where s.token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  return jsonb_build_object('ok', true, 'tag', v_player.tag, 'rep', v_player.rep, 'rep_earned', v_player.rep_earned, 'locker', v_player.locker);
end;
$$;

-- Saves a signed-in golfer's rep and wardrobe. The game is trusted for the numbers (see DECISIONS D-34).
create or replace function public.teejam_save(p_token uuid, p_rep integer, p_rep_earned integer, p_locker jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if p_rep is null or p_rep < 0 or p_rep_earned is null or p_rep_earned < p_rep or p_locker is null
     or jsonb_typeof(p_locker) <> 'object' or pg_column_size(p_locker) > 200000 then
    return jsonb_build_object('ok', false, 'reason', 'bad-save');
  end if;
  update public.teejam_players
  set rep = p_rep, rep_earned = greatest(rep_earned, p_rep_earned), locker = p_locker, updated_at = now()
  where id = v_player;
  update public.teejam_sessions set seen_at = now() where token = p_token;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.teejam_sign_in(text, text, text), public.teejam_load(uuid), public.teejam_save(uuid, integer, integer, jsonb) from public;
grant execute on function public.teejam_sign_in(text, text, text), public.teejam_load(uuid), public.teejam_save(uuid, integer, integer, jsonb) to anon, authenticated;

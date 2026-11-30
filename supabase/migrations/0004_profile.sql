-- Tee Jam accounts, finished: career stats and heat kept on the server, and changing a PIN.
-- Run after 0001-0003. Safe to run more than once.
--
-- To reset a golfer's PIN by hand (there is no email recovery), run this with their tag and a new PIN:
--   update public.teejam_players
--   set pin_hash = extensions.crypt('1234', extensions.gen_salt('bf', 8)), failed_pins = 0, locked_until = null
--   where tag = 'TMS';

alter table public.teejam_players add column if not exists career jsonb;
alter table public.teejam_players add column if not exists momentum jsonb;

-- Saves the signed-in golfer's career stats and heat. The game is trusted for them (DECISIONS D-34).
create or replace function public.teejam_save_profile(p_token uuid, p_career jsonb, p_momentum jsonb)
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
  if p_career is null or jsonb_typeof(p_career) <> 'object' or pg_column_size(p_career) > 200000
     or (p_momentum is not null and (jsonb_typeof(p_momentum) <> 'object' or pg_column_size(p_momentum) > 2000)) then
    return jsonb_build_object('ok', false, 'reason', 'bad-save');
  end if;
  update public.teejam_players set career = p_career, momentum = p_momentum, updated_at = now() where id = v_player;
  return jsonb_build_object('ok', true);
end;
$$;

-- The signed-in golfer's career stats and heat as the server has them (null when never saved).
create or replace function public.teejam_profile(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce((select jsonb_build_object('ok', true, 'career', p.career, 'momentum', p.momentum) from public.teejam_players p join public.teejam_sessions s on s.player = p.id where s.token = p_token), jsonb_build_object('ok', false, 'reason', 'session'));
$$;

-- Changes the signed-in golfer's PIN. The old PIN is asked for again; wrong ones count toward the lock.
-- { ok } or { ok: false, reason }: 'session', 'pin' (new one is not four digits), 'wrong-pin', 'locked'.
create or replace function public.teejam_change_pin(p_token uuid, p_old_pin text, p_new_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player public.teejam_players;
begin
  select p.* into v_player from public.teejam_players p join public.teejam_sessions s on s.player = p.id where s.token = p_token for update of p;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  if coalesce(p_new_pin, '') !~ '^[0-9]{4}$' then return jsonb_build_object('ok', false, 'reason', 'pin'); end if;
  if v_player.locked_until is not null and v_player.locked_until > now() then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  if v_player.pin_hash <> crypt(coalesce(p_old_pin, ''), v_player.pin_hash) then
    update public.teejam_players
    set failed_pins = case when failed_pins + 1 >= 5 then 0 else failed_pins + 1 end,
        locked_until = case when failed_pins + 1 >= 5 then now() + interval '5 minutes' else null end
    where id = v_player.id;
    return jsonb_build_object('ok', false, 'reason', 'wrong-pin');
  end if;
  update public.teejam_players set pin_hash = crypt(p_new_pin, gen_salt('bf', 8)), failed_pins = 0, locked_until = null, updated_at = now() where id = v_player.id;
  -- Every other device has to sign in again with the new PIN.
  delete from public.teejam_sessions where player = v_player.id and token <> p_token;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.teejam_save_profile(uuid, jsonb, jsonb), public.teejam_profile(uuid), public.teejam_change_pin(uuid, text, text) from public;
grant execute on function public.teejam_save_profile(uuid, jsonb, jsonb), public.teejam_profile(uuid), public.teejam_change_pin(uuid, text, text) to anon, authenticated;

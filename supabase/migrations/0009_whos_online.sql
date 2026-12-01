-- Tee Jam: who's online. A signed-in game pings every minute or so with what the golfer is up to;
-- anyone signed in can list the golfers seen in the last three minutes, to dare them.
-- Run after 0001-0008. Safe to run more than once.

alter table public.teejam_players add column if not exists seen_at timestamptz;
alter table public.teejam_players add column if not exists doing text;
create index if not exists teejam_players_seen on public.teejam_players (seen_at desc);

-- I'm here: marks the session's golfer as seen now, doing p_doing (up to 40 characters, e.g.
-- 'IN THE CLUBHOUSE'). Returns { ok } or { ok: false, reason: 'session' }.
create or replace function public.teejam_ping(p_token uuid, p_doing text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
begin
  update public.teejam_sessions set seen_at = now() where token = p_token returning player into v_player;
  if v_player is null then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  update public.teejam_players
     set seen_at = now(),
         doing = nullif(left(upper(regexp_replace(coalesce(p_doing, ''), '[^A-Za-z0-9 ·''&!?-]', '', 'g')), 40), '')
   where id = v_player;
  return jsonb_build_object('ok', true);
end;
$$;

-- Who's online: golfers seen in the last three minutes, most recent first, up to 30, leaving out
-- the one asking. Returns { ok, rows: [{ tag, photo, doing, ago }] } (ago in seconds), or
-- { ok: false, reason: 'session' } when not signed in.
create or replace function public.teejam_online(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_player uuid;
begin
  select player into v_player from public.teejam_sessions where token = p_token;
  if v_player is null then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  return jsonb_build_object(
    'ok', true,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('tag', tag, 'photo', photo, 'doing', doing, 'ago', ago) order by ago)
      from (
        select p.tag, p.photo, p.doing, extract(epoch from now() - p.seen_at)::integer as ago
        from public.teejam_players p
        where p.seen_at > now() - interval '3 minutes' and p.id <> v_player
        order by p.seen_at desc
        limit 30
      ) recent), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.teejam_ping(uuid, text), public.teejam_online(uuid) from public;
grant execute on function public.teejam_ping(uuid, text), public.teejam_online(uuid) to anon, authenticated;

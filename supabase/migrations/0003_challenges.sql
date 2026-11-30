-- Tee Jam challenges: one golfer dares another to beat their round on the same course and holes.
-- Each plays in their own time. Run after 0001 and 0002. Safe to run more than once.

create table if not exists public.teejam_challenges (
  id bigint generated always as identity primary key,
  from_player uuid not null references public.teejam_players (id) on delete cascade,
  to_player uuid not null references public.teejam_players (id) on delete cascade,
  course text not null check (char_length(course) between 1 and 80),
  name text not null check (char_length(name) between 1 and 60),
  -- How to build the course again: {"kind":"demo"} or {"kind":"gen","seed":..,"biome":..,"loops":[..],"version":..}.
  spec jsonb not null,
  holes integer not null check (holes between 1 and 18),
  from_strokes integer not null,
  from_to_par integer not null,
  to_strokes integer,
  to_to_par integer,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists teejam_challenges_to on public.teejam_challenges (to_player, created_at desc);
create index if not exists teejam_challenges_from on public.teejam_challenges (from_player, created_at desc);

alter table public.teejam_challenges enable row level security;
revoke all on public.teejam_challenges from anon, authenticated;

-- Sends a challenge. { ok, id } or { ok: false, reason }: 'session', 'no-such-tag', 'yourself',
-- 'bad-score', or 'too-many' (five unanswered to the same golfer, or thirty sent in an hour).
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
     or p_to_par is null or p_to_par not between -3 * p_holes and 12 * p_holes then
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

-- The signed-in golfer's challenges, sent and received, newest first (thirty at most).
-- { ok, rows: [{ id, from, to, sent, open, course, name, spec, holes, from_strokes, from_to_par, to_strokes, to_to_par }] }
create or replace function public.teejam_challenges(p_token uuid)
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
      select coalesce(c.answered_at, c.created_at) as at, jsonb_build_object(
        'id', c.id, 'from', f.tag, 'to', t.tag, 'sent', c.from_player = v_me, 'open', c.answered_at is null,
        'course', c.course, 'name', c.name, 'spec', c.spec, 'holes', c.holes,
        'from_strokes', c.from_strokes, 'from_to_par', c.from_to_par, 'to_strokes', c.to_strokes, 'to_to_par', c.to_to_par) as row
      from public.teejam_challenges c
      join public.teejam_players f on f.id = c.from_player
      join public.teejam_players t on t.id = c.to_player
      where c.from_player = v_me or c.to_player = v_me
      order by coalesce(c.answered_at, c.created_at) desc
      limit 30
    ) recent), '[]'::jsonb));
end;
$$;

-- Answers a challenge with the round just played. Only the golfer it was sent to, and only once.
create or replace function public.teejam_answer(p_token uuid, p_id bigint, p_strokes integer, p_to_par integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid;
  v_challenge public.teejam_challenges;
begin
  select player into v_me from public.teejam_sessions where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'session'); end if;
  select * into v_challenge from public.teejam_challenges where id = p_id and to_player = v_me for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not-yours'); end if;
  if v_challenge.answered_at is not null then return jsonb_build_object('ok', false, 'reason', 'answered'); end if;
  if p_strokes is null or p_strokes not between v_challenge.holes and v_challenge.holes * 15
     or p_to_par is null or p_to_par not between -3 * v_challenge.holes and 12 * v_challenge.holes then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  update public.teejam_challenges set to_strokes = p_strokes, to_to_par = p_to_par, answered_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.teejam_challenge(uuid, text, text, text, jsonb, integer, integer, integer), public.teejam_challenges(uuid), public.teejam_answer(uuid, bigint, integer, integer) from public;
grant execute on function public.teejam_challenge(uuid, text, text, text, jsonb, integer, integer, integer), public.teejam_challenges(uuid), public.teejam_answer(uuid, bigint, integer, integer) to anon, authenticated;

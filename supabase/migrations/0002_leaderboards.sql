-- Tee Jam leaderboards: every finished round by a signed-in golfer, and the best per golfer on a course,
-- with each golfer's profile picture.
-- Run after 0001_accounts.sql. Safe to run more than once (also over an earlier version of this file).

-- A golfer's profile picture: a small JPEG as a data URL, shown beside their name on the boards.
alter table public.teejam_players add column if not exists photo text;

create table if not exists public.teejam_scores (
  id bigint generated always as identity primary key,
  player uuid not null references public.teejam_players (id) on delete cascade,
  course text not null check (char_length(course) between 1 and 80),
  holes integer not null check (holes between 1 and 18),
  strokes integer not null,
  to_par integer not null,
  created_at timestamptz not null default now()
);
create index if not exists teejam_scores_course on public.teejam_scores (course, to_par, strokes, created_at);
create index if not exists teejam_scores_player on public.teejam_scores (player, created_at desc);

alter table public.teejam_scores enable row level security;
revoke all on public.teejam_scores from anon, authenticated;

-- Records a finished round. { ok } or { ok: false, reason }: 'session', 'bad-score', or 'too-soon'
-- (a golfer can post one round every twenty seconds; real rounds take minutes).
create or replace function public.teejam_post_score(p_token uuid, p_course text, p_holes integer, p_strokes integer, p_to_par integer)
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
  if p_course is null or char_length(p_course) not between 1 and 80
     or p_holes is null or p_holes not between 1 and 18
     or p_strokes is null or p_strokes not between p_holes and p_holes * 15
     or p_to_par is null or p_to_par not between -3 * p_holes and 12 * p_holes then
    return jsonb_build_object('ok', false, 'reason', 'bad-score');
  end if;
  if exists (select 1 from public.teejam_scores where player = v_player and created_at > now() - interval '20 seconds') then
    return jsonb_build_object('ok', false, 'reason', 'too-soon');
  end if;
  insert into public.teejam_scores (player, course, holes, strokes, to_par) values (v_player, p_course, p_holes, p_strokes, p_to_par);
  return jsonb_build_object('ok', true);
end;
$$;

-- A course's board: each golfer's best round (lowest to par, then fewest strokes, then earliest),
-- best first. p_week: only rounds since Monday. Returns { ok, rows: [{ tag, to_par, strokes, at, photo }] }.
create or replace function public.teejam_board(p_course text, p_week boolean default false, p_limit integer default 10)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object('ok', true, 'rows', coalesce(jsonb_agg(jsonb_build_object('tag', tag, 'to_par', to_par, 'strokes', strokes, 'at', created_at, 'photo', photo) order by to_par, strokes, created_at), '[]'::jsonb))
  from (
    select * from (
      select distinct on (s.player) p.tag, p.photo, s.to_par, s.strokes, s.created_at
      from public.teejam_scores s join public.teejam_players p on p.id = s.player
      where s.course = p_course and (not coalesce(p_week, false) or s.created_at >= date_trunc('week', now()))
      order by s.player, s.to_par, s.strokes, s.created_at
    ) best
    order by to_par, strokes, created_at
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
  ) top;
$$;

-- Sets (or, with null, clears) the signed-in golfer's profile picture. Only a small JPEG data URL is taken.
create or replace function public.teejam_set_photo(p_token uuid, p_photo text)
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
  if p_photo is not null and (p_photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' or char_length(p_photo) > 60000) then
    return jsonb_build_object('ok', false, 'reason', 'bad-photo');
  end if;
  update public.teejam_players set photo = p_photo, updated_at = now() where id = v_player;
  return jsonb_build_object('ok', true);
end;
$$;

-- The signed-in golfer's own profile picture, for a device that does not have it yet.
create or replace function public.teejam_my_photo(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce((select jsonb_build_object('ok', true, 'photo', p.photo) from public.teejam_players p join public.teejam_sessions s on s.player = p.id where s.token = p_token), jsonb_build_object('ok', false, 'reason', 'session'));
$$;

revoke all on function public.teejam_post_score(uuid, text, integer, integer, integer), public.teejam_board(text, boolean, integer), public.teejam_set_photo(uuid, text), public.teejam_my_photo(uuid) from public;
grant execute on function public.teejam_post_score(uuid, text, integer, integer, integer), public.teejam_board(text, boolean, integer), public.teejam_set_photo(uuid, text), public.teejam_my_photo(uuid) to anon, authenticated;

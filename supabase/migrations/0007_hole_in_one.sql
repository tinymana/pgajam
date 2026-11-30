-- A hole in one now pays 5,000 rep, so the rep check from 0006 allows 7,000 at once (plus 300 a
-- minute) instead of 2,000. Run after 0006. Safe to run more than once.

-- Replaces 0006's version: the same, with room for a hole in one (5,000 rep) on top of a round's rep.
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
    v_cap := v_row.rep_earned + 7000 + (300 * extract(epoch from (now() - v_row.rep_saved_at)) / 60)::integer;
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

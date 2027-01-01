-- Parties in the shared world: a land of their own for friends with an invitation. Safe to run twice. It touches only the game's own tables.
-- Lands 1 to 50 are open to everybody. From 1000 up a land belongs to a party, and its number comes from the party's code.
alter table public.expanse_foes alter column room type integer;
alter table public.expanse_foes drop constraint if exists expanse_foes_room_check;
alter table public.expanse_foes add constraint expanse_foes_room_check check (room between 1 and 50 or room between 1000 and 64000999);
create index if not exists expanse_foes_hit_at_idx on public.expanse_foes (hit_at);

-- One swing. It can touch a few foes at once. The answer says what life each has left, and how the hero stands.
create or replace function public.expanse_hit(p_room integer, p_foes integer[]) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare me uuid := (select auth.uid()); h public.expanse_heroes; w public.expanse_heroes; f public.expanse_foes; k record; j record; x integer; dmg numeric; out jsonb := '[]'; top integer; near integer; pals boolean;
begin
  if me is null then raise exception 'Log in first.' using errcode = '42501'; end if;
  if p_room is null or not (p_room between 1 and 50 or p_room between 1000 and 64000999) or p_foes is null or cardinality(p_foes) not between 1 and 6 then raise exception 'Not a swing.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(7199, p_room); -- One swing at a time in a land, so two players never wait on each other's heroes.
  select * into h from public.expanse_heroes where user_id = me for update;
  if not found then return null; end if;
  if clock_timestamp() < h.swung_at + make_interval(secs => 0.40 - h.stats[2] * 0.05) then return jsonb_build_object('hero', public.expanse_say(h), 'foes', out); end if;
  update public.expanse_heroes set swung_at = clock_timestamp() where user_id = me;
  for x in select distinct u from unnest(p_foes) u where u between 0 and 23 loop
    select * into k from public.expanse_kind(x);
    insert into public.expanse_foes (room, foe, life) values (p_room, x, k.life) on conflict do nothing;
    select * into f from public.expanse_foes where room = p_room and foe = x for update;
    if f.down_until > now() then out := out || jsonb_build_array(jsonb_build_array(x, 0, round(extract(epoch from f.down_until - now()) * 1000))); continue; end if;
    if f.down_until is not null or f.hit_at < now() - interval '40 seconds' then f.life := k.life; f.hitters := '{}'; f.down_until := null; end if;
    near := cardinality(array_remove(f.hitters, me));
    pals := h.hero < 2 and exists (select 1 from public.expanse_heroes o where o.user_id = any (f.hitters) and o.hero < 2 and o.hero <> h.hero);
    dmg := (1.6 + h.stats[1] * 0.8 + h.stats[9] * 0.25 + h.wep * 0.95 + h.level * 0.25) * (1 + case when near > 0 then 0.08 + h.stats[9] * 0.05 else 0 end + case when pals then 0.35 else 0 end);
    f.life := f.life - dmg; if not (me = any (f.hitters)) then f.hitters := f.hitters || me; end if;
    if f.life <= 0 then
      f.down_until := now() + case when k.kind = 'wyrm' then interval '180 seconds' else interval '22 seconds' end;
      for w in select * from public.expanse_heroes where user_id = any (f.hitters) order by user_id for update loop
        if w.level < 9 then w.learn := w.learn + k.worth; end if;
        select * into j from public.expanse_job(w.job);
        if j.what = 'fell' and j.kind = k.kind then w := public.expanse_step(w); end if;
        if k.kind = 'wyrm' or random() < 0.34 + w.stats[3] * 0.08 then
          top := least(8, k.gear - 1 + case when k.kind = 'wyrm' then 1 else 0 end);
          if random() < 0.5 then if w.wep < top then w.wep := w.wep + 1; else w.rock := w.rock + 1; end if;
          else if w.coat < top then w.coat := w.coat + 1; else w.rock := w.rock + 1; end if; end if;
        end if;
        perform public.expanse_keep(w);
      end loop;
    end if;
    update public.expanse_foes set life = f.life, down_until = f.down_until, hitters = case when f.life <= 0 then '{}' else f.hitters end, hit_at = now() where room = p_room and foe = x;
    out := out || jsonb_build_array(jsonb_build_array(x, greatest(0, round(f.life, 1)), case when f.life <= 0 then round(extract(epoch from f.down_until - now()) * 1000) else 0 end));
  end loop;
  select * into h from public.expanse_heroes where user_id = me;
  -- Lands nobody has fought in for a day are forgotten, a few at a time.
  if random() < 0.01 then delete from public.expanse_foes where ctid in (select ctid from public.expanse_foes where hit_at < now() - interval '1 day' limit 200 for update skip locked); end if;
  return jsonb_build_object('hero', public.expanse_say(h), 'foes', out);
end $f$;
revoke all on function public.expanse_hit(integer, integer[]) from public, anon;
grant execute on function public.expanse_hit(integer, integer[]) to authenticated;

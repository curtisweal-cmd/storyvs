-- The foes and the jobs of the shared world's 9 lands. Written by scripts/expanse-sql.mjs from the app's own numbers. Safe to run twice; it changes no table.
create or replace function public.expanse_kind(p_foe integer, out kind text, out life numeric, out worth integer, out gear integer)
language sql immutable set search_path to '' as $f$
  select k.* from (values ('rat', 7, 1, 2, 0, 6),
      ('hound', 20, 2, 4, 7, 12),
      ('red', 34, 3, 6, 13, 17),
      ('clinker', 66, 5, 8, 18, 22),
      ('wyrm', 480, 20, 9, 23, 23),
      ('crab', 40, 4, 8, 24, 31),
      ('eel', 55, 5, 9, 32, 38),
      ('ringer', 80, 6, 9, 39, 44),
      ('claim', 100, 7, 9, 45, 50),
      ('bellwright', 900, 40, 9, 51, 51),
      ('beetle', 95, 7, 9, 52, 58),
      ('kiln', 115, 8, 9, 59, 65),
      ('bat', 90, 8, 9, 66, 71),
      ('sleeper', 170, 9, 9, 72, 77),
      ('mountain', 1400, 50, 9, 78, 78),
      ('gull', 100, 8, 9, 79, 85),
      ('wing', 125, 8, 9, 86, 92),
      ('guild', 140, 9, 9, 93, 98),
      ('ram', 135, 9, 9, 99, 104),
      ('rider', 1550, 50, 9, 105, 105),
      ('shard', 115, 8, 9, 106, 112),
      ('unbound', 130, 8, 9, 113, 119),
      ('census', 145, 9, 9, 120, 125),
      ('glasshound', 130, 9, 9, 126, 131),
      ('herald', 1700, 50, 9, 132, 132),
      ('shade', 125, 8, 9, 133, 139),
      ('stairman', 140, 8, 9, 140, 146),
      ('hinge', 200, 9, 9, 147, 152),
      ('moth', 115, 9, 9, 153, 158),
      ('lieutenant', 1900, 50, 9, 159, 159),
      ('clerk', 135, 8, 9, 160, 166),
      ('inkhound', 140, 8, 9, 167, 173),
      ('readerman', 155, 9, 9, 174, 179),
      ('redguard', 185, 9, 9, 180, 185),
      ('marshal', 2050, 50, 9, 186, 186),
      ('terrace', 160, 8, 9, 187, 193),
      ('borer', 165, 8, 9, 194, 200),
      ('quarry', 150, 9, 9, 201, 206),
      ('walker', 230, 9, 9, 207, 212),
      ('listener', 2200, 50, 9, 213, 213),
      ('weevil', 165, 8, 9, 214, 220),
      ('leafman', 180, 8, 9, 221, 227),
      ('hired', 190, 9, 9, 228, 233),
      ('whelp', 170, 9, 9, 234, 239),
      ('render', 2400, 50, 9, 240, 240))
    as v(kind, life, worth, gear, lo, hi), lateral (select v.kind, v.life::numeric, v.worth, v.gear) k where p_foe between v.lo and v.hi $f$;
create or replace function public.expanse_job(p_job integer, out what text, out kind text, out n integer, out learn integer)
language sql immutable set search_path to '' as $f$
  select case when p_job < 81 then (array['talk','fell','pick','forge','fell','go','fell','fell','fell','talk','fell','talk','pick','go','fell','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell','talk','fell','fell','pick','forge','go','fell','fell','fell'])[p_job + 1] else 'fell' end, j.kind,
    case when p_job < 81 then (array[1,5,5,1,6,1,6,5,1,1,6,1,5,1,6,6,6,1,1,6,6,5,1,1,6,6,1,1,6,6,5,1,1,6,6,1,1,6,6,5,1,1,6,6,1,1,6,6,5,1,1,6,6,1,1,6,6,5,1,1,6,6,1,1,6,6,5,1,1,6,6,1,1,6,6,5,1,1,6,6,1])[p_job + 1] when j.kind in ('wyrm', 'bellwright', 'mountain', 'rider', 'herald', 'lieutenant', 'marshal', 'listener', 'render') then 1 when j.kind = 'clinker' then 5 else 7 end,
    case when p_job < 81 then 5 else 4 end
  from (select case when p_job < 81 then (array[null,'rat',null,null,'hound',null,'red','clinker','wyrm',null,'crab',null,null,null,'ringer','eel','claim','bellwright',null,'beetle','kiln',null,null,null,'bat','sleeper','mountain',null,'gull','wing',null,null,null,'guild','ram','rider',null,'shard','unbound',null,null,null,'census','glasshound','herald',null,'shade','stairman',null,null,null,'moth','hinge','lieutenant',null,'clerk','inkhound',null,null,null,'readerman','redguard','marshal',null,'terrace','borer',null,null,null,'quarry','walker','listener',null,'weevil','leafman',null,null,null,'hired','whelp','render'])[p_job + 1]
    else (array['clinker','eel','mountain','gull','glasshound','lieutenant','inkhound','borer','render'])[(p_job - 81) % 9 + 1] end as kind) j $f$;
revoke all on function public.expanse_kind(integer), public.expanse_job(integer) from public, anon, authenticated;

-- Seed the Ninefold Expanse into the world tables.
--
-- RUN THIS ONLY AFTER PR #211 (claude/world-store) HAS CREATED THE TABLES.
-- Until worlds, world_lore and world_names exist, this file will fail.
--
-- Status: PROPOSAL. Not approved canon until Curtis approves it.
-- Source: Ninefold Expanse Master Bible, 30 Dec 2026.
--
-- What it does:
--   1. Creates one world row for the Ninefold Expanse.
--   2. Writes the nine elements into world_lore, one row each.
--   3. Writes the names the bots may use into world_names.
--
-- It does NOT alter stories or novels, and does not touch any bot code.

begin;

-- ----------------------------------------------------------------
-- 1. The world
-- ----------------------------------------------------------------

insert into public.worlds (name, description)
values (
  'The Ninefold Expanse',
  'One being broke itself into nine so the world could be many. Nine elements, nine races, nine classes, nine Ambassadors. Twelve disciples each. Nothing is only one element.'
)
returning id;

-- The statements below refer to the world by name so you do not have to
-- copy an id by hand. If you run this twice you will get a second world
-- row; check the count first with:
--   select id, name from public.worlds where name = 'The Ninefold Expanse';

-- ----------------------------------------------------------------
-- 2. The nine elements, one world_lore row each
-- ----------------------------------------------------------------

insert into public.world_lore (world_id, category, name, body, tags)
select w.id, v.category, v.name, v.body, v.tags
from public.worlds w
cross join (values
  ('magic', 'Fire',
   'Element of the first burning. God name Ignareth. People: the Ashborn. Class: Ash Warden. Land: the Ashline, a ridge of dead volcanoes where the Ashborn live on the cooled side and mine the warm. Ambassador: Vaskarion, the Ember-Marked, named without winning a duel, the first in generations. Rule: what burns ends, and nothing that burned is gone, only changed.',
   array['element','fire']),
  ('magic', 'Water',
   'Element of the deep that pulls. God name Undamara. People: the Deeplurk. Class: Deep Caller. Land: the Deepshelf, a coast that moves twice a day, where the Deeplurk build on tide-time and not on land. Ambassador: Nerissa Vhal, the Tide-Reader, who refuses to set foot on Oldstone land, citing a debt no one remembers. Rule: everything that goes out comes back.',
   array['element','water']),
  ('magic', 'Earth',
   'Element of the weight beneath. God name Terravok. People: the Ironbound. Class: Iron Oath. Land: the Ironholds, forge-cities cut into a mountain root, every door carrying an oath. Ambassador: Borun Kald, the Deep Warden, who speaks only in contracts and calls an unkept promise a form of theft. Rule: what is sworn holds.',
   array['element','earth']),
  ('magic', 'Wind',
   'Element of the arriving breath. God name Zephryon. People: the Stormtouched. Class: Storm Breaker. Land: the Highreach, cliff-top towers with no roads between them, where you arrive by weather or not at all. Ambassador: Oru, the Root-Speaker, who communicates partly through grown sigils rather than speech. Rule: it arrives whether or not you are ready.',
   array['element','wind']),
  ('magic', 'Light',
   'Element of the seeing fire. God name Solvarr. People: the Truesee. Class: True Sight. Land: the Glassfield, a plain of fused sand where nothing can hide and no one lies. Ambassador: Ilthien, the Long Rememberer, who claims to have witnessed a kingdom founding and will not confirm or deny it. Rule: what is seen cannot be unseen, and the truth is always paid for by the one who looks.',
   array['element','light']),
  ('magic', 'Dark',
   'Element of the mercy of not knowing. God name Nocrael. People: the Doorsworn. Class: Door Keeper. Land: the Doorlands, standing gates with nothing behind them, guarded by the Doorsworn. Ambassador: Sylquen, the Unseen Hand, of whom no confirmed portrait exists. Rule: a boundary is a mercy, and some doors stay shut for the sake of what is behind them.',
   array['element','dark']),
  ('magic', 'Blood',
   'Element of the price paid. God name Sangrael. People: the Redsworn. Class: Old Blood. Land: the Redcourt, a terrace of old arenas where every title was won and the losers are buried under the floor. Ambassador: Kael Mortrane, the Red Ledger, who keeps the account of every title and what each cost, the only Ambassador a Demon King has ever negotiated with and the only one to survive it. Rule: everything has a price and the price is always paid.',
   array['element','blood','demon-king']),
  ('magic', 'Bone',
   'Element of the frame that outlives the body. God name Ossuram. People: the Oldstone. Class: Old Blood. Land: the Oldwalk, a road of stacked stone laid before any of the nine could write, built by nobody anyone remembers. Ambassador: Durn Halgar, the Unmoved, who has served longer than any other and remembers the previous eight. Rule: what is built outlasts what built it.',
   array['element','bone']),
  ('magic', 'Spirit',
   'Element of the fire carried forward. God name Animyra. People: the Lowborn. Class: Light Bearer. Land: the Longroad, which is not a place but the route between all the others, walked by the Lowborn carrying fire. Ambassador: Sera Vaelin, the First Voice, chosen for mediating a war between two rival cities rather than for bloodline. Rule: what is carried forward survives. Spirit is the one thing the throne cannot touch, and the only element no Demon King has ever held.',
   array['element','spirit'])
) as v(category, name, body, tags)
where w.name = 'The Ninefold Expanse';

-- ----------------------------------------------------------------
-- 3. The laws, as lore the bots must not contradict
-- ----------------------------------------------------------------

insert into public.world_lore (world_id, category, name, body, tags)
select w.id, v.category, v.name, v.body, v.tags
from public.worlds w
cross join (values
  ('religion', 'The First Making',
   'One being existed, whole, and had no one to be. It broke itself into nine so the world could be many. Each shard is the same thing seen from one angle, which is why the nine are one source and not nine separate magics.',
   array['law','creation']),
  ('religion', 'The Law of Ninefold Balance',
   'Nothing is only one element. A fire with no water anywhere ends. A stone with no wind above it never moves. The nine hold each other up and the world stands because none of them wins.',
   array['law']),
  ('religion', 'The Law of the Climb',
   'Everyone born after the breaking carries one shard and climbs back through its ranks. Not to rejoin the whole, but to become legible to it. The climb is the same climb in every element; only the names differ.',
   array['law']),
  ('religion', 'The Law of Consequence',
   'Magic costs. The price is always paid by the one who asked, never by the world.',
   array['law','magic']),
  ('religion', 'The Law of the Passing',
   'What lives returns to its element. This is not death as punishment; it is the world taking its own back.',
   array['law','death']),
  ('religion', 'The Law of Unmaking',
   'Some things can be broken past returning. This is the forbidden path, and the reason demons exist.',
   array['law','forbidden']),
  ('location', 'The Ninth Seat',
   'At the centre, where the nine lands meet, is an empty seat. It belongs to the being that broke. Every Ambassador is chosen standing beside it. Three Ambassadors have tried to sit in it, and each attempt ended a war. Nobody tries now.',
   array['location','centre'])
) as v(category, name, body, tags)
where w.name = 'The Ninefold Expanse';

-- ----------------------------------------------------------------
-- 4. Names the bots may draw on
-- ----------------------------------------------------------------

insert into public.world_names (world_id, kind, value)
select w.id, v.kind, v.value
from public.worlds w
cross join (values
  ('place', 'The Ashline'),
  ('place', 'The Deepshelf'),
  ('place', 'The Ironholds'),
  ('place', 'The Highreach'),
  ('place', 'The Glassfield'),
  ('place', 'The Doorlands'),
  ('place', 'The Redcourt'),
  ('place', 'The Oldwalk'),
  ('place', 'The Longroad'),
  ('place', 'The Ninth Seat'),
  ('faction', 'Ashborn'),
  ('faction', 'Deeplurk'),
  ('faction', 'Ironbound'),
  ('faction', 'Stormtouched'),
  ('faction', 'Truesee'),
  ('faction', 'Doorsworn'),
  ('faction', 'Redsworn'),
  ('faction', 'Oldstone'),
  ('faction', 'Lowborn'),
  ('person_first', 'Vaskarion'),
  ('person_first', 'Nerissa'),
  ('person_first', 'Borun'),
  ('person_first', 'Oru'),
  ('person_first', 'Ilthien'),
  ('person_first', 'Sylquen'),
  ('person_first', 'Kael'),
  ('person_first', 'Durn'),
  ('person_first', 'Sera'),
  ('person_last', 'Vhal'),
  ('person_last', 'Kald'),
  ('person_last', 'Mortrane'),
  ('person_last', 'Halgar'),
  ('person_last', 'Vaelin')
) as v(kind, value)
where w.name = 'The Ninefold Expanse';

commit;

-- ----------------------------------------------------------------
-- Check it landed
-- ----------------------------------------------------------------
-- select w.id, w.name,
--        (select count(*) from public.world_lore  l where l.world_id = w.id) as lore_rows,
--        (select count(*) from public.world_names n where n.world_id = w.id) as name_rows
-- from public.worlds w where w.name = 'The Ninefold Expanse';
--
-- Expected: 16 lore rows (9 elements + 6 laws + the Ninth Seat) and 32 name rows.
--
-- To attach the world to a story or novel afterwards:
--   update public.stories set world_id = (select id from public.worlds where name = 'The Ninefold Expanse')
--   where story_id = <the story>;

-- ----------------------------------------------------------------
-- WHAT THE BOTS MUST NOT DO
-- ----------------------------------------------------------------
-- Nine elements, nine races, nine classes, nine Ambassadors. Do not add,
-- rename or merge any of the nine. Do not invent a fact that is not in
-- this file and present it as established. The guild names in the Master
-- Bible are built from Northern Tutchone sounds, carry no translation,
-- and need a speaker check before publication.

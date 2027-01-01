// Writes the two database functions that hold the shared world's foes and jobs, from the app's own numbers. Use it when a land is added:
// node scripts/expanse-sql.mjs > supabase/migrations/<version>_expanse_<land>.sql
import {readFileSync} from 'node:fs';import vm from 'node:vm';
for(const f of ['nine','world'])vm.runInThisContext(readFileSync(new URL('../assets/expanse-'+f+'.js',import.meta.url),'utf8'));
const L=globalThis.ExpanseLands,lands=Object.entries(L).filter(([k])=>k!=='all').map(x=>x[1]),K=lands[0].KINDS,J=L.all,n=J.length,q=v=>v==null?'null':typeof v==='number'?v:"'"+v+"'",arr=a=>'array['+a.map(q).join(',')+']',ids={};
for(const W of lands)for(const f of W.spawn())(ids[f.kind]??=[]).push(f.id+W.foe0);
const rows=Object.entries(ids).map(([k,i])=>`('${k}', ${K[k].life}, ${K[k].worth}, ${K[k].gear}, ${Math.min(...i)}, ${Math.max(...i)})`),board=Array.from({length:9},(_,i)=>lands[0].jobAt(n+i).kind);
console.log(`-- The foes and the jobs of the shared world's ${lands.length} lands. Written by scripts/expanse-sql.mjs from the app's own numbers. Safe to run twice; it changes no table.
create or replace function public.expanse_kind(p_foe integer, out kind text, out life numeric, out worth integer, out gear integer)
language sql immutable set search_path to '' as $f$
  select k.* from (values ${rows.join(',\n      ')})
    as v(kind, life, worth, gear, lo, hi), lateral (select v.kind, v.life::numeric, v.worth, v.gear) k where p_foe between v.lo and v.hi $f$;
create or replace function public.expanse_job(p_job integer, out what text, out kind text, out n integer, out learn integer)
language sql immutable set search_path to '' as $f$
  select case when p_job < ${n} then (${arr(J.map(j=>j.do))})[p_job + 1] else 'fell' end, j.kind,
    case when p_job < ${n} then (${arr(J.map(j=>j.n))})[p_job + 1] when j.kind in (${Object.keys(ids).filter(k=>K[k].boss).map(q).join(', ')}) then 1 when j.kind = 'clinker' then 5 else 7 end,
    case when p_job < ${n} then 5 else 4 end
  from (select case when p_job < ${n} then (${arr(J.map(j=>j.kind))})[p_job + 1]
    else (${arr(board)})[(p_job - ${n}) % 9 + 1] end as kind) j $f$;
revoke all on function public.expanse_kind(integer), public.expanse_job(integer) from public, anon, authenticated;`)

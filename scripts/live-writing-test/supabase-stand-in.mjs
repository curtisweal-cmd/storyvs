// The few supabase-js calls the live-writing functions make, answered by a real local PostgreSQL.
import pg from "pg";
pg.types.setTypeParser(20, Number); pg.types.setTypeParser(1700, Number);
for (const t of [1184, 1114, 1082]) pg.types.setTypeParser(t, (v) => new Date(v).toISOString());
export const pool = new pg.Pool({ database: "storyvs_test", max: 12 });
export const sql = async (text, args = []) => (await pool.query(text, args)).rows;
const fail = (e) => ({ data: null, count: null, error: { message: e.message, code: e.code === "42883" ? "PGRST202" : e.code } });
const fnTypes = {};
async function rpc(name, args = {}) {
  try {
    const f = fnTypes[name] ??= (await sql(`select p.proretset as many, t.typtype, coalesce(p.proargmodes::text,'') as modes, p.proargnames as names,
      array(select format_type(x, null) from unnest(p.proargtypes) x) as types from pg_proc p join pg_type t on t.oid=p.prorettype where p.proname=$1 and p.pronamespace='public'::regnamespace`, [name]))[0];
    if (!f) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
    const keys = Object.keys(args), type = (k) => f.types[f.names.indexOf(k)];
    if (keys.some((k) => !type(k))) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}(${keys})` } };
    const values = keys.map((k) => args[k] === null || args[k] === undefined ? null : /^json/.test(type(k)) ? JSON.stringify(args[k]) : args[k]);
    const rows = await sql(`select * from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}::${type(k)}`).join(",")})`, values);
    if (f.many) return { data: rows, error: null };
    return { data: f.typtype === "c" ? rows[0] : Object.values(rows[0])[0], error: null };
  } catch (e) { return fail(e); }
}
function from(table) {
  let op = "select", cols = "*", row, order = "", limit = "", count = false, head = false, one = false; const where = [], args = [];
  const add = (c, o, v) => { args.push(v); where.push(`${c} ${o} ${o === "= any" ? `($${args.length})` : `$${args.length}`}`); return q; };
  const run = async () => {
    try {
      if (op === "insert") {
        const keys = Object.keys(row); await sql(`insert into public.${table}(${keys}) values (${keys.map((_, i) => "$" + (i + 1))})`, keys.map((k) => row[k]));
        return { data: null, error: null };
      }
      const w = where.length ? " where " + where.join(" and ") : "";
      const total = count ? (await sql(`select count(*)::int n from public.${table}${w}`, args))[0].n : null;
      const rows = head ? null : await sql(`select ${cols} from public.${table}${w}${order}${limit}`, args);
      return { data: one ? rows[0] ?? null : rows, count: total, error: null };
    } catch (e) { return fail(e); }
  };
  const q = {
    select: (c = "*", o = {}) => { cols = c; count = o.count === "exact"; head = !!o.head; return q; }, insert: (r) => { op = "insert"; row = r; return q; },
    eq: (c, v) => add(c, "=", v), gte: (c, v) => add(c, ">=", v), gt: (c, v) => add(c, ">", v), in: (c, v) => add(c, "= any", v),
    order: (c, o = {}) => { order = ` order by ${c} ${o.ascending === false ? "desc" : "asc"}`; return q; }, limit: (n) => { limit = ` limit ${n}`; return q; },
    maybeSingle: () => { one = true; return run(); }, then: (a, b) => run().then(a, b),
  };
  return q;
}
export const DB = { from, rpc, auth: { getUser: async (t) => ({ data: { user: /^user:/.test(t) ? { id: t.slice(5) } : null } }) } };

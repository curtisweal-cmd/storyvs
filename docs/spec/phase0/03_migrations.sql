-- Phase 0 · migration reconciliation · READ-ONLY. Changes nothing.
-- Save the result as JSON and pass it to reconcile_migrations.py.
select version, name from supabase_migrations.schema_migrations order by version;

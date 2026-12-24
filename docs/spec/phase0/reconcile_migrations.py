#!/usr/bin/env python3
"""Phase 0 migration reconciliation: compares live applied migrations with the repo's files.

Usage:
  python3 -I reconcile_migrations.py --live live_migrations.json --repo-dir supabase/migrations

--live is the saved result of 03_migrations.sql (a JSON array of {version, name}).
Prints a Markdown report: in both, live only, repo only, and repo version numbers used twice.
Read-only. It never touches the database.
"""
import argparse, collections, json, os, re


def load_live(path):
    text = open(path, encoding="utf-8").read()
    start, end = text.find("["), text.rfind("]")
    return json.loads(text[start:end + 1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--live", required=True)
    ap.add_argument("--repo-dir", required=True)
    a = ap.parse_args()

    live = {str(r["version"]): str(r.get("name") or "") for r in load_live(a.live)}
    repo = collections.defaultdict(list)
    for f in sorted(os.listdir(a.repo_dir)):
        m = re.match(r"^(\d+)_(.+)\.sql$", f)
        if m:
            repo[m.group(1)].append(m.group(2))

    both = sorted(set(live) & set(repo))
    live_only = sorted(set(live) - set(repo))
    repo_only = sorted(set(repo) - set(live))
    dupes = {v: n for v, n in repo.items() if len(n) > 1}

    print(f"# Migration reconciliation\n\nLive applied: {len(live)} · Repo files: {sum(map(len, repo.values()))} "
          f"({len(repo)} distinct versions)\n")
    print("## Repo version numbers used by more than one file\n")
    print("\n".join(f"- `{v}`: " + ", ".join(n) for v, n in sorted(dupes.items())) or "- none")
    print("\n## In both (version match; check the name too)\n")
    for v in both:
        names = repo[v]
        flag = "" if live[v] in names else f"  ⚠ live name `{live[v]}` not among repo names"
        print(f"- `{v}` {', '.join(names)}{flag}")
    print("\n## Live only (applied in production, no file in the repo)\n")
    print("\n".join(f"- `{v}` {live[v]}" for v in live_only) or "- none")
    print("\n## Repo only (file in the repo, never applied live)\n")
    print("\n".join(f"- `{v}` {', '.join(repo[v])}" for v in repo_only) or "- none")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Phase 0 backup check: proves an export of StoryVerse manuscripts is complete and restorable.

Usage:
  python3 -I verify_backup.py --inventory-stories inv_stories.json --export-stories stories.json \
      --inventory-versions inv_versions.json --export-versions versions.json --out BACKUP_DIR

Inputs are the saved results of 01_inventory.sql (1b, 1c) and 02_export.sql (stories, versions).
The script tolerates the connector's wrapping text: it reads the first JSON array in each file.

What it checks, per table:
  1. the export has the same number of rows and the same ids as the live inventory;
  2. every body's md5 (UTF-8, the same as Postgres md5(text)) and length match the inventory;
  3. RESTORE TEST: every row is written into a fresh SQLite database, read back, and re-checked.
It writes BACKUP_DIR/restore-test.sqlite and BACKUP_DIR/MANIFEST.json (sha256 of every file).
Exit code 0 only if every check passes. It never connects to the live database.
"""
import argparse, hashlib, json, os, sqlite3, sys


def load_rows(path):
    text = open(path, encoding="utf-8").read()
    start, end = text.find("["), text.rfind("]")
    if start < 0 or end <= start:
        raise SystemExit(f"{path}: no JSON array found")
    data = json.loads(text[start:end + 1])
    # 02_export.sql returns one row: [{"rows": [...]}]
    if len(data) == 1 and isinstance(data[0], dict) and set(data[0]) == {"rows"}:
        data = data[0]["rows"] or []
    if not isinstance(data, list):
        raise SystemExit(f"{path}: expected a JSON array")
    return data


def md5(text):
    return hashlib.md5((text or "").encode("utf-8")).hexdigest()


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check_table(name, inventory, export, db, problems):
    inv = {int(r["id"]): r for r in inventory}
    exp = {int(r["id"]): r for r in export}
    if len(inv) != len(inventory) or len(exp) != len(export):
        problems.append(f"{name}: duplicate ids in inventory or export")
    missing, extra = sorted(set(inv) - set(exp)), sorted(set(exp) - set(inv))
    if missing:
        problems.append(f"{name}: ids missing from export: {missing}")
    if extra:
        problems.append(f"{name}: ids in export but not in inventory: {extra}")
    for i in sorted(set(inv) & set(exp)):
        body = exp[i].get("body") or ""
        if md5(body) != inv[i]["body_md5"]:
            problems.append(f"{name} id {i}: body md5 differs from live inventory")
        if len(body) != int(inv[i]["body_chars"]):
            problems.append(f"{name} id {i}: body length {len(body)} != {inv[i]['body_chars']}")

    # Restore test: write every exported row, read it back, compare.
    db.execute(f'create table "{name}" (id integer primary key, row_json text not null, body text)')
    db.executemany(f'insert into "{name}" values (?, ?, ?)',
                   [(int(r["id"]), json.dumps(r, ensure_ascii=False, sort_keys=True), r.get("body") or "")
                    for r in export])
    db.commit()
    restored = {rid: (row, body) for rid, row, body in db.execute(f'select id, row_json, body from "{name}"')}
    if len(restored) != len(export):
        problems.append(f"{name}: restore test read back {len(restored)} of {len(export)} rows")
    for r in export:
        rid = int(r["id"])
        got = restored.get(rid)
        if not got or json.loads(got[0]) != r or md5(got[1]) != md5(r.get("body") or ""):
            problems.append(f"{name} id {rid}: restored row does not match the export")
    return {"table": name, "live_rows": len(inv), "exported_rows": len(exp), "restored_rows": len(restored),
            "ids": sorted(exp)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--inventory-stories", required=True)
    ap.add_argument("--export-stories", required=True)
    ap.add_argument("--inventory-versions", required=True)
    ap.add_argument("--export-versions", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--expect-stories", type=int, help="expected live story count, e.g. 10")
    ap.add_argument("--expect-versions", type=int, help="expected live saved-version count, e.g. 15")
    a = ap.parse_args()

    os.makedirs(a.out, exist_ok=True)
    db_path = os.path.join(a.out, "restore-test.sqlite")
    if os.path.exists(db_path):
        os.remove(db_path)
    db = sqlite3.connect(db_path)
    problems, results = [], []
    results.append(check_table("stories", load_rows(a.inventory_stories), load_rows(a.export_stories), db, problems))
    results.append(check_table("story_versions", load_rows(a.inventory_versions), load_rows(a.export_versions), db, problems))
    db.close()

    if a.expect_stories is not None and results[0]["live_rows"] != a.expect_stories:
        problems.append(f"stories: live count {results[0]['live_rows']} != expected {a.expect_stories}")
    if a.expect_versions is not None and results[1]["live_rows"] != a.expect_versions:
        problems.append(f"story_versions: live count {results[1]['live_rows']} != expected {a.expect_versions}")

    files = [a.inventory_stories, a.export_stories, a.inventory_versions, a.export_versions, db_path]
    manifest = {
        "result": "PASS" if not problems else "FAIL",
        "problems": problems,
        "tables": results,
        "files": {os.path.basename(p): sha256_file(p) for p in files},
    }
    with open(os.path.join(a.out, "MANIFEST.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(json.dumps({k: manifest[k] for k in ("result", "problems")}, indent=2))
    for t in results:
        print(f"{t['table']}: live {t['live_rows']}, exported {t['exported_rows']}, restored {t['restored_rows']}")
    sys.exit(0 if not problems else 1)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Safe online SQLite backup for MindAtlas using Python sqlite3.Connection.backup().
Keeps the most recent 30 daily snapshots in <project>/backups/.
"""

import glob
import os
import sqlite3
import sys
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.environ.get("MINDATLAS_DB", os.path.join(ROOT, "data", "mindatlas.sqlite"))
BACKUP_DIR = os.environ.get("MINDATLAS_BACKUP_DIR", os.path.join(ROOT, "backups"))
KEEP_DAYS = int(os.environ.get("MINDATLAS_BACKUP_KEEP", "30"))


def main():
    if not os.path.exists(DB_PATH):
        print(f"DB not found: {DB_PATH}", file=sys.stderr)
        sys.exit(1)

    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    dest = os.path.join(BACKUP_DIR, f"mindatlas-{stamp}.sqlite")
    tmp = dest + ".tmp"

    src_conn = sqlite3.connect(DB_PATH)
    dst_conn = sqlite3.connect(tmp)
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    os.replace(tmp, dest)
    size_kb = os.path.getsize(dest) / 1024
    print(f"Backed up {DB_PATH} -> {dest} ({size_kb:.1f} KB)")

    # Prune backups older than KEEP_DAYS
    files = sorted(glob.glob(os.path.join(BACKUP_DIR, "mindatlas-*.sqlite")))
    if len(files) > KEEP_DAYS:
        for old in files[: len(files) - KEEP_DAYS]:
            os.remove(old)
            print(f"Pruned old backup: {old}")


if __name__ == "__main__":
    main()

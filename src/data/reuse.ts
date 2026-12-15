// On-phone storage for the Reuse Index: what you reused, and the prices you set for each item.
import * as SQLite from 'expo-sqlite';
import type { ReuseEntry, ReuseItem } from '@/domain/reuse';
import { newId } from '@/lib/ids';

let db: SQLite.SQLiteDatabase | null = null;
function open(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('packless-move.db');
    db.execSync('CREATE TABLE IF NOT EXISTS reuse_log (id TEXT PRIMARY KEY NOT NULL, at TEXT NOT NULL, item TEXT NOT NULL, pence INTEGER);');
    db.execSync('CREATE TABLE IF NOT EXISTS reuse_price (item TEXT PRIMARY KEY NOT NULL, pence INTEGER NOT NULL);');
  }
  return db;
}

export async function listReuse(): Promise<ReuseEntry[]> {
  return open().getAllSync<ReuseEntry>('SELECT id, at, item, pence FROM reuse_log ORDER BY at ASC');
}

export async function prices(): Promise<Partial<Record<ReuseItem, number>>> {
  const out: Partial<Record<ReuseItem, number>> = {};
  for (const r of open().getAllSync<{ item: ReuseItem; pence: number }>('SELECT item, pence FROM reuse_price')) out[r.item] = r.pence;
  return out;
}

export async function setPrice(item: ReuseItem, pence: number | null): Promise<void> {
  if (pence === null) open().runSync('DELETE FROM reuse_price WHERE item = ?', item);
  else open().runSync('INSERT OR REPLACE INTO reuse_price (item, pence) VALUES (?, ?)', item, pence);
}

/** Logs one reuse, with the item's price if you've set one. */
export async function logReuse(item: ReuseItem): Promise<ReuseEntry> {
  const pence = (await prices())[item] ?? null;
  const e: ReuseEntry = { id: newId(), item, at: new Date().toISOString(), pence };
  open().runSync('INSERT INTO reuse_log (id, at, item, pence) VALUES (?, ?, ?, ?)', e.id, e.at, e.item, e.pence);
  return e;
}

export async function deleteReuse(id: string): Promise<void> {
  open().runSync('DELETE FROM reuse_log WHERE id = ?', id);
}

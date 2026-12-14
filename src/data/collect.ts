// On-phone storage for the Reuse Crew Collect log.
import * as SQLite from 'expo-sqlite';
import { nextNoteNumber, type CollectEntry } from '@/domain/collect';
import { newId } from '@/lib/ids';

let db: SQLite.SQLiteDatabase | null = null;
function open(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('packless-move.db');
    db.execSync('CREATE TABLE IF NOT EXISTS collect_log (id TEXT PRIMARY KEY NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL);');
  }
  return db;
}

export async function listCollections(): Promise<CollectEntry[]> {
  return open().getAllSync<{ data: string }>('SELECT data FROM collect_log ORDER BY at DESC').map(r => JSON.parse(r.data) as CollectEntry);
}

export async function logCollection(e: Omit<CollectEntry, 'id' | 'at' | 'note'>): Promise<CollectEntry> {
  const all = await listCollections();
  const now = new Date();
  const entry: CollectEntry = { ...e, id: newId(), at: now.toISOString(), note: nextNoteNumber(all.map(x => x.note), now) };
  open().runSync('INSERT INTO collect_log (id, at, data) VALUES (?, ?, ?)', entry.id, entry.at, JSON.stringify(entry));
  return entry;
}

export async function deleteCollection(id: string): Promise<void> {
  open().runSync('DELETE FROM collect_log WHERE id = ?', id);
}

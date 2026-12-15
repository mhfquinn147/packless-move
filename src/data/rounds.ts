// Saved rounds: a run you do often, kept on the phone to load again ("Tuesday Runcorn").
import * as SQLite from 'expo-sqlite';
import type { NewStop } from './run';
import { newId } from '@/lib/ids';

export interface Round { id: string; name: string; stops: NewStop[]; savedAt: string }

let db: SQLite.SQLiteDatabase | null = null;
function open(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('packless-move.db');
    db.execSync('CREATE TABLE IF NOT EXISTS rounds (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, saved_at TEXT NOT NULL);');
  }
  return db;
}

export async function listRounds(): Promise<Round[]> {
  return open().getAllSync<{ id: string; name: string; data: string; saved_at: string }>('SELECT id, name, data, saved_at FROM rounds ORDER BY saved_at DESC')
    .map(r => ({ id: r.id, name: r.name, stops: JSON.parse(r.data) as NewStop[], savedAt: r.saved_at }));
}

export async function saveRound(name: string, stops: NewStop[]): Promise<void> {
  open().runSync('INSERT INTO rounds (id, name, data, saved_at) VALUES (?, ?, ?, ?)', newId(), name, JSON.stringify(stops), new Date().toISOString());
}

export async function deleteRound(id: string): Promise<void> {
  open().runSync('DELETE FROM rounds WHERE id = ?', id);
}

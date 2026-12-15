// On-phone storage with SQLite. Works with no signal and no backend.
import * as SQLite from 'expo-sqlite';
import type { EvidenceEdit, Journey, JourneyEvidence, SavedRoute, Stop, Vehicle } from '@/domain/types';
import { newId } from '@/lib/ids';
import type { Repository } from './repository';

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS vehicles (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journeys (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evidence (journey_id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evidence_edits (
  id TEXT PRIMARY KEY NOT NULL, journey_id TEXT NOT NULL, field TEXT NOT NULL,
  old_value TEXT NOT NULL, new_value TEXT NOT NULL, reason TEXT NOT NULL, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS routes (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stops (id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS stops_day ON stops (day);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
`;

type DataRow = { data: string };
type EditRow = { id: string; journey_id: string; field: string; old_value: string; new_value: string; reason: string; at: string };

let db: SQLite.SQLiteDatabase | null = null;
function open(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('packless-move.db');
    db.execSync(SCHEMA);
  }
  return db;
}

const parse = <T>(rows: DataRow[]): T[] => rows.map(r => JSON.parse(r.data) as T);

export const localRepository: Repository = {
  async listVehicles() {
    return parse<Vehicle>(open().getAllSync<DataRow>('SELECT data FROM vehicles'));
  },
  async saveVehicle(v) {
    open().runSync('INSERT OR REPLACE INTO vehicles (id, data) VALUES (?, ?)', v.id, JSON.stringify(v));
  },
  async activeVehicleId() {
    return this.getSetting('activeVehicle');
  },
  async setActiveVehicle(id) {
    await this.setSetting('activeVehicle', id);
  },

  async listJourneys() {
    return parse<Journey>(open().getAllSync<DataRow>('SELECT data FROM journeys ORDER BY created_at DESC'));
  },
  async getJourney(id) {
    const row = open().getFirstSync<DataRow>('SELECT data FROM journeys WHERE id = ?', id);
    return row ? (JSON.parse(row.data) as Journey) : null;
  },
  async saveJourney(j) {
    open().runSync('INSERT OR REPLACE INTO journeys (id, created_at, data) VALUES (?, ?, ?)', j.id, j.createdAt, JSON.stringify(j));
  },
  async deleteJourney(id) {
    const d = open();
    d.withTransactionSync(() => {
      d.runSync('DELETE FROM journeys WHERE id = ?', id);
      d.runSync('DELETE FROM evidence WHERE journey_id = ?', id);
      d.runSync('DELETE FROM evidence_edits WHERE journey_id = ?', id);
    });
  },

  async getEvidence(journeyId) {
    const row = open().getFirstSync<DataRow>('SELECT data FROM evidence WHERE journey_id = ?', journeyId);
    return row ? (JSON.parse(row.data) as JourneyEvidence) : null;
  },
  async saveEvidence(e) {
    open().runSync('INSERT OR REPLACE INTO evidence (journey_id, data) VALUES (?, ?)', e.journeyId, JSON.stringify(e));
  },
  async correctEvidence(e, edits) {
    const d = open(), at = new Date().toISOString();
    d.withTransactionSync(() => {
      d.runSync('INSERT OR REPLACE INTO evidence (journey_id, data) VALUES (?, ?)', e.journeyId, JSON.stringify(e));
      for (const x of edits) {
        d.runSync(
          'INSERT INTO evidence_edits (id, journey_id, field, old_value, new_value, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          newId(), x.journeyId, x.field, x.oldValue, x.newValue, x.reason, at,
        );
      }
    });
  },
  async listEdits(journeyId) {
    return open()
      .getAllSync<EditRow>('SELECT * FROM evidence_edits WHERE journey_id = ? ORDER BY at DESC', journeyId)
      .map((r): EvidenceEdit => ({ id: r.id, journeyId: r.journey_id, field: r.field, oldValue: r.old_value, newValue: r.new_value, reason: r.reason, at: r.at }));
  },

  async listRoutes() {
    return parse<SavedRoute>(open().getAllSync<DataRow>('SELECT data FROM routes'));
  },
  async saveRoute(r) {
    open().runSync('INSERT OR REPLACE INTO routes (id, data) VALUES (?, ?)', r.id, JSON.stringify(r));
  },
  async deleteRoute(id) {
    open().runSync('DELETE FROM routes WHERE id = ?', id);
  },

  async listStops(day) {
    return parse<Stop>(open().getAllSync<DataRow>('SELECT data FROM stops WHERE day = ?', day)).sort((a, b) => a.order - b.order);
  },
  async saveStop(st) {
    open().runSync('INSERT OR REPLACE INTO stops (id, day, data) VALUES (?, ?, ?)', st.id, st.day, JSON.stringify(st));
  },
  async deleteStop(id) {
    open().runSync('DELETE FROM stops WHERE id = ?', id);
  },

  async getSetting(key) {
    const row = open().getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
    return row ? row.value : null;
  },
  async setSetting(key, value) {
    open().runSync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
  },

  async wipe() {
    const d = open();
    d.withTransactionSync(() => {
      for (const t of ['vehicles', 'journeys', 'evidence', 'evidence_edits', 'routes', 'stops', 'settings']) d.runSync(`DELETE FROM ${t}`);
    });
    // Tables other parts of the app create on first use (Collect log, Reuse Index).
    for (const t of ['collect_log', 'reuse_log', 'reuse_price', 'rounds']) {
      try { d.runSync(`DELETE FROM ${t}`); } catch { /* not made yet */ }
    }
  },
};

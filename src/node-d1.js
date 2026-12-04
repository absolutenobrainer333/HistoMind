// Bộ chuyển SQLite (node:sqlite) sang giao diện giống Cloudflare D1, dùng khi chạy bằng Node.
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';

function statement(db, sql, args = []) {
  return {
    bind: (...values) => statement(db, sql, values),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({results: db.prepare(sql).all(...args)}),
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return {success: true, meta: {changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid)}};
    }
  };
}

export function d1(db) {
  return {prepare: sql => statement(db, sql), close: () => db.close(), raw: db};
}

// Áp dụng các migration trong drizzle/ chưa chạy; ghi lại trong bảng _migrations.
export function migrate(db, dir = 'drizzle') {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (tag TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL)');
  const done = new Set(db.prepare('SELECT tag FROM _migrations').all().map(r => r.tag));
  const applied = [];
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    const tag = file.replace(/\.sql$/, '');
    if (done.has(tag)) continue;
    db.exec('BEGIN');
    try {
      db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
      db.prepare('INSERT INTO _migrations (tag, applied_at) VALUES (?, ?)').run(tag, new Date().toISOString());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error('Migration ' + file + ' lỗi: ' + e.message);
    }
    applied.push(tag);
  }
  return applied;
}

export function openDatabase(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), {recursive: true});
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const applied = migrate(db);
  return {DB: d1(db), applied};
}

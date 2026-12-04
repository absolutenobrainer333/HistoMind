// Bộ chuyển Turso/libSQL sang giao diện giống Cloudflare D1 (prepare().bind().first/all/run),
// để các module nghiệp vụ dùng chung một kiểu truy cập dữ liệu trên Vercel.
const plain = row => (row ? {...row} : null);

function statement(client, sql, args = []) {
  return {
    bind: (...values) => statement(client, sql, values),
    first: async () => plain((await client.execute({sql, args})).rows[0]),
    all: async () => ({results: (await client.execute({sql, args})).rows.map(plain)}),
    run: async () => {
      const r = await client.execute({sql, args});
      return {success: true, meta: {changes: r.rowsAffected, last_row_id: r.lastInsertRowid === undefined ? null : Number(r.lastInsertRowid)}};
    }
  };
}

export function libsqlD1(client) {
  return {prepare: sql => statement(client, sql), close: () => client.close(), client};
}

// Tách file migration thành từng câu lệnh (theo "--> statement-breakpoint" và dấu ; cuối dòng).
export function splitStatements(sqlText) {
  return sqlText.replace(/-->\s*statement-breakpoint/g, '').split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean);
}

// Áp dụng migration chưa chạy; mỗi file chạy trong một batch nguyên tử cùng dòng ghi vào _migrations.
export async function migrateLibsql(client, files) {
  await client.execute('CREATE TABLE IF NOT EXISTS _migrations (tag TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL)');
  const done = new Set((await client.execute('SELECT tag FROM _migrations')).rows.map(r => r.tag));
  const applied = [];
  for (const {tag, sql} of files) {
    if (done.has(tag)) continue;
    await client.batch([...splitStatements(sql), {sql: 'INSERT INTO _migrations (tag, applied_at) VALUES (?, ?)', args: [tag, new Date().toISOString()]}], 'write');
    applied.push(tag);
  }
  return applied;
}

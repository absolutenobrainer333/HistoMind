import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {openDatabase} from '../src/node-d1.js';
import {seedPackage} from '../src/library-seed.js';

const origin = 'https://school.test';
const ask = (env, characterId = 'ly-cong-uan') => app.fetch(new Request(origin + '/api/dialogue/sample', {
  method: 'POST',
  headers: {origin, 'content-type': 'application/json', 'oai-authenticated-user-id': 'hs1', 'oai-authenticated-user-email': 'hs1@example.com'},
  body: JSON.stringify({question: 'Vì sao nhà vua dời đô ra Đại La?', characterId})
}), {AUTH_MODE: 'platform', ...env});
const library = (env, id = 'ly-cong-uan') => app.fetch(new Request(origin + '/api/library?character=' + id, {
  headers: {'oai-authenticated-user-id': 'hs1'}
}), {AUTH_MODE: 'platform', ...env}).then(r => r.json());

test('Without any teacher review, students can still chat using the default (unreviewed) library', async () => {
  const {DB} = openDatabase(':memory:');
  try {
    const data = await library({DB});
    assert.equal(data.reviewed, false);
    assert.equal(data.revision, 0);
    assert.ok(data.package.sources.length > 0);
    const r = await ask({DB});
    assert.equal(r.status, 200);
    const {answer} = await r.json();
    assert.equal(answer.revision, 0);
  } finally { DB.close(); }
});

test('Teacher withdrawal and REQUIRE_REVIEW=1 still block the default library', async () => {
  const {DB} = openDatabase(':memory:');
  try {
    assert.equal((await ask({DB, REQUIRE_REVIEW: '1'})).status, 409);
    assert.equal((await library({DB, REQUIRE_REVIEW: '1'})).package, undefined);
    await DB.prepare("INSERT INTO content_packages (character_id, revision, draft_json, published_json, published_revision, actor_id, action, review_note, updated_at) VALUES (?, 2, ?, NULL, NULL, 'gv', 'withdraw', '', ?)")
      .bind('ly-cong-uan', JSON.stringify(seedPackage('ly-cong-uan')), new Date().toISOString()).run();
    assert.equal((await ask({DB})).status, 409);
    assert.equal((await ask({DB}, 'nguyen-trai')).status, 200);
  } finally { DB.close(); }
});

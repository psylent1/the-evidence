import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

test('private queue deduplicates identical evidence and audits staff decisions', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(readFileSync(new URL('../migrations/0001_intake.sql', import.meta.url), 'utf8'));
    const submit = db.prepare(`INSERT INTO intake (id, target, reason, url, note, fingerprint)
      VALUES (?, 'record:claim', 'fact', 'https://example.org', ?, 'same-url')
      ON CONFLICT(fingerprint, reason, note) DO NOTHING`);
    assert.equal(submit.run('one', 'An original explanation.').changes, 1);
    assert.equal(submit.run('two', 'An original explanation.').changes, 0);
    assert.equal(submit.run('three', 'A distinct explanation.').changes, 1);
    assert.throws(() => db.prepare("UPDATE intake SET status='in-review' WHERE id='one'").run());
    assert.equal(db.prepare("SELECT status FROM intake WHERE id='one'").get()?.status, 'pending');
    db.prepare("UPDATE intake SET status='in-review', reviewer='editor', decision='Triage' WHERE id='one'").run();
    const audit = db.prepare("SELECT previous_status, status, reviewer FROM moderation_log WHERE submission_id='one'").get();
    assert.equal(audit?.previous_status, 'pending');
    assert.equal(audit?.status, 'in-review');
    assert.equal(audit?.reviewer, 'editor');
  } finally {
    db.close();
  }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {records} from '../src/content.mts';
import {checkHistory, validatePublication} from '../src/gates.mts';
const copy = () => structuredClone(records);
test('published demo passes gates', () => assert.deepEqual(validatePublication(), []));
test('a report without claim evidence or human approval is blocked', () => {
  const content = copy();
  content[0].kind = 'report';
  assert.match(validatePublication(content).join(), /Missing claim evidence/);
  assert.match(validatePublication(content).join(), /Missing independent review/);
});
test('missing rights clearance blocks a build', () => {
  const content = copy();
  content[0].versions[0].assets.push('unknown');
  assert.match(validatePublication(content).join(), /Uncleared asset/);
});
test('public snapshots can be appended and cannot be silently rewritten or deleted', () => {
  const older = copy();
  older[0].versions.pop();
  assert.deepEqual(checkHistory(older, records), []);
  older[0].versions[0].title = 'Rewritten';
  assert.equal(checkHistory(older, records).length, 1);
  assert.equal(checkHistory(records, []).length, 1);
});
test('invalid dates and unregistered sources are blocked', () => {
  const content = copy();
  content[0].versions[0].date = '2026-02-30';
  content[0].versions[0].claims[0].evidence.push({source:'fake', origin:'fake', role:'supports', locator:'p. 1', note:'test input'});
  const errors = validatePublication(content).join();
  assert.match(errors, /Invalid version history/);
  assert.match(errors, /Unregistered or incomplete evidence/);
});

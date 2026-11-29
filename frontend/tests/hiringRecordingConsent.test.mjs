import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {hiringConsent} from '../scripts/hiring-recording-consent.mjs';

// This digest is pinned in the shared beginAssessmentUpload callable. A copy edit
// requires a new receipt version and backwards-compatible validation there.
test('the displayed Hiring release matches the accepted private-upload receipt', async () => {
  assert.equal(hiringConsent.id, 'hiring-biometric-notice');
  assert.equal(hiringConsent.version, '2026-11-28-hiring-biometric-v1');
  const digest = createHash('sha256').update(hiringConsent.text, 'utf8').digest('hex');
  assert.equal(hiringConsent.hash, 'sha256:' + digest);
  assert.equal(digest, '228e43f4a48af489cda7a34fcc239a6dfdbc75fef0869a0f65bd8f338af0147c');
  const notice = await readFile(new URL('../assessment-preview/hiring-biometric-body.html', import.meta.url), 'utf8');
  assert.equal(notice.split('{{text}}').length, 2);
  assert.match(notice, /id="v\{\{version\}\}"/);
});

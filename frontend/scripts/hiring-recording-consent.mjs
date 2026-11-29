import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

// The private upload callable validates this document ID, version and digest together.
const text = 'I agree to CookCredit measuring my knife-hand movements on this device for my hiring assessment. CookCredit does not use these measurements to identify me. My recording stays on this device until I choose Submit to application. When I submit, CookCredit saves a private copy in my account for up to 90 days and shares my recording and movement measurements with the company named on this application for review. Hiring keeps copies of the recording and hand-tracking files for up to 30 days.';
export const hiringConsent = Object.freeze({
  id: 'hiring-biometric-notice', version: '2026-11-28-hiring-biometric-v1',
  url: 'legal/hiring-biometric.html', text,
  hash: 'sha256:' + createHash('sha256').update(text, 'utf8').digest('hex'),
});

function replaceOnce(input, anchor, replacement) {
  if (input.split(anchor).length !== 2) throw new Error('Review the pinned Hiring consent anchor: ' + anchor.slice(0, 72));
  return input.replace(anchor, () => replacement);
}

export async function packageHiringConsent(dest) {
  const dir = resolve(dest, 'landing/assessment');
  const read = name => readFile(resolve(dir, name), 'utf8');
  const write = (name, value) => writeFile(resolve(dir, name), value);
  let app = await read('app.js');
  let html = await read('index.html');
  const baseNotice = (await read('legal/biometric.html')).replaceAll('\r\n', '\n');
  const legalBody = (await readFile(new URL('../assessment-preview/hiring-biometric-body.html', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
  const headEnd = baseNotice.indexOf('<h1>');
  const footStart = baseNotice.indexOf('  </div>\n  <p class="foot">', headEnd);
  if (headEnd < 0 || footStart < 0) throw new Error('The biometric notice template changed');
  const header = baseNotice.slice(0, headEnd)
    .replace('<title>CookCredit — Biometric Notice &amp; Release</title>', '<title>Hiring recording and hand-movement notice | CookCredit</title>')
    .replace('href="biometric.html">Biometric', 'href="hiring-biometric.html" aria-current="page">Biometric');
  const notice = header + legalBody.replaceAll('{{version}}', hiringConsent.version)
    .replace('{{text}}', hiringConsent.text) + '\n' + baseNotice.slice(footStart);

  // Keep the original release for any standalone session. Select Hiring only
  // after the existing bridge has accepted an employer application context.
  app = replaceOnce(app, 'const CONSENT_DOC = {', 'let CONSENT_DOC = {');
  app = replaceOnce(app, '  state.hiring = initialHiringContext;',
    '  state.hiring = initialHiringContext;\n' +
    '  CONSENT_DOC = ' + JSON.stringify(hiringConsent) + ';\n' +
    "  const label = $('m-consent').closest('label').querySelector('span');\n" +
    "  const notice = label.querySelector('a');\n" +
    "  notice.href = CONSENT_DOC.url + '#v' + CONSENT_DOC.version;\n" +
    "  label.replaceChildren(document.createTextNode(CONSENT_DOC.text + ' '), notice, '.');");
  app = replaceOnce(app, "  text('hiring-company-name', presentation.companyName, 'Your application');",
    "  text('hiring-company-name', presentation.companyName, 'Your application');\n" +
    "  const recipient = $('hiring-submit-company');\n" +
    "  if (recipient) recipient.textContent = presentation.companyName?.trim() || 'the company on this application';");
  html = replaceOnce(html,
    'Review your recording, then send it and its measurements to the company for this application. A person reviews your work; the measurements are not independently verified.',
    'You can replay this recording on your device. When you choose <strong>Submit to application</strong>, CookCredit saves a private copy in your account and shares this recording and its measurements with <strong id="hiring-submit-company">the company on this application</strong>. A person reviews your work. The measurements are provisional.');
  const submitStart = app.indexOf('async function submitHiringResult()');
  const submitEnd = app.indexOf('function renderHiringPresentation(', submitStart);
  if (submitStart < 0 || submitEnd < 0) throw new Error('Review the Hiring submission path');
  const submit = replaceOnce(app.slice(submitStart, submitEnd),
    'status.textContent = friendlyCloudError(error);',
    "status.textContent = (state.cloudAssessmentId ? 'Your private copy is saved. Employer submission has not been confirmed. Retry to check or finish submitting. ' : '') + friendlyCloudError(error);");
  app = app.slice(0, submitStart) + submit + app.slice(submitEnd);
  await Promise.all([write('app.js', app), write('index.html', html), write(hiringConsent.url, notice)]);
}

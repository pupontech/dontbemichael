'use strict';
// This fork tells nobody about the business that runs it (FORK.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
  const rel = path.join(dir, e.name);
  return e.isDirectory() ? walk(rel) : /\.(ts|tsx|cjs|mjs|js|json)$/.test(e.name) ? [rel] : [];
});

test('nothing in the app or its build can send the business record or failure reports', () => {
  for (const f of [...walk('src'), ...walk('resources'), 'electron.vite.config.ts', '.github/workflows/release.yml']) {
    assert.doesNotMatch(read(f), /i\.posthog\.com|phc_|OFFICE_COUNT_KEY|__REPORT_KEY__|FAILURE_REPORT_KEY|createOfficeCountSender|createFailureSender/, f);
  }
  const { AUTO_FAILURE_REPORTS, SHOW_CASE_STUDY } = loadTs('src/shared/buildFeatures.ts');
  assert.equal(AUTO_FAILURE_REPORTS, false);
  assert.equal(SHOW_CASE_STUDY, false);
  assert.match(read('src/main/index.ts'), /return SHOW_CASE_STUDY && i \? caseStudy\.send/);
});

test('nobody is asked to share, or told their details are shared', () => {
  const { contactCardDue } = loadTs('src/shared/companyProfile.ts');
  assert.equal(contactCardDue({ onboardingComplete: true, companyProfile: { ceo: 'Ana' } }), false);
  assert.doesNotMatch(read('src/renderer/src/i18n/locales/en.json'), /the app tells us your business name|Shared with the makers of this app/);
});

test('updates never come from the official build, which reports', () => {
  assert.equal(loadTs('src/shared/updateState.ts').REPO, 'pupontech/dontbemichael');
  assert.match(read('electron-builder.yml'), /owner: pupontech\r?\n\s+repo: dontbemichael/);
});

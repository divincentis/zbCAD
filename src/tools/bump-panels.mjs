// Bumps APP_VERSION in panels.html. The page has no build step to do it, so run this once
// before committing a change to the page:
//
//   node src/tools/bump-panels.mjs
//
// Same format as the Wind Zone Visualizer's: YYYY-MM-DD.N (UTC date), e.g. 2026-12-24.1.
// N starts at 1 each day and goes up with each bump that day.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const page = path.resolve(import.meta.dirname, '../../panels.html');
const html = readFileSync(page, 'utf8');
const LINE = /^const APP_VERSION='(\d{4}-\d{2}-\d{2})\.(\d+)';$/m;
const was = html.match(LINE);
if (!was) throw new Error('no APP_VERSION line in panels.html');
const today = new Date().toISOString().slice(0, 10);
const version = `${today}.${was[1] === today ? Number(was[2]) + 1 : 1}`;
writeFileSync(page, html.replace(LINE, `const APP_VERSION='${version}';`));
console.log(`[bump-panels] ${version}`);

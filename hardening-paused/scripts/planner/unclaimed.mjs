import { execSync } from 'node:child_process';
const files = execSync('git ls-files', { cwd: process.argv[2], maxBuffer: 1 << 28 }).toString().trim().split('\n');
const tests = files.filter(f => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || /(^|\/)test_[^/]+\.py$/.test(f));
const rules = [
  ['foundation vitest', f => /^(apps\/desktop|packages\/contracts|packages\/hq-ui|modules\/social|modules\/work)\/.*\.test\.tsx?$/.test(f)],
  ['foundation node', f => /^(tests\/acceptance|tools\/storage\/test|tools\/dev-preview\/test)\/.*\.test\.mjs$/.test(f)],
  ['updater', f => /^tools\/updater\/(test|packaging\/test)\/[^/]*\.test\.cjs$/.test(f)],
  ['design', f => /^(modules\/design\/|packages\/design-)/.test(f)],
  ['design-ci', f => /^tools\/ci\/(design-sections|local-checks)\.test\.mjs$/.test(f)],
  ['cli', f => /^tools\/hq-cli\/test\/.*\.test\.mjs$/.test(f)],
  ['planner', f => /^services\/planner\/tests\/([^/]*\.test\.mjs|test_[^/]*\.py)$/.test(f)],
  ['social', f => /^services\/social\/tests\/test_[^/]*\.py$/.test(f)],
  ['wiki', f => /^modules\/wiki\//.test(f)],
];
for (const f of tests) if (!rules.some(([, r]) => r(f))) console.log('UNCLAIMED', f);
console.log(tests.length);

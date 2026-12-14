import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previous28Days, renderMobileEmail } from './gsc-mobile-email.mjs';

const range = { startDate: '2026-11-14', endDate: '2026-12-11' };
const prevRange = previous28Days(range);
const base = { site: '<test>', range, prevRange, totals: {clicks:18,impressions:4503},
  prev: {clicks:32,impressions:2771}, archiveUrl: 'https://github.com/example/report', pages: [] };
test('compares the immediately preceding, non-overlapping 28 days', () => {
  assert.deepEqual(prevRange, {startDate:'2026-10-17',endDate:'2026-11-13'});
  assert.deepEqual(previous28Days({startDate:'2027-01-01'}), {startDate:'2026-12-04',endDate:'2026-12-31'});
});
test('formats the proven baseline and escapes provider text', () => {
  const h=renderMobileEmail({...base,pages:[{keys:['<img>'],clicks:0,impressions:10,position:9}]});
  assert.match(h,/前期間 32、−14/);
  assert.match(h,/前期間 2,771、\+1,732/);
  assert.match(h,/0\.4%/);
  assert.match(h,/&lt;img&gt;/);
  assert.doesNotMatch(h,/<pre|<img|<test|<table/);
});
test('does not invent missing data or show weak candidates', () => {
  const h=renderMobileEmail({...base,totals:null,prev:null,pages:[{keys:['/should-not-show'],clicks:0,impressions:9,position:9}]});
  assert.match(h,/前期間の集計なし/);
  assert.doesNotMatch(h,/should-not-show|0クリック/);
});

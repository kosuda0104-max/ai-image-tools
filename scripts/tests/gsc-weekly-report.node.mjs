import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMarkdown, collectSearchMetrics, findPageOpportunities } from '../gsc-weekly-report.mjs';

const range = { startDate: '2026-11-07', endDate: '2026-12-04' };
const prevRange = { startDate: '2026-10-10', endDate: '2026-11-06' };
const propertyNow = { clicks: 17, impressions: 2240, position: 22.6 };
const propertyPrev = { clicks: 12, impressions: 2000, position: 25 };
const byQuery = [{ keys: ['csv utf8'], clicks: 1, impressions: 88, position: 7 }];
const byPage = [
  { keys: ['https://ai-image-tools.com/tools/csv-encoding-fix'], clicks: 0, impressions: 366, position: 11.5 },
  { keys: ['https://ai-image-tools.com/en/guides/heic-cannot-open-windows'], clicks: 2, impressions: 265, position: 8.6 },
  { keys: ['https://ai-image-tools.com/tools/vis'], clicks: 0, impressions: 284, position: 50 },
  { keys: ['https://ai-image-tools.com/guides/sample'], clicks: 0, impressions: 8, position: 6 },
  { keys: ['https://ai-image-tools.com/guides/other'], clicks: 0, impressions: 26, position: 9 },
];
const baseReport = {
  SITE_URL: 'https://ai-image-tools.com/',
  range, prevRange, striking: [], pageStriking: [],
  noClick: [], noClickPages: [], topQueries: byQuery, topPages: byPage,
};

test('fetches separate ungrouped property totals for both windows and keeps page/query tables separate', async () => {
  const requests = [];
  const metrics = await collectSearchMetrics(async (body) => {
    requests.push(body);
    if (body.dimensions?.[0] === 'query') return byQuery;
    if (body.dimensions?.[0] === 'page') return byPage;
    assert.equal(body.aggregationType, 'byProperty');
    assert.equal(body.rowLimit, 1);
    assert.equal('dimensions' in body, false);
    return [body.startDate === range.startDate ? propertyNow : propertyPrev];
  }, range, prevRange);
  assert.equal(requests.length, 4);
  assert.ok(requests.every((request) => request.type === 'web' && request.dataState === 'final'));
  assert.deepEqual(requests.filter((request) => !request.dimensions).map((request) => [request.startDate, request.endDate]),
    [[range.startDate, range.endDate], [prevRange.startDate, prevRange.endDate]]);
  assert.deepEqual(metrics, { totals: propertyNow, prev: propertyPrev, byQuery, byPage });
  const md = buildMarkdown({ ...baseReport, ...metrics });
  assert.match(md, /クリック: \*\*17\*\* \/ 表示: \*\*2240\*\* \/ CTR: \*\*0\.8%\*\* \/ 平均順位: \*\*22\.6\*\*/);
  assert.match(md, /クリック: \*\*17\*\*（\+5）/);
  assert.match(md, /\| csv utf8 \| 88 \| 1 \| 7\.0 \|/);
});

test('no property row stays unavailable and is not backfilled from the query subset', async () => {
  const metrics = await collectSearchMetrics(async (body) => body.dimensions?.[0] === 'query' ? byQuery : [], range, prevRange);
  assert.equal(metrics.totals, null);
  const md = buildMarkdown({ ...baseReport, ...metrics });
  assert.match(md, /プロパティ集計のデータなし/);
  assert.doesNotMatch(md, /クリック: \*\*1\*\*/);
});

test('page opportunities rank real clickless near-page-one entries by impressions without mutating rows', () => {
  const snapshot = [...byPage];
  const selected = findPageOpportunities(byPage);
  assert.deepEqual(selected.map((row) => row.keys[0]), [byPage[0].keys[0], byPage[4].keys[0]]);
  assert.deepEqual(byPage, snapshot);
  const md = buildMarkdown({ ...baseReport, totals: propertyNow, prev: propertyPrev, noClickPages: selected });
  assert.match(md, /優先候補ページ/);
  assert.match(md, /\| \/tools\/csv-encoding-fix \| 366 \| 11\.5 \|/);
});

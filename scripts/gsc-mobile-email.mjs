// Compact HTML shown in Gmail; the full Markdown remains the text fallback and archive.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const date = (range) => esc(range.startDate + "〜" + range.endDate);
const num = new Intl.NumberFormat("ja-JP");
const change = (now, was) => {
  const n = now - was;
  return n === 0 ? "±0" : (n > 0 ? "+" : "−") + num.format(Math.abs(n));
};

export function previous28Days({ startDate }) {
  const start = Date.parse(startDate + "T00:00:00Z");
  const day = 86400000;
  const iso = (n) => new Date(n).toISOString().slice(0, 10);
  return { startDate: iso(start - 28 * day), endDate: iso(start - day) };
}

export function renderMobileEmail({ site, range, prevRange, totals, prev, pages, archiveUrl }) {
  const metric = (label, current, prior) =>
    '<li style="margin:8px 0">' + label + '：<strong>' + num.format(current) + '</strong>' +
    (prior == null ? '' : '（前期間 ' + num.format(prior) + '、' + change(current, prior) + '）') + '</li>';
  const pct = (r) => r?.impressions ? (100 * r.clicks / r.impressions).toFixed(1) + "%" : "—";
  const choices = pages.filter((p) => p.clicks === 0 && p.impressions >= 10 && p.position >= 4 && p.position <= 20
    && typeof p.keys?.[0] === "string")
    .sort((a,b) => b.impressions-a.impressions || a.position-b.position).slice(0, 3);
  const pathname = (u) => { try { return new URL(u).pathname; } catch { return u; } };
  return '<div style="font:16px/1.6 -apple-system,BlinkMacSystemFont,Arial,sans-serif;max-width:560px;overflow-wrap:anywhere">' +
    '<h1 style="font-size:23px;margin:0">検索レポート｜' + esc(site) + '</h1>' +
    '<p style="margin:8px 0">今回：' + date(range) + '<br>比較：' + date(prevRange) + '（各28日）</p>' +
    (totals ? '<ul style="padding-left:22px">' + metric("Google検索クリック", totals.clicks, prev?.clicks) +
      metric("検索結果での表示", totals.impressions, prev?.impressions) +
      '<li>クリック率：<strong>' + pct(totals) + '</strong>' +
        (prev ? '（前期間 ' + pct(prev) + '）' : '') + '</li></ul>' : '<p>今回の集計は取得できませんでした。</p>') +
    (!prev ? '<p>前期間の集計なし。増減は表示しません。</p>' : '') +
    '<h2 style="font-size:18px">次の改善候補</h2>' +
    (choices.length ? '<p>表示はあるのにクリックがなかったページ。検索意図とタイトル、導線の順で確認。</p><ol style="padding-left:22px">' +
      choices.map((p) => '<li style="margin:8px 0">' + esc(pathname(p.keys[0])) + '：' +
        num.format(p.impressions) + '表示・0クリック</li>').join('') + '</ol>' :
      '<p>条件に合う候補はありません。</p>') +
    '<p><a href="' + esc(archiveUrl) + '">詳細・過去レポートを見る</a></p>' +
    '<p style="font-size:13px">Google検索の数字です。サイト全体の訪問数や収益ではありません。</p></div>';
}

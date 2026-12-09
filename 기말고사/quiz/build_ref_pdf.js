// 풀이자료 PDF를 만든다: 앞장(사용법·목차) → 항목 번호가 붙은 본문 → 문제별 찾아보기.
// 두 번 렌더링한다. 첫 번째로 항목이 몇 쪽에 있는지 읽고, 두 번째에 그 쪽 번호를 목차와 찾아보기에 넣는다.
// 결과: ../기말고사_풀이자료.pdf, data/pagemap.json ({ "A3-2": 2, ... })
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const FACTS = require('./facts.js');
const REFS = require('./refs.js');
const OUT = path.join(__dirname, '..', '기말고사_풀이자료.pdf');
const HTML = path.join(__dirname, '..', 'summary', '풀이자료.html');
const questions = [
  ...JSON.parse(fs.readFileSync(path.join(__dirname, 'data/questions.json'), 'utf8')),
  ...JSON.parse(fs.readFileSync(path.join(__dirname, 'data/bank.json'), 'utf8')),
];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = s => esc(s).replace(/&lt;b&gt;/g, '<b>').replace(/&lt;\/b&gt;/g, '</b>');

// 항목 코드 목록과 검사
const ITEMS = {};
const boxOf = {};
for (const p of FACTS) for (const b of p.boxes) b.items.forEach((it, i) => { ITEMS[`${b.code}-${i + 1}`] = it; boxOf[`${b.code}-${i + 1}`] = b.code; });
if (questions.length !== 100) throw new Error('문제 수 ' + questions.length);
for (let n = 1; n <= 100; n++) {
  const r = REFS[n];
  if (!r || !r.length) throw new Error(`${n}번 위치 없음`);
  for (const c of r) if (!ITEMS[c]) throw new Error(`${n}번: 없는 항목 ${c}`);
}
const used = new Set(Object.values(REFS).flat());

// 상자별 출제 수
const boxCount = {};
for (let n = 1; n <= 100; n++) for (const b of new Set(REFS[n].map(c => boxOf[c]))) boxCount[b] = (boxCount[b] || 0) + 1;

function refText(n, pm) {
  // 같은 쪽 항목끼리 묶는다: "2쪽 A3-2·A3-3"
  const byPage = [];
  for (const c of REFS[n]) {
    const p = pm ? pm[c] : '?';
    const g = byPage.find(x => x.p === p);
    g ? g.c.push(c) : byPage.push({ p, c: [c] });
  }
  return byPage.map(g => `${g.p}쪽 ${g.c.join('·')}`).join(', ');
}

function table(t, caption) {
  const [head, ...rows] = t;
  return (caption ? `<div class="cap">${esc(caption)}</div>` : '') +
    `<table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>` +
    rows.map(r => `<tr>${r.map((v, i) => i === 0 ? `<th>${esc(v)}</th>` : `<td>${rich(v)}</td>`).join('')}</tr>`).join('') + '</table>';
}

function html(pm) {
  const pageOfBox = code => pm ? Math.min(...Object.keys(ITEMS).filter(c => boxOf[c] === code).map(c => pm[c])) : '?';
  const toc = FACTS.map(p => `<tr class="part"><td colspan="4">${esc(p.part)}</td></tr>` + p.boxes.map(b =>
    `<tr><td class="cd">${b.code}</td><td class="l">${esc(b.title)} <span class="src">(${esc(b.src)})</span></td><td>${b.items.length}개</td><td><b>${pageOfBox(b.code)}쪽</b></td></tr>`).join('')).join('');
  const body = FACTS.map(p => `<h2 class="part">${esc(p.part)}</h2>` + p.boxes.map(b =>
    `<section class="box"><h3><span class="code">${b.code}</span>${esc(b.title)}<span class="src">강의 ${esc(b.src)}쪽</span><span class="cnt">퀴즈 ${boxCount[b.code] || 0}문제</span></h3>` +
    b.items.map((it, i) => {
      const id = `${b.code}-${i + 1}`;
      const inner = typeof it === 'string' ? `<div class="tx">${rich(it)}</div>` : `<div class="tx">${table(it.table, it.caption)}</div>`;
      return `<div class="it"><span class="id">${id}</span>${inner}</div>`;
    }).join('') + '</section>').join('')).join('');
  const short = q => { const s = q.replace(/\s+/g, ' '); return s.length > 26 ? s.slice(0, 25) + '…' : s; };
  const idx = questions.map((x, k) => `<tr><td class="no">${k + 1}</td><td class="l">${esc(short(x.q))}</td><td class="where">${esc(refText(k + 1, pm))}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>체력 운동 기말고사 풀이자료</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600;700&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 11mm 11mm 13mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "IBM Plex Sans KR", "WenQuanYi Zen Hei", sans-serif; font-size: 10pt; line-height: 1.5; color: #1b2429; }
b { font-weight: 600; }
h1 { font-size: 20pt; color: #0b3c49; margin: 0 0 4pt; }
.lead { font-size: 10.5pt; margin: 0 0 10pt; color: #33444b; }
.how { border: 1.2pt solid #0b3c49; border-radius: 6pt; padding: 8pt 12pt; margin-bottom: 12pt; }
.how h4 { margin: 0 0 4pt; font-size: 11pt; color: #0b3c49; }
.how ol { margin: 0; padding-left: 16pt; }
.how li { margin: 2pt 0; }
.ex { display: inline-block; border: 0.8pt solid #9fb4ba; border-radius: 4pt; padding: 0 5pt; font-weight: 600; background: #f2f7f8; }
table { border-collapse: collapse; width: 100%; font-size: 9.4pt; margin: 2pt 0; }
th, td { border: 0.5pt solid #c9d6da; padding: 1.6pt 4pt; text-align: center; vertical-align: top; }
th { background: #e8f0f2; font-weight: 600; }
td.l { text-align: left; }
.toc td.cd { font-weight: 700; color: #fff; background: #ff5a5f; width: 34pt; }
.toc tr.part td { background: #0b3c49; color: #fff; font-weight: 600; text-align: left; }
.src { font-weight: 400; color: #4a5a61; font-size: 8.8pt; }
.front { page-break-after: always; }
h2.part { font-size: 13pt; color: #fff; background: #0b3c49; border-radius: 4pt; padding: 3pt 8pt; margin: 0 0 6pt; break-after: avoid; }
.box { margin: 0 0 10pt; }
.box + h2.part { margin-top: 14pt; }
h3 { display: flex; align-items: center; gap: 6pt; font-size: 12pt; color: #0b3c49; margin: 0 0 4pt; padding-bottom: 2pt; border-bottom: 1.2pt solid #0b3c49; break-after: avoid; }
h3 .src { margin-left: 2pt; }
h3 .cnt { margin-left: auto; font-size: 8.8pt; font-weight: 600; border: 0.8pt solid #0b3c49; border-radius: 6pt; padding: 0 6pt; }
.code { font-size: 11pt; font-weight: 700; color: #fff; background: #ff5a5f; border-radius: 3pt; padding: 0 6pt; }
.it { display: flex; gap: 7pt; padding: 3pt 0; border-bottom: 0.5pt dotted #c9d6da; break-inside: avoid; }
.id { flex: 0 0 38pt; font-weight: 700; color: #b3262b; font-size: 10pt; }
.tx { flex: 1; }
.cap { font-weight: 600; font-size: 9.4pt; margin-bottom: 1pt; }
.appendix { break-before: page; }
.idx { column-count: 2; column-gap: 10pt; }
.idx table { font-size: 8.6pt; }
.idx td { padding: 1.2pt 3pt; }
.idx td.no { font-weight: 700; width: 22pt; }
.idx td.where { font-weight: 600; color: #0b3c49; white-space: nowrap; text-align: left; }
.idx tr { break-inside: avoid; }
.note { font-size: 9pt; color: #4a5a61; margin-top: 6pt; }
</style></head><body>
<section class="front">
<h1>체력 운동 기말고사 풀이자료</h1>
<p class="lead">퀴즈 100문제를 이 파일만 보고 풀 수 있게 정리했다. 범위: 심폐체력 증진을 위한 운동, 근 체력 증진을 위한 운동. 시험 제외: 바른 걸음, 단백질·영양.</p>
<div class="how"><h4>찾는 법</h4><ol>
<li>퀴즈 해설 아래에 <span class="ex">문제 8 · 풀이자료 2쪽 A3-2·A3-3</span>처럼 나온다.</li>
<li>쪽 번호(아래쪽 가운데)로 가서 빨간 <b>A3</b> 상자를 찾고, 왼쪽 번호 <b>A3-2</b>, <b>A3-3</b> 항목을 읽는다.</li>
<li>퀴즈 없이 문제 파일(기말고사_객관식문제.md)로 풀 때는 맨 뒤 <b>문제별 찾아보기</b>에서 문제 번호로 찾는다.</li>
</ol></div>
<table class="toc"><tr><th>코드</th><th>내용 (강의 슬라이드 쪽)</th><th>항목</th><th>쪽</th></tr>${toc}
<tr class="part"><td colspan="3">문제별 찾아보기 (1~100번)</td><td><b>${pm ? pm.__appendix : '?'}쪽</b></td></tr></table>
<p class="note">같은 코드(A1~D7)를 한눈정리 PDF도 쓴다. 한눈정리에서 상자를 보고, 자세한 근거는 여기서 항목 번호로 확인한다.</p>
</section>
${body}
<section class="appendix"><h2 class="part">문제별 찾아보기 · 번호는 기말고사_객관식문제.md와 같다</h2>
<div class="idx"><table><tr><th>번호</th><th>문제</th><th>볼 곳</th></tr>${idx}</table></div>
<p class="note">1~60번은 정답 2개, 61~100번은 정답 1개 문제. 항목을 다 읽으면 정답 보기와 틀린 보기를 모두 판단할 수 있다.</p>
</section>
</body></html>`;
}

async function render(page, content) {
  fs.writeFileSync(HTML, content);
  await page.goto('file://' + HTML, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;text-align:center;font-size:9px;color:#33444b;font-family:sans-serif">체력 운동 기말고사 풀이자료 · <b><span class="pageNumber"></span>쪽</b> / <span class="totalPages"></span></div>' });
}

function pageMap() {
  const n = +execFileSync('pdfinfo', [OUT]).toString().match(/Pages:\s+(\d+)/)[1];
  const pm = {};
  for (let p = 1; p <= n; p++) {
    const t = execFileSync('pdftotext', ['-f', String(p), '-l', String(p), '-layout', OUT, '-']).toString();
    if (/문제별 찾아보기 · 번호는/.test(t)) { pm.__appendix = p; break; }
    if (p === 1) continue; // 앞장 목차의 코드는 세지 않는다
    for (const m of t.matchAll(/(?<![A-Z0-9-])([A-D][0-9]?-[0-9]{1,2})(?![0-9])/g)) if (ITEMS[m[1]] && !pm[m[1]]) pm[m[1]] = p;
  }
  const missing = Object.keys(ITEMS).filter(c => !pm[c]);
  if (missing.length) throw new Error('쪽을 못 찾은 항목: ' + missing.join(', '));
  return { pm, pages: n };
}

(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  await render(page, html(null));
  const first = pageMap().pm;
  await render(page, html(first));
  const { pm, pages } = pageMap();
  if (JSON.stringify(pm) !== JSON.stringify(first)) throw new Error('두 번째 렌더링에서 쪽이 바뀜');
  await b.close();
  fs.writeFileSync(path.join(__dirname, 'data/pagemap.json'), JSON.stringify(pm, null, 1));
  const unused = Object.keys(ITEMS).filter(c => !used.has(c));
  console.log('풀이자료', pages, '쪽, 찾아보기', pm.__appendix, '쪽부터. 문제에 안 쓰인 항목:', unused.join(' ') || '없음');
})().catch(e => { console.error(e.message); process.exit(1); });

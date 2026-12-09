const { chromium } = require('playwright');
const fs = require('fs');
const DIR = '/home/user/jjh/기말고사/quiz';
const PAGE = 'file://' + DIR + '/index.html';
const SHOT = '/tmp/claude-0/s/671623654392/scratchpad';
const base = JSON.parse(fs.readFileSync(DIR + '/data/questions.json'));
const bank = JSON.parse(fs.readFileSync(DIR + '/data/bank.json'));
const all = [...base, ...bank];
const ansOf = x => (Array.isArray(x.a) ? x.a : [x.a]);
const byQ = new Map(all.map(x => [x.q, x]));
let fails = 0;
const check = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };

// 가짜 window.claude
function mock({ sample = 'ok', canEdit = false } = {}) {
  return `(() => {
    const docs = {}; const subs = {};
    const snap = p => ({ exists: !!docs[p], data: () => docs[p] ? JSON.parse(JSON.stringify(docs[p])) : undefined, metadata:{fromCache:false} });
    const db = { doc: p => ({
      get: async () => snap(p),
      set: async d => { docs[p] = JSON.parse(JSON.stringify(d)); (subs[p]||[]).forEach(f => f(snap(p))); },
      onSnapshot: (f) => { (subs[p] = subs[p] || []).push(f); setTimeout(() => f(snap(p)), 0); return () => {}; }
    })};
    window.__db = db; window.__docs = docs; window.__prompts = [];
    const mk = (i) => ({ sec:'테스트', q:'AI 문제 ' + i + ' 다음 중 옳은 것은?', c:['가','나','다','라'], a: i % 2 ? [0, 3] : i % 4, e:'AI 해설 ' + i });
    const sample = async () => ({ text: '' });
    sample.json = async (prompt, opts) => { window.__prompts.push({ prompt, opts });
      if ('${sample}' === 'reject') { const e = new Error('no'); e.code = 'not_granted'; throw e; }
      return Array.from({ length: 10 }, (_, i) => mk(i)).concat([{ q: '잘못된 문제', c: ['a'], a: 0, e: '' }]); };
    const user = { canEdit: async () => ${canEdit}, isOwner: async () => ${canEdit} };
    window.claude = { use: async n => n === 'db' ? db : n === 'sample' ? ${sample === 'none' ? 'null' : 'sample'} : n === 'user' ? user : null };
  })();`;
}

async function answer(page, pickCorrect) {
  // 화면의 문제와 보기 글로 정답을 찾는다(섞여 있어도 맞게)
  const q = await page.$eval('.q', el => el.textContent.replace(/^\d+\.\s*/, ''));
  const opts = await page.$$eval('.opt span', els => els.map(e => e.textContent));
  const src = byQ.get(q);
  const rightTexts = src ? ansOf(src).map(i => src.c[i]) : null;
  let idx = opts.map((t, i) => rightTexts && rightTexts.includes(t) ? i : -1).filter(i => i >= 0);
  if (!pickCorrect) { const w = [0,1,2,3].filter(i => !idx.includes(i)); idx = w.slice(0, idx.length); }
  for (const i of idx) await page.click(`.opt[data-opt="${i}"]`);
  return { q, src, opts, rightTexts };
}

(async () => {
  const browser = await chromium.launch();
  // 1) db 없이 30문제 끝까지
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(PAGE);
    check((await page.textContent('#stCount')).trim() === '1 / 30 · 정답 0', '첫 화면 1 / 30');
    let wrongPlanned = 0;
    for (let k = 0; k < 30; k++) {
      const good = k % 4 !== 0; if (!good) wrongPlanned++;
      const r = await answer(page, good);
      if (k === 0) {
        await page.screenshot({ path: SHOT + '/m375_answered.png', fullPage: true });
      }
      const label = await page.textContent('.exp strong');
      if ((good && !label.startsWith('정답이에요')) || (!good && !label.startsWith('틀렸어요'))) { check(false, `채점 오류 ${k + 1}번`); }
      const green = await page.$$eval('.opt.ok span', els => els.map(e => e.textContent));
      if (JSON.stringify(green.sort()) !== JSON.stringify(r.rightTexts.slice().sort())) check(false, `초록 표시 불일치 ${k + 1}번`);
      await page.click('[data-act=next]');
    }
    const score = await page.textContent('.score');
    check(score.trim() === `${30 - wrongPlanned} / 30`, `결과 점수 ${score.trim()} (예상 ${30 - wrongPlanned} / 30)`);
    const wrongItems = await page.$$eval('.wrong li', l => l.length);
    check(wrongItems === wrongPlanned, `틀린 문제 목록 ${wrongItems}개`);
    await page.screenshot({ path: SHOT + '/m375_result.png', fullPage: false });
    await page.click('[data-act=retry]');
    const st = (await page.textContent('#stCount')).trim();
    check(st === `1 / ${wrongPlanned} · 정답 0`, `틀린 문제만 다시: ${st}`);
    // 섞어서 다시: 30문제 모두 정답 표시와 해설 일치
    await page.click('[data-act=next]').catch(() => {});
    await page.goto(PAGE);
    for (let k = 0; k < 30; k++) { await answer(page, true); await page.click('[data-act=next]'); }
    await page.click('[data-act=shuffle]');
    let moved = 0, okAll = true;
    for (let k = 0; k < 30; k++) {
      const r = await answer(page, true);
      const orig = r.src; if (!orig) { okAll = false; break; }
      if (JSON.stringify(r.opts) !== JSON.stringify(orig.c)) moved++;
      const label = await page.textContent('.exp strong');
      const exp = await page.textContent('.exp');
      const green = await page.$$eval('.opt.ok span', els => els.map(e => e.textContent));
      if (!label.startsWith('정답이에요') || !exp.includes(orig.e.replace(/ → 풀이자료 .+$/, '')) || (await page.textContent('.where')).replace(/\s/g,'') !== ('풀이자료PDF에서찾기' + orig.e.split(' → 풀이자료 ')[1].split(' · ')[1] + orig.e.split(' → 풀이자료 ')[1].split(' · ')[0]).replace(/\s/g,'') || JSON.stringify(green.sort()) !== JSON.stringify(r.rightTexts.slice().sort())) okAll = false;
      // 정답 번호 표시가 초록 보기 번호와 같은지
      const nums = label.replace(/.*정답 /, '').trim();
      const greenIdx = await page.$$eval('.opt.ok', els => els.map(e => '①②③④'[+e.dataset.opt]).join(' '));
      if (nums !== greenIdx) okAll = false;
      await page.click('[data-act=next]');
    }
    check(okAll, '섞은 뒤 30문제 모두 정답 표시·해설·정답 번호 일치');
    check(moved >= 20, `보기 순서가 바뀐 문제 ${moved}/30`);
    check(errs.length === 0, '페이지 오류 없음 ' + errs.join(' | '));
    // 가로 넘침
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(over <= 0, `375px 가로 넘침 ${over}px`);
    await page.goto(PAGE);
    await page.screenshot({ path: SHOT + '/m375_first.png', fullPage: true });
    await page.close();
  }
  // 2) sample 사용 가능: 프롬프트와 AI 문제 시작
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(mock({ sample: 'ok', canEdit: true }));
    await page.goto(PAGE);
    await page.evaluate(async ([b, k]) => { await window.__db.doc('quiz/bank').set({ items: k }); }, [base, bank]);
    await page.waitForTimeout(100);
    await page.click('#bNew');
    await page.waitForSelector('text=Claude가 만든');
    const p = await page.evaluate(() => window.__prompts[0]);
    check(p && p.prompt.includes('카보넨 방법') && p.prompt.includes('유산소 운동강도'), '프롬프트에 요점정리 포함');
    check(p && p.prompt.includes(base[0].q) && p.prompt.includes(bank[69].q), '프롬프트에 기존 문제(기본+추가) 포함');
    check(p && p.opts && p.opts.cache === false, 'cache:false');
    const st = (await page.textContent('#stCount')).trim();
    check(st === '1 / 10 · 정답 0', `AI 문제 10개로 시작 (잘못된 1개 제외): ${st}`);
    check(await page.isVisible('text=틀린 내용이 있을 수 있으니 교재로 확인'), 'AI 안내 문구');
    await page.waitForTimeout(100);
    const saved = await page.evaluate(() => (window.__docs['quiz/bank'].items || []).filter(x => x.ai).length);
    check(saved === 10, `편집 권한자: quiz/bank에 AI 문제 ${saved}개 추가`);
    check(await page.isVisible('#bEdit'), '편집 권한자에게 [문제 편집] 보임');
    // 편집: 빈 칸 저장 거부
    await page.click('#bEdit');
    await page.fill('.edq:nth-child(3) [data-f=q]', '');
    await page.click('[data-act=save]');
    const msg = await page.textContent('.msg');
    check(msg.includes('3번') && msg.includes('저장하지 않았어요'), '빈 칸 저장 거부: ' + msg);
    await page.fill('.edq:nth-child(3) [data-f=q]', '수정된 3번 문제');
    await page.click('[data-act=save]');
    await page.waitForTimeout(100);
    const after = await page.evaluate(() => window.__docs['quiz/questions'].items[2].q);
    check(after === '수정된 3번 문제', '편집 저장 반영');
    check(errs.length === 0, '페이지 오류 없음 ' + errs.join(' | '));
    await page.screenshot({ path: SHOT + '/m375_editor.png' });
    await page.close();
  }
  // 3) db 업데이트: 1번 풀기 전에는 바로 적용, 푸는 중에는 안내만
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    await page.addInitScript(mock({ sample: 'reject' }));
    await page.goto(PAGE);
    await page.waitForTimeout(50);
    const upd = base.map(x => ({ ...x })); upd[0] = { ...upd[0], q: '바뀐 1번 문제' };
    await page.evaluate(i => window.__db.doc('quiz/questions').set({ items: i }), upd);
    await page.waitForTimeout(50);
    check((await page.textContent('.q')).includes('바뀐 1번 문제'), '풀기 전: 업데이트 바로 적용');
    await page.click('.opt[data-opt="0"]');
    upd[0] = { ...upd[0], q: '또 바뀐 1번' };
    await page.evaluate(i => window.__db.doc('quiz/questions').set({ items: i }), upd);
    await page.waitForTimeout(50);
    check(await page.isVisible('text=문제가 업데이트됐어요'), '푸는 중: 업데이트 안내만 표시');
    check((await page.textContent('.q')).includes('바뀐 1번 문제'), '푸는 중: 현재 문제 유지');
    // sample 거절 → 무작위 10문제
    await page.evaluate(([k]) => window.__db.doc('quiz/bank').set({ items: k }), [bank]);
    await page.click('#bNew');
    await page.waitForSelector('text=무작위 10문제');
    let ok = true; const qs = new Set();
    for (let k = 0; k < 10; k++) {
      const r = await answer(page, true); qs.add(r.q);
      const label = await page.textContent('.exp strong');
      if (!r.src || !label.startsWith('정답이에요')) ok = false;
      await page.click('[data-act=next]');
    }
    check(ok && qs.size === 10, 'sample 거절 시 무작위 10문제, 보기 섞어도 채점 정확');
    await page.click('#bNew');
    await page.waitForSelector('text=무작위 10문제');
    const q2 = await page.$eval('.q', el => el.textContent.replace(/^\d+\.\s*/, ''));
    check(!qs.has(q2), '다음 [새 문제 만들기]는 이번 방문에 안 푼 문제');
    check(!(await page.isVisible('#bEdit')), '일반 방문자에게 [문제 편집] 숨김');
    await page.close();
  }
  // 4) PC·다크 모드 스크린샷
  {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, colorScheme: 'dark' });
    await page.goto(PAGE);
    await answer(page, false);
    await page.screenshot({ path: SHOT + '/pc_dark.png' });
    await page.close();
  }
  await browser.close();
  console.log(fails ? `\n${fails}개 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();

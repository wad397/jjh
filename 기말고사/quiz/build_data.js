// 문제 원본을 {sec, q, c:[4], a, e} 형식으로 바꾸고, 정답 위치를 0~3에 고르게 배치한다.
// a: 정답 1개면 숫자(0~3), 2개면 오름차순 배열 [i, j].
const fs = require('fs');
const path = require('path');
const { A, B, C } = require('./src_questions.js');


// 한눈정리.pdf의 쪽과 상자 코드
const PAGE = { A: 1, B: 2, C: 2, D: 3 };
const BY_SEC = {
  '심폐 · 트레이닝': ['B'], '심폐 · 심장': ['C1'], '심폐 · 과훈련': ['C2'], '심폐 · 혈관': ['C3'],
  '심폐 · 최대산소섭취량': ['C4'], '근체력 · 근섬유': ['D1'], '근체력 · 근비대': ['D2'],
  '근체력 · 수축': ['D3'], '근체력 · 근통증': ['D4'], '근체력 · 저항운동': ['D5'],
  '근체력 · 1RM': ['D6'], '근체력 · 가동범위·속도': ['D7'],
};
function refOf(src) {
  let codes = BY_SEC[src.sec];
  if (src.sec === '심폐 · 운동강도') {
    const t = src.q;
    codes = [];
    if (/MET|kcal/.test(t)) codes.push('A5');
    if (/분류|낮은 강도|\[연결\] 강도/.test(t)) codes.push('A6');
    if (/자각도|Borg|느낌/.test(t)) codes.push('A4');
    if (!codes.length && /카보넨|여유 심박수/.test(t)) codes.push('A3');
    if (/이유|항정|일회 박출량/.test(t)) codes.push('A1');
    if (!codes.length) codes.push('A2');
  }
  if (!codes) throw new Error('정리 위치 없음: ' + src.sec);
  return PAGE[codes[0][0]] + '쪽 ' + codes.join('·');
}

const PAIRS = [[0,1],[2,3],[0,2],[1,3],[0,3],[1,2]];
let pairIdx = 0, singleIdx = 0;

function place(src) {
  const need = src.R.length;
  if (src.R.length + src.W.length !== 4) throw new Error('보기 4개 아님: ' + src.q);
  const c = new Array(4);
  let a;
  if (need === 2) {
    const p = PAIRS[pairIdx++ % PAIRS.length];
    // 정답 순서도 번갈아 바꿔서 글 길이 같은 단서가 생기지 않게 한다
    const r = pairIdx % 2 ? src.R : [src.R[1], src.R[0]];
    c[p[0]] = r[0]; c[p[1]] = r[1];
    const rest = [0,1,2,3].filter(i => !p.includes(i));
    const w = pairIdx % 3 ? src.W : [src.W[1], src.W[0]];
    rest.forEach((i, k) => { c[i] = w[k]; });
    a = p.slice();
  } else if (need === 1) {
    const pos = [0, 2, 1, 3][singleIdx % 4]; singleIdx++;
    c[pos] = src.R[0];
    const rest = [0,1,2,3].filter(i => i !== pos);
    rest.forEach((i, k) => { c[i] = src.W[k]; });
    a = pos;
  } else throw new Error('정답 개수 오류: ' + src.q);
  for (const s of [src.q, src.e, ...c]) if (/\*\*/.test(s)) throw new Error('마크다운 기호: ' + src.q);
  const r = refOf(src);
  return { sec: src.sec, q: src.q, c, a, e: src.e + ' → 정리 ' + r };
}

const questions = A.map(place);
const bank = [...B.map(place), ...C.map(place)];
if (questions.length !== 30 || bank.length !== 70) throw new Error(`개수 오류 ${questions.length}/${bank.length}`);
const all = [...questions, ...bank];
const keys = new Set(all.map(x => x.q));
if (keys.size !== all.length) throw new Error('중복 문제');

// 정답 위치 분포
const dist = [0,0,0,0];
all.forEach(x => (Array.isArray(x.a) ? x.a : [x.a]).forEach(i => dist[i]++));

const out = path.join(__dirname, 'data');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'questions.json'), JSON.stringify(questions, null, 1));
fs.writeFileSync(path.join(out, 'bank.json'), JSON.stringify(bank, null, 1));

// 마크다운
const N = ['①','②','③','④'];
const ans = x => (Array.isArray(x.a) ? x.a : [x.a]).map(i => N[i]).join('');
function block(list, start) {
  return list.map((x, k) => `**${start + k}.** ${x.q}\n\n${x.c.map((s, i) => `${N[i]} ${s}`).join('  \n')}\n`).join('\n');
}
function table(list, start) {
  return '| 번호 | 정답 | 해설 |\n|---|---|---|\n' +
    list.map((x, k) => `| ${start + k} | ${ans(x)} | ${x.e.replace(/\|/g, '/')} |`).join('\n') + '\n';
}
const B2 = bank.slice(0, 30), C2 = bank.slice(30);
const md = `# 기말고사 객관식 문제 (100문제)

근거: 기말고사_요점정리.md. 시험 제외: 바른 걸음, 단백질·영양.
해설 끝의 "정리 2쪽 C1"은 기말고사_한눈정리.pdf의 쪽과 상자 코드다.
1~60번은 시험과 같은 형식(보기 4개 중 정답 2개), 61~100번은 형식을 섞은 정답 1개 문제다.
정답 위치 분포(①②③④): ${dist.join(' / ')}

## 기본 30문제 (정답 2개)

${block(questions, 1)}
### 정답·해설 (1~30)

${table(questions, 1)}
## 추가 30문제 (정답 2개)

${block(B2, 31)}
### 정답·해설 (31~60)

${table(B2, 31)}
## 추가 40문제 (형식 혼합, 정답 1개)

${block(C2, 61)}
### 정답·해설 (61~100)

${table(C2, 61)}`;
fs.writeFileSync(path.join(__dirname, '..', '기말고사_객관식문제.md'), md);
console.log('questions', questions.length, 'bank', bank.length, 'dist', dist.join(','));
const fmt = {}; C.forEach(x => { const m = x.q.match(/^\[(.+?)\]/); fmt[m[1]] = (fmt[m[1]] || 0) + 1; });
console.log(fmt);

// index.src.html에 기본 30문제와 요점정리를 넣어 index.html을 만든다.
const fs = require('fs'), path = require('path');
const j = v => JSON.stringify(v).replace(/</g, '\\u003c');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/questions.json'), 'utf8'));
const notes = fs.readFileSync(path.join(__dirname, '../기말고사_요점정리.md'), 'utf8');
let html = fs.readFileSync(path.join(__dirname, 'index.src.html'), 'utf8');
const bank = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/bank.json'), 'utf8'));
const refs = {};
for (const x of [...base, ...bank]) { const m = / → 풀이자료 (.+)$/.exec(x.e); if (!m) throw new Error('정리 위치 없음: ' + x.q); refs[x.q] = m[1]; }
html = html.replace('__BASE__', () => j(base)).replace('__NOTES__', () => j(notes)).replace('__REFS__', () => j(refs));
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
const m = html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/);
fs.writeFileSync('/tmp/claude-0/s/671623654392/scratchpad/page_script.js', m[1]);
console.log('index.html', html.length, 'bytes');

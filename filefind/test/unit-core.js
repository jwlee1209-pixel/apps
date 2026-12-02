// 찾기 엔진 단위 시험: node test/unit-core.js
const assert = require('assert');
const { execSync } = require('child_process');
const load = require('./load');
const E = load({ Blob });
let fails = 0, n = 0;
const t = async (name, fn) => { n++; try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const J = x => JSON.parse(JSON.stringify(x));
const eq = (a, b, msg) => assert.deepStrictEqual(J(a), J(b), msg);
const enc = (s, to) => execSync(`iconv -f UTF-8 -t ${to}`, { input: s });
const M = (text, o = {}) => E.buildMatcher({ text, mode: 'phrase', ...o });
const scan = (text, q, o = {}) => E.scanText(text, M(q, o));

(async () => {
  console.log('확장자·인코딩');
  await t('확장자', () => {
    eq(['a.R', 'b.Rmd', '.Rhistory', 'Makefile', 'x.', 'a.tar.gz', 'Q.SQL'].map(E.extOf), ['r', 'rmd', 'rhistory', '', '', 'gz', 'sql']);
  });
  await t('UTF-8 / BOM', () => {
    let v = E.decodeBytes(new Uint8Array(Buffer.from('고객 read_csv', 'utf8')));
    eq([v.text, v.enc], ['고객 read_csv', 'UTF-8']);
    v = E.decodeBytes(new Uint8Array(Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from('SELECT 1', 'utf8')])));
    eq([v.text, v.enc], ['SELECT 1', 'UTF-8 BOM']);
  });
  await t('UTF-16 (BOM 있음·없음·BE)', () => {
    let v = E.decodeBytes(new Uint8Array(Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from('SELECT 고객\r\n', 'utf16le')])));
    eq([v.text, v.enc], ['SELECT 고객\r\n', 'UTF-16']);
    v = E.decodeBytes(new Uint8Array(Buffer.from('SELECT * FROM t\r\n'.repeat(10), 'utf16le')));
    eq([v.text.slice(0, 15), v.enc], ['SELECT * FROM t', 'UTF-16']);
    const le = Buffer.from('ab 고객', 'utf16le'), be = Buffer.alloc(le.length);
    for (let i = 0; i < le.length; i += 2) { be[i] = le[i + 1]; be[i + 1] = le[i]; }
    v = E.decodeBytes(new Uint8Array(Buffer.concat([Buffer.from([0xFE, 0xFF]), be])));
    eq([v.text, v.enc], ['ab 고객', 'UTF-16BE']);
  });
  await t('EUC-KR(CP949)·Shift_JIS', () => {
    // (Node 의 EUC-KR 풀이는 CP949 확장 글자(똠 따위)를 모른다 — 그런 글자는 브라우저 시험(e2e)에서 본다)
    let v = E.decodeBytes(new Uint8Array(enc('# 고객 명단 정리\nx <- 1\n', 'CP949')));
    eq([v.text, v.enc], ['# 고객 명단 정리\nx <- 1\n', 'EUC-KR']);
    v = E.decodeBytes(new Uint8Array(enc('テスト', 'SHIFT_JIS')), 'shift_jis');
    eq([v.text, v.enc], ['テスト', 'Shift_JIS']);
  });
  await t('바이너리', () => {
    const png = new Uint8Array(4096); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    for (let i = 8; i < png.length; i++) png[i] = (i * 37) & 0xFF;
    assert.strictEqual(E.decodeBytes(png).binary, true);
    const ctl = new Uint8Array(1000).map((_, i) => i % 3 ? 65 : 2);
    assert.strictEqual(E.decodeBytes(ctl).binary, true);
    assert.strictEqual(E.decodeBytes(new Uint8Array(0)).text, '');
  });
  await t('자연스러운 정렬', () => eq(['파일10', 'b', '파일2', 'A', 'a10', 'a9'].sort(E.natCmp), ['파일2', '파일10', 'A', 'a9', 'a10', 'b']));

  console.log('찾을 문자열');
  await t('대소문자', () => {
    assert.strictEqual(scan('x = READ_CSV(a)', 'read_csv').count, 1);
    assert.strictEqual(scan('SELECT 1', 'Select', { cs: true }).count, 0);
    assert.strictEqual(scan('SELECT 1', 'SELECT', { cs: true }).count, 1);
  });
  await t('단어 단위(한글 포함)', () => {
    assert.strictEqual(scan('read_csv(x); read(x)', 'read', { word: true }).count, 1);
    assert.strictEqual(scan('고객이 많다', '고객', { word: true }).count, 0);
    assert.strictEqual(scan('고객 명단, (고객)', '고객', { word: true }).count, 2);
    assert.strictEqual(scan('read.csv(x)', 'read.csv', { word: true }).count, 1);
  });
  await t('글자 그대로(특수 문자)', () => {
    assert.strictEqual(scan('axb a.b', 'a.b').count, 1);
    assert.strictEqual(scan('df$x[1] (df) c++ a|b', '$x[1]').count, 1);
    assert.strictEqual(scan('c++ (df) a|b ^x', 'c++').count, 1);
    assert.strictEqual(scan('c++ (df) a|b ^x', '(df)').count, 1);
    assert.strictEqual(scan('c++ (df) a|b ^x', 'a|b').count, 1);
    assert.strictEqual(scan('path/to/x \\d', '\\d').count, 1);
    assert.strictEqual(scan('path/to/x', 'to/x').count, 1);
  });
  await t('정규식', () => {
    assert.strictEqual(scan('read.csv(a)\nread_csv(b)\nreadcsv', 'read[._]csv', { regex: true }).count, 2);
    assert.strictEqual(scan('library(dplyr)\n  library(x)', '^library\\(', { regex: true }).count, 1);
    assert.strictEqual(scan('a-b', 'a\\-b', { regex: true }).count, 1);       // u 없이만 되는 옛 문법
    const bad = M('read(', { regex: true });
    assert.ok(bad.error && bad.error.startsWith('정규식이 올바르지 않습니다'), bad.error);
    assert.strictEqual(scan('aaa b aa', 'a*', { regex: true }).count, 2);     // 빈 맞춤은 세지 않음
    assert.strictEqual(scan('xyz', '(?=y)', { regex: true }).count, 0);
  });
  await t('낱말 나누기·따옴표·빼기', () => {
    const m = E.buildMatcher({ text: '"left join" orders -test', mode: 'all' });
    eq(m.terms.map(x => [x.s, x.neg]), [['left join', false], ['orders', false], ['test', true]]);
    assert.ok(E.buildMatcher({ text: '-x', mode: 'all' }).error);
    assert.ok(E.buildMatcher({ text: '   ', mode: 'phrase' }).empty);
    assert.ok(E.buildMatcher({ text: '', mode: 'any' }).empty);
    eq(E.buildMatcher({ text: ' a  b ', mode: 'phrase' }).terms.map(x => x.s), [' a  b ']);
  });
  await t('모두·하나라도·빼기 판정(이름과 내용)', () => {
    const all = E.buildMatcher({ text: 'alpha beta', mode: 'all' }), any = E.buildMatcher({ text: 'alpha beta', mode: 'any' });
    const st = E.scanText('alpha only', all);
    assert.strictEqual(E.judge(all, null, st.hit), false);
    assert.strictEqual(E.judge(all, E.scanName('beta.R', all).hit, st.hit), true);
    assert.strictEqual(E.judge(any, null, E.scanText('alpha only', any).hit), true);
    const neg = E.buildMatcher({ text: 'alpha -beta', mode: 'all' });
    assert.strictEqual(E.judge(neg, null, E.scanText('alpha beta', neg).hit), false);
    assert.strictEqual(E.judge(neg, null, E.scanText('alpha gamma', neg).hit), true);
    assert.strictEqual(E.judge(neg, E.scanName('beta_alpha.txt', neg).hit, E.scanText('alpha', neg).hit), false);
    eq(E.scanName('load_data.R', M('DATA')).r, [[5, 9]]);
  });

  console.log('찾은 줄');
  const text = 'line1\r\nfoo bar\r\nbaz foo foo\nlast';
  await t('줄 번호·강조 구간(CRLF)', () => {
    const st = scan(text, 'foo');
    assert.strictEqual(st.count, 3);
    const b = E.buildRows(text, st.pos, 0, 200);
    eq(b.rows.map(r => [r.n, r.t, r.r, r.g]), [[2, 'foo bar', [[0, 3]], false], [3, 'baz foo foo', [[4, 7], [8, 11]], false]]);
    assert.strictEqual(b.lines, 4);
  });
  await t('앞뒤 줄·떨어짐 표시', () => {
    const b = E.buildRows(text, scan(text, 'foo').pos, 1, 200);
    eq(b.rows.map(r => [r.n, !!r.r]), [[1, false], [2, true], [3, true], [4, false]]);
    const lines = Array.from({ length: 20 }, (_, i) => i === 1 || i === 9 ? 'hit ' + i : 'x' + i).join('\n');
    const c = E.buildRows(lines, scan(lines, 'hit').pos, 0, 200);
    eq(c.rows.map(r => [r.n, r.g]), [[2, false], [10, true]]);
    const d = E.buildRows(lines, scan(lines, 'hit').pos, 2, 200);
    eq(d.rows.map(r => r.n), [1, 2, 3, 4, 8, 9, 10, 11, 12]);
    assert.strictEqual(d.rows[4].g, true);
  });
  await t('긴 줄은 찾은 곳 둘레만', () => {
    const long = 'x'.repeat(1000) + 'needle' + 'y'.repeat(1000);
    const r = E.buildRows(long, scan(long, 'needle').pos, 0, 200).rows[0];
    eq([r.t.length, r.a, r.b, r.r], [240, true, true, [[30, 36]]]);
    assert.strictEqual(r.t.slice(30, 36), 'needle');
    const start = 'needle ' + 'z'.repeat(500);
    const r2 = E.buildRows(start, scan(start, 'needle').pos, 0, 200).rows[0];
    eq([r2.a, r2.b, r2.r], [false, true, [[0, 6]]]);
  });
  await t('찾은 줄이 많으면 200줄까지(나머지는 수)', () => {
    const big = Array.from({ length: 500 }, (_, i) => 'row ' + i + ' hit').join('\n');
    const st = scan(big, 'hit');
    const b = E.buildRows(big, st.pos, 0, 200);
    eq([st.count, b.rows.length, b.more], [500, 200, 300]);
  });
  await t('여러 줄에 걸친 정규식은 첫 줄에', () => {
    const s = 'a\nfoo\n  bar\nz';
    const st = scan(s, 'foo\\s+bar', { regex: true });
    const b = E.buildRows(s, st.pos, 0, 200);
    eq(b.rows.map(r => [r.n, r.t, r.r]), [[2, 'foo', [[0, 3]]]]);
  });

  console.log('파일 읽어 찾기');
  const job = (id, bytes, name = 'f' + id + '.R') => ({ id, key: 'k' + id + '|' + bytes.length, name, file: new Blob([bytes]) });
  const opt = { scope: 'both', ctx: 0, maxRows: 200, fallback: 'euc-kr' };
  await t('찾기·이름만 맞음·안 맞음·바이너리', async () => {
    const mm = M('read_csv');
    let r = await E.searchOne(job(1, Buffer.from('x <- read_csv("a")')), mm, opt);
    eq([r.ok, r.count, r.enc, r.rows[0].n], [true, 1, 'UTF-8', 1]);
    r = await E.searchOne(job(2, Buffer.from('nothing'), 'read_csv_notes.txt'), mm, opt);
    eq([r.ok, r.count, r.nr], [true, 0, [[0, 8]]]);
    r = await E.searchOne(job(3, Buffer.from('nothing'), 'read_csv_notes.txt'), mm, { ...opt, scope: 'content' });
    eq([r.ok, r.enc], [undefined, 'UTF-8']);
    const bin = Buffer.alloc(100000); bin.write('read_csv', 50000);
    r = await E.searchOne(job(4, bin), mm, opt);
    assert.strictEqual(r.skip, 'binary');
    r = await E.searchOne(job(5, enc('# 고객\nread_csv(x)\n', 'CP949')), M('고객'), opt);
    eq([r.ok, r.enc, r.rows[0].t], [true, 'EUC-KR', '# 고객']);
  });
  await t('바뀐 파일(NotReadableError)은 stale', async () => {
    const bad = { id: 9, key: 'bad', name: 'x.R', file: { size: 10, arrayBuffer: () => Promise.reject(Object.assign(new Error('changed'), { name: 'NotReadableError' })) } };
    const r = await E.searchOne(bad, M('x'), opt);
    assert.strictEqual(r.skip, 'stale');
  });
  await t('읽은 글 기억(같은 열쇠는 다시 안 읽음)', async () => {
    let reads = 0;
    const b = new Blob([Buffer.from('abc read_csv')]);
    const f = { size: b.size, slice: (...a) => b.slice(...a), arrayBuffer: () => { reads++; return b.arrayBuffer(); } };
    const j = { id: 1, key: 'cachekey|12|1', name: 'c.R', file: f };
    await E.readText(j, 'euc-kr'); await E.readText(j, 'euc-kr');
    assert.strictEqual(reads, 1);
    E.cacheClear();
    await E.readText(j, 'euc-kr');
    assert.strictEqual(reads, 2);
  });
  await t('여러 일감·그만두기', async () => {
    const jobs = Array.from({ length: 120 }, (_, i) => job(100 + i, Buffer.from(i % 2 ? 'read_csv' : 'none')));
    let got = [];
    await E.runJobs(jobs, M('read_csv'), opt, () => true, items => { got = got.concat(items); });
    eq([got.length, got.filter(r => r.ok).length], [120, 60]);
    let live = true; got = [];
    await E.runJobs(jobs, M('read_csv'), opt, () => live, items => { got = got.concat(items); live = false; });
    assert.ok(got.length < 120, '그만둔 뒤에도 계속함: ' + got.length);
  });

  console.log(fails ? `실패 ${fails} / ${n}` : `모두 통과 ${n}`);
  process.exit(fails ? 1 : 0);
})();

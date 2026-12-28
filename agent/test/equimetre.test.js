'use strict';
// 이퀴미터 조교 분석: 옛 엑셀(.xls) 읽기 · K-NICKS 표 · 리포트 값 계산(V200·보빈도) · 측정 모음 · 텔레그램 → 분석 → Word 보고서
// 말 이름·마번·측정값·기준값은 모두 지어낸 것(주인의 실제 자료·연구 기준값이 아님)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { tempHome, serve, CHROME } = require('./helpers');
const { fakeTelegram, fakeClaude, until } = require('./fakes');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const FX = require('./fixtures/knicks-fake');
const XLS = fs.readFileSync(path.join(__dirname, 'fixtures', 'knicks-fake.xls'));

// ── 시험용 Word 파일 글 꺼내기(docx = zip)
function docxText(buf) {
  let p = buf.length - 22;
  while (p > 0 && buf.readUInt32LE(p) !== 0x06054b50) p--;
  const n = buf.readUInt16LE(p + 10);
  let q = buf.readUInt32LE(p + 16);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(q + 10), csize = buf.readUInt32LE(q + 20), nl = buf.readUInt16LE(q + 28), xl = buf.readUInt16LE(q + 30), cl = buf.readUInt16LE(q + 32), off = buf.readUInt32LE(q + 42);
    const name = buf.toString('utf8', q + 46, q + 46 + nl);
    if (name === 'word/document.xml') {
      const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28);
      const data = buf.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
      const xml = (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
      return xml.replace(/<w:tab\/>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    }
    q += 46 + nl + xl + cl;
  }
  return '';
}

// ── 가짜 이퀴미터 리포트 값(Claude 가 리포트에서 옮긴 모양)
const S = (o = {}) => ({ work_dist: '3,512', work_dur: '05:02.00', work_spd: '41.9', work_hr: '194', max_speed: '57.9', max_hr: '216', best_200: '00:12.61', best_600: '00:38.40', to55: '01:52.00', hr15: '', sf_vmax: '2.20', sl_vmax: '7.31', ...o });
const COL = (label, time, speed, hr, sl, sf, after = false) => ({ label, time: String(time), speed: String(speed), hr: String(hr), sl: String(sl), sf: String(sf), after_end: after });
const BREEZE = [COL('(31 m)', 2.6, 42.9, 194, 5.9, 2.01), COL('', 16.8, 42.9, 195, 5.95, 2.0), COL('', 15.6, 46.2, 199, 6.2, 2.07), COL('', 14.4, 50.0, 205, 6.6, 2.1), COL('', 13.2, 54.5, 209, 7.0, 2.16),
  COL('', 12.7, 56.7, 211, 7.2, 2.19), COL('', 12.6, 57.1, 212, 7.25, 2.19), COL('', 13.0, 55.4, 213, 7.15, 2.15), COL('', 13.8, 52.2, 213, 6.9, 2.1), COL('', 14.6, 49.3, 212, 6.75, 2.03),
  COL('', 16.4, 43.9, 211, 6.3, 1.94), COL('', 17.2, 41.9, 209, 6.0, 1.94, true), COL('', 21.0, 34.3, 198, 5.4, 1.76, true)];
const GALLOP = [COL('(12 m)', 1.1, 39.3, 186, 5.5, 1.98), COL('', 16.0, 45.0, 196, 6.1, 2.05), COL('', 15.2, 47.4, 199, 6.3, 2.09), COL('', 15.0, 48.0, 201, 6.35, 2.1), COL('', 15.6, 46.2, 200, 6.2, 2.07),
  COL('', 17.9, 40.2, 196, 5.7, 1.96), COL('', 19.5, 36.9, 190, 5.3, 1.93, true), COL('', 24.0, 30.0, 175, 4.6, 1.8, true)];
const REPORTS = {
  'g_1130.pdf': { horse: '가온마루(GAON MARU)', datetime: '2026-11-30 07:20', track: '', summary: S(), sectionals: BREEZE, notes: '',
    history: [{ datetime: '2026-11-30 07:20', track: '- / - / -', ...S() }, { datetime: '2026-11-29 06:40', track: '', ...S({ max_speed: '48.0', best_600: '00:46.10', best_200: '00:15.02', to55: '00:41.00', work_hr: '190', sf_vmax: '2.10', sl_vmax: '6.35' }) },
      { datetime: '2026-11-15 06:10', track: '', ...S({ max_speed: '40.1', best_600: '00:55.00', best_200: '00:18.00', to55: '00:30.00', work_hr: '172', sf_vmax: '1.98', sl_vmax: '5.60' }) }] },
  'g_1129.pdf': { horse: '가온마루(GAON MARU)', datetime: '2026-11-29 06:40', summary: S({ max_speed: '48.0', best_600: '00:46.10', best_200: '00:15.02', to55: '00:41.00', work_hr: '190', sf_vmax: '2.10', sl_vmax: '6.35' }), sectionals: GALLOP, history: [] },
  'old_1.pdf': { horse: '다온빛', datetime: '11-20-2026 07:00', summary: S({ max_speed: '58.6', best_600: '00:37.90', best_200: '00:12.30', to55: '01:40.00', hr15: '35% - 80 bpm' }), sectionals: [], history: [] },
  'old_2.pdf': { horse: '나래솔(NARAE SOL)', datetime: '2026-11-21 07:05', summary: S({ max_speed: '56.0', best_600: '00:39.20', best_200: '00:12.90', to55: '02:40.00' }), sectionals: [], history: [] },
  'old_3.pdf': { horse: '라온숲', datetime: '2026-11-22 07:10', summary: S({ max_speed: '50.2', best_600: '00:44.00' }), sectionals: [],
    history: [{ datetime: '2026-11-22 07:10', ...S({ max_speed: '50.2', best_600: '00:44.00' }) }, { datetime: '2026-11-08 07:10', ...S({ max_speed: '57.0', best_600: '00:38.80' }) }] },
};
const extractStep = body => {   // 도구 강제든 자동 선택이든 equimetre_data 도구를 준 리포트 읽기 요청이면 값을 돌려줌
  if (!(body.tools || []).some(t => t.name === 'equimetre_data') || (body.tool_choice && body.tool_choice.name !== 'equimetre_data')) return { status: 500, json: { type: 'error', error: { type: 'api_error', message: '리포트 읽기 요청이 아님' } } };
  const prompt = body.messages[0].content[1].text;
  const f = Object.keys(REPORTS).find(k => prompt.includes(`파일 이름: ${k}`) || prompt.includes(`_${k})`));
  return { id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'tu_x' + Math.random().toString(36).slice(2, 6), name: 'equimetre_data', input: REPORTS[f] || {} }], usage: { input_tokens: 3000, output_tokens: 900 } };
};

// ── 가짜 말혈통정보(개별말정보 탭): 마주·생산자·기수 이름은 보고서에 나오면 안 됨
const OWNER_NM = '김마주', BREEDER_NM = '이생산', JOCKEY_NM = '홍기수', TRAINER_NM = '가조교';
const th = a => `<tr>${a.map(x => `<th>${x}</th>`).join('')}</tr>`, td = a => `<tr>${a.map(x => `<td>${x}</td>`).join('')}</tr>`;
const SB = {
  s_majuck: `<table><tr><th>마명</th><td>가온마루(GAON MARU)</td><th>마번</th><td>0099001</td></tr><tr><th>출생일</th><td>2024-03-15</td><th>성별</th><td>수</td></tr>
    <tr><th>털색</th><td>갈색</td><th>생산국</th><td>한국</td></tr><tr><th>부마명</th><td>가짜부마</td><th>모마명</th><td>가짜모마</td></tr><tr><th>경주성적</th><td>3전 1승</td><th>군(등급)</th><td>국6</td></tr>
    <tr><th>소유자</th><td>${OWNER_NM}</td><th>생산자</th><td>${BREEDER_NM}</td></tr></table>`,
  s_race_result: `<table>${th(['경주일', '경주', '경주명', '거리', '군', '번호', '순위', '도착차', '출전 두수', '주로상태', '기록', 'S1F기록', 'G3F기록', 'G1F기록', '수득상금', '부담중량', '마체중', '기수', '조교사', '소유자', '공원'])}
    ${td(['26-11-15', '3', '일반', '1200', '국6', '5', '1', '3', '10', '건조', '1:13.2', '14.1', '37.8', '12.9', '1,000', '54', '462', JOCKEY_NM, TRAINER_NM, OWNER_NM, '부경'])}
    ${td(['26-10-20', '2', '일반', '1000', '국6', '2', '4', '1', '9', '다습', '1:01.5', '13.8', '37.2', '13.0', '0', '54', '458', JOCKEY_NM, TRAINER_NM, OWNER_NM, '부경'])}</table>`,
  s_training_list: `<table>${th(['훈련일자', '훈련시작', '훈련종료', '시간', '기승자', '출전구분', '조교사', '수영훈련'])}${td(['2026-11-28', '06:10', '06:40', '30', '관리사', '', TRAINER_NM, ''])}${td(['2026-11-27', '06:00', '06:25', '25', '기수', '', TRAINER_NM, ''])}</table>`,
  s_clinic_list: `<table>${th(['진료일자', '질병명', '진료병원', '진료장소'])}${td(['2026-10-02', '좌전지 찰과상', '동물병원', '마방'])}</table>`,
  s_training_test: `<table>${th(['검사일', '구분', '경주', '번호', '순위', '기록', '합격여부', '부담중량', '마체중', '주로습도', '기수', '조교사', '훈련검사사유'])}${td(['2026-09-20', '출발검사', '', '', '', '', '합격', '', '', '', JOCKEY_NM, TRAINER_NM, '신마'])}</table>`,
  s_tame_list: '<p>해당 내용이 없습니다</p>',
  s_po_change: `<table>${th(['소재지', '입사일', '퇴사일', '입사사유', '퇴사사유', '소재지 세부명', '소유자(입사일기준)'])}${td([`${TRAINER_NM}(3조)`, '2026-07-01', '', '입사', '', '', OWNER_NM])}</table>`,
  s_bv_list: `<table>${th(['기준년월', '구분', '단거리', '정확도', '중장거리', '정확도', '전체', '정확도'])}${td(['2026.10', '주파기록', '1.2', '0.4', '0.8', '0.4', '1.0', '0.4'])}</table>`,
  s_blood_table: `<table>${th(['1대', '2대', '3대', '4대'])}${td(['가짜부마', '부마의부', '', ''])}</table><table>${th(['1대', '2대', '3대', '4대'])}${td(['가짜모마', '가짜외조부(USA)', '', ''])}</table><p>형제마</p><p>가짜형제(3전 1승)</p>`,
  s_rc_program_I: `<table>${th(['경주일자', '요일', '경주번호', '출전번호', '경주명', '경주거리', '군', '출발시간', '경마공원', '결과'])}${td(['2099-12-20', '토', '5', '3', '일반', '1400', '국5', '14:00', '부경', ''])}</table>`,
};
const sbHits = [];
let tg, cl, sb, app, base;
const api = (p, body) => fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'x-token': app.server.token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());

test.before(async () => {
  tg = await fakeTelegram();
  cl = await fakeClaude();
  sb = await serve((req, res) => {
    const u = new URL(req.url, 'http://x');
    sbHits.push(u.pathname + u.search);
    if (/s_hr_profile(_all)?\.jsp$/.test(u.pathname)) { res.writeHead(302, { location: '/memb/login.do?r=1' }); return res.end(); }
    const jsp = (u.pathname.match(/\/(s_\w+)\.jsp$/) || [])[1];
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    if (u.pathname.startsWith('/memb/')) return res.end('<!doctype html><title>로그인</title><form>아이디 <input name=id></form>');
    const inner = u.searchParams.get('mabun') === '0099001' && SB[jsp] ? SB[jsp] : '<p>해당 내용이 없습니다</p>';
    res.end(`<!doctype html><html><head><meta charset=utf-8><title>말혈통정보</title></head><body><div id=menu>메뉴</div><div id=contents>${inner}</div></body></html>`);
  });
  config.update({ port: 0, endpoints: { anthropic: cl.url, telegram: tg.url, studbook: sb.url, studbookPaceMs: 5 } });
  const secrets = require('../src/secrets');
  await secrets.load();
  await secrets.set({ anthropicKey: 'sk-ant-test', telegramToken: 'TESTTOKEN' });
  config.update({ telegram: { ownerChatId: 5551, ownerName: '길동' } });
  app = await require('../src/main').main();
  base = `http://127.0.0.1:${app.server.port}`;
});
test.after(async () => {
  await require('../src/tools/browser').shutdown(true);
  await app.stopAll();
  for (const s of [tg, cl, sb]) { s.srv.closeAllConnections(); s.srv.close(); }
});

// ───────────────────────── 옛 엑셀·표 읽기
test('옛 엑셀(.xls): LibreOffice 로 만든 파일을 칸마다 그대로 읽음(SST 가 CONTINUE 로 나뉜 것 포함)', () => {
  const { readXls, cfbStream } = require('../src/tools/xls');
  const wb = cfbStream(XLS);
  let p = 0, cont = 0;
  while (p + 4 <= wb.length) { if (wb.readUInt16LE(p) === 0x3c) cont++; p += 4 + wb.readUInt16LE(p + 2); }
  assert.ok(cont >= 1, 'CONTINUE 레코드가 있어야 함');
  const got = readXls(XLS)[0].rows, want = FX.rows();
  const norm = s => (/^-?[0-9.]+$/.test(s) && !/^0\d/.test(s) ? String(+s) : s);
  assert.equal(got.length, want.length);
  for (let i = 0; i < want.length; i++) for (let j = 0; j < want[0].length; j++) assert.equal((got[i] || [])[j] ?? '', norm(want[i][j]), `${i}행 ${j}열`);
});

test('옛 엑셀: 문자열이 CONTINUE 경계에서 한 글자 1바이트 → 2바이트로 바뀌어도 이어 읽음', () => {
  const { readSST } = require('../src/tools/xls');
  // 첫 레코드: [전체 2, 고유 2] + 문자열1(6글자, 1바이트) 앞 3글자 'abc' / CONTINUE: 옵션 1(2바이트) + '가나다' + 문자열2(2글자 1바이트 'xy')
  const r1 = Buffer.concat([Buffer.from([2, 0, 0, 0, 2, 0, 0, 0]), Buffer.from([6, 0, 0]), Buffer.from('abc', 'latin1')]);
  const r2 = Buffer.concat([Buffer.from([1]), Buffer.from('가나다', 'utf16le'), Buffer.from([2, 0, 0]), Buffer.from('xy', 'latin1')]);
  assert.deepEqual(readSST(Buffer.concat([r1, r2]), [r1.length]), ['abc가나다', 'xy']);
});

test('표 읽기: .xls·.xlsx·CSV·HTML 표를 내용으로 가려 읽음', () => {
  const { readTable } = require('../src/tools/xlsx');
  assert.equal(readTable(XLS, '아무이름.xlsx')[0].rows[6][18], '가온마루');
  const small = readTable(fs.readFileSync(path.join(__dirname, 'fixtures', 'knicks-fake-small.xlsx')), 'k.xls')[0].rows;
  assert.deepEqual(small[1], ['0099101', '132.5', '0.81', 'GG', '나래빛', '서울경마공원', '46310']);
  assert.deepEqual(small[3], ['0099103', '', '0.5', '', '라희숲(외)', '서울경마공원', '46327']);
  assert.deepEqual(readTable(Buffer.from('a,b\n1,2\n'), 'x.csv')[0].rows, [['a', 'b'], ['1', '2']]);
  assert.deepEqual(readTable(Buffer.from('<table><tr><th>HR_NO</th><th>BV_S</th></tr><tr><td>0099001</td><td>1&amp;2</td></tr></table>'), 'x.xls')[0].rows, [['HR_NO', 'BV_S'], ['0099001', '1&2']]);
});

// ───────────────────────── K-NICKS
test('K-NICKS 표: 열 이름 맞추기·엑셀 날짜·휴양마·순위, 치사 후보 SNP 열은 저장하지 않음', () => {
  const kn = require('../src/tools/knicks');
  assert.ok(kn.looksLike(XLS, 'k.xls'));
  assert.ok(!kn.looksLike(Buffer.from('이름,값\n가,1\n'), 'x.csv'));
  const t = kn.load(XLS, 'k.xls');
  assert.equal(t.n, 600);
  assert.equal(t.asOf, '2026-11-01');                 // 46327 = 2026-11-01
  const r = kn.find({ name: '가온마루' });
  assert.equal(r.hrNo, '0099001');
  assert.equal(r.mstn, 'AG');
  assert.equal(r.bv_s, 151.25);
  assert.equal(r.date, '2026-10-15');                 // 46310
  assert.equal(r.meet, '서울');
  assert.equal(r.trainer, '바조교');
  assert.equal(r.part, 6);
  assert.equal(r.gebv, '유전체');
  assert.equal(typeof r.bv_bb, 'number');
  assert.deepEqual(kn.find({ hrNo: '99001' }), r);
  const rest = kn.find({ name: FX.rows()[8][18] });     // 7번째 말 = 휴양마
  assert.ok(rest.rest && !rest.trainer && rest.part === undefined);
  const raw = fs.readFileSync(core.dataPath('knicks', 'knicks.json'), 'utf8');
  assert.ok(!/BIEC2|852016/.test(raw), '치사 후보 SNP 열은 저장하지 않음');
  const rk = kn.rankOf(r);
  const higher = FX.rows().slice(1).filter(x => +x[1] > 151.25).length;
  assert.equal(rk.all.rank, higher + 1);
  assert.equal(rk.all.n, 600);
  assert.equal(rk.park.n, 300);
  assert.match(kn.loadText(t), /600두 \(기준 2026-11-01\)[\s\S]*서울 300 · 부경 300/);
  // .xlsx 표도: 끝의 (외) 표시는 떼고 찾음
  const t2 = kn.load(fs.readFileSync(path.join(__dirname, 'fixtures', 'knicks-fake-small.xlsx')), 'k.xlsx');
  assert.equal(t2.n, 3);
  assert.equal(kn.find({ name: '라희숲' }).hrNo, '0099103');
  assert.equal(kn.find({ hrNo: '0099102' }).meet, '부경');
  assert.equal(kn.rankOf(kn.find({ name: '라희숲' })), null);   // 종합육종가 없음
  kn.load(XLS, 'k.xls');   // 아래 시험들은 큰 표로
});

test('K-NICKS 표: 생년월일(엑셀 날짜·글자)이 있으면 같은 해 태어난 유전체 분석마끼리 순위·상위 10% 경계', () => {
  const kn = require('../src/tools/knicks');
  const eq = require('../src/tools/equimetre');
  const Y = +core.kstDate().slice(0, 4);
  const serial = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
  const L = ['HR_NO,BV_S,MSTN,GEBV_CHK,HR_NM,BIRTH_DT,PRD_CTY'];
  for (let i = 0; i < 20; i++) L.push(`"00980${String(i).padStart(2, '0')}",${100 + i * 2},AG,1,이세${i},${Y - 2}-03-${String(i + 1).padStart(2, '0')},한국`);   // 올해 2세 유전체 20두
  for (let i = 0; i < 5; i++) L.push(`"009810${i}",200,GG,,혈통${i},${Y - 2}-04-01,미국`);                                                                   // 혈통 기반 — 무리에서 뺌
  for (let i = 0; i < 10; i++) L.push(`"009820${i}",${150 + i},AA,1,삼세${i},${serial(Y - 3, 5, 1)},한국`);                                                   // 3세(엑셀 날짜 일련번호)
  const t = kn.load(Buffer.from(L.join('\n')), 'k.csv');
  assert.equal(t.n, 35);
  assert.deepEqual(kn.q90Of(Y - 2), { q90: 134.2, n: 20, by: Y - 2, year: Y - 2, age: 2, genomic: true });
  assert.equal(kn.q90TwoYear().q90, 134.2);
  assert.equal(kn.q90Of(Y - 3).q90, 158.1);
  const r = kn.find({ name: '이세10' });
  assert.equal(r.birth, `${Y - 2}-03-11`);
  assert.equal(r.country, '한국');
  const rk = kn.rankOf(r);
  assert.deepEqual(rk.cohort, { rank: 10, n: 20, by: Y - 2, age: 2, genomic: true });
  assert.equal(rk.pctCohort, 50);
  assert.equal(kn.find({ name: '삼세3' }).birth, `${Y - 3}-05-01`);
  assert.equal(kn.rankOf(kn.find({ name: '혈통0' })).cohort.n, 20);   // 혈통 기반 말도 같은 해 유전체 분석마 무리와 견줌
  assert.match(kn.loadText(t), new RegExp(`올해 2세\\(${Y - 2}년생\\) 유전체 분석마 20두의 종합육종가 상위 10% 경계: 134\\.2`));
  const j = eq.judge({ sum: {} }, {}, { ...eq.PUBLIC }, r, kn.q90Of(Y - 2)).find(x => x.item === '종합육종가');
  assert.deepEqual([j.crit, j.res], [`${Y - 2}년생 유전체 분석마 20두 상위 10%(134.2 이상)`, '미달']);
  assert.match(eq.knText(r, rk, kn.q90Of(Y - 2), ''), new RegExp(`순위: 2세\\(${Y - 2}년생\\) 유전체 분석마 20두 가운데 10위\\(상위 약 50%\\)`));
  kn.load(XLS, 'k.xls');   // 아래 시험들은 큰 표로
});

// ───────────────────────── 계산
test('리포트 값 정리·V200·같은 속도 심박·60km/h 환산 보빈도·기준 판정', () => {
  const eq = require('../src/tools/equimetre');
  const ex = eq.normalize(REPORTS['g_1130.pdf'], '20261216-090000-aa_g_1130.pdf');
  assert.equal(ex.datetime, '2026-11-30 07:20');
  assert.equal(ex.sum.best_600, 38.4);
  assert.equal(ex.sum.rec55, 112);
  assert.equal(ex.sect.length, 13);
  assert.equal(ex.sect[0].dist, 31);
  assert.deepEqual(ex.sect.slice(-2).map(x => x.after), [true, true]);
  assert.equal(ex.history.length, 3);
  assert.equal(eq.when('11-29-2026 06:40', ''), '2026-11-29 06:40');
  assert.equal(eq.when('2026-11-29 06:40', ''), '2026-11-29 06:40');
  // 기준값이 없으면 60km/h 환산은 하지 않고, 공개 기준(매뉴얼 유형)만
  let d = eq.derive(ex, eq.crit());
  assert.equal(d.kind, '브리즈');
  assert.equal(d.v200, 46.8);                          // 199bpm 46.2 ~ 205bpm 50.0 보간
  assert.equal(d.sf45, 2.04);
  assert.equal(d.hr45, 198);
  assert.equal(d.hr50, 205);
  assert.equal(d.sl50, 6.6);
  assert.equal(d.sf60, null);
  assert.deepEqual(d.fast, { speed: 57.1, sf: 2.19, sl: 7.25, hr: 212 });
  // 시험용 기준(지어낸 값)
  const C = { ...eq.PUBLIC, reg_a: 0.9, reg_b: 0.4, slope: 0.015, vmax: 58.5, best600: 37.5, v200: 41, rec55: 130, sf60: 2.4, bv_s: 140, mstn: 'AG' };
  d = eq.derive(ex, C);
  assert.equal(d.sf60reg, 2.24);
  assert.equal(d.sf60ext, 2.23);
  assert.equal(d.sf60, 2.23);
  assert.equal(d.type, '스테이어형');
  const j = Object.fromEntries(eq.judge(ex, d, C, { bv_s: 151.25, mstn: 'AG' }, null).map(x => [x.item, x.res]));
  assert.deepEqual(j, { '최고속도 · 베스트 600m': '미달', V200: '충족', '55% 회복': '충족', '60km/h 환산 보빈도': '충족', 종합육종가: '충족', 'MSTN 유전자형': '충족' });
  // 갤럽은 스피드·회복을 판정하지 않음
  const g = eq.normalize(REPORTS['g_1129.pdf'], 'g_1129.pdf');
  const jg = Object.fromEntries(eq.judge(g, eq.derive(g, C), C, null, null).map(x => [x.item, x.res]));
  assert.equal(jg['최고속도 · 베스트 600m'], '해당 없음(브리즈 아님)');
  assert.equal(jg['55% 회복'], '해당 없음(브리즈 아님)');
  assert.equal(jg['종합육종가'], '판정 못 함');
  // V200: 심박이 200 근처가 아니면 늘려 잡지 않음
  assert.equal(eq.v200Of([[150, 30], [160, 33], [170, 36]]).v, null);
  assert.deepEqual(eq.v200Of([[185, 40], [190, 42], [195, 44]]), { v: 46, how: '직선으로 5bpm 늘려 잡음' });
});

test('기준값 정리: 회복 시간 꼴·MSTN·잘못된 값', () => {
  const eq = require('../src/tools/equimetre');
  assert.deepEqual(eq.cleanCrit({ rec55: '2분 10초', mstn: 'ga, aa', v200: '41.5', best600: '' }), { rec55: 130, mstn: 'AG,AA', v200: 41.5, best600: null });
  assert.equal(eq.cleanCrit({ rec55: '2:10' }).rec55, 130);
  assert.equal(eq.cleanCrit({ rec55: '130초' }).rec55, 130);
  assert.throws(() => eq.cleanCrit({ vmax: '빠름' }), /숫자가 아닙니다/);
  assert.throws(() => eq.cleanCrit({ mstn: '단거리' }), /AA·AG·GG/);
  assert.deepEqual(eq.cleanCrit({ 모름: 1 }), {});
});

// ───────────────────────── 설정 화면 ⑬
test('설정 화면 ⑬: 기준값 저장·지우기·잘못된 값, K-NICKS 표 넣기', async () => {
  let r = await api('/api/save', { eq_v200: '41.5', eq_rec55: '2:10', eq_mstn: 'ag' });
  assert.equal(r.ok, true);
  assert.equal(r.state.equimetre.crit.v200, 41.5);
  assert.equal(r.state.equimetre.crit.rec55, 130);
  assert.equal(r.state.equimetre.crit.mstn, 'AG');
  r = await api('/api/save', { eq_v200: '', eq_rec55: '', eq_mstn: '' });
  assert.deepEqual(r.state.equimetre.set, []);
  r = await api('/api/save', { eq_vmax: '빠름' });
  assert.equal(r.ok, false);
  assert.match(r.message, /숫자가 아닙니다/);
  r = await api('/api/knicks/add', { name: 'k.xls', data: XLS.toString('base64') });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.state.equimetre.knicks.n, 600);
  r = await api('/api/knicks/add', { name: 'x.csv', data: Buffer.from('a,b\n1,2').toString('base64') });
  assert.equal(r.ok, false);
});

// ───────────────────────── 예전 리포트 한꺼번에(측정 모음)
test('예전 리포트 넣기: 리포트마다 한 번 읽어(캐시) 측정 모음에 쌓고, 지난 측정 표 줄도 넣음', async () => {
  const eq = require('../src/tools/equimetre');
  const inbox = require('../src/tools/inbox');
  const names = ['old_1.pdf', 'old_2.pdf', 'old_3.pdf'].map(n => inbox.save(Buffer.from('%PDF-1.4 ' + n), n));
  cl.script.push(extractStep, extractStep, extractStep);
  const before = cl.calls.length;
  const r = await eq.importFiles({ files: names });
  assert.equal(cl.calls.length - before, 3);
  assert.match(r.text, /측정 모음에 넣음 3개/);
  assert.match(r.text, /라온숲 2026-11-22 갤럽\(\+지난 측정 1줄\)/);
  const db = eq.db().sessions;
  assert.equal(db.length, 4);
  assert.ok(db.find(s => s.name === '라온숲' && s.datetime === '2026-11-08 07:10' && s.kind === '브리즈' && s.src === '지난 측정 표'));
  assert.equal(db.find(s => s.name === '나래솔').en, 'NARAE SOL');
  // 같은 파일은 다시 읽지 않음(Claude 를 다시 부르지 않음)
  await eq.importFiles({ files: [names[0]] });
  assert.equal(cl.calls.length - before, 3);
  // Claude 에게는 PDF 원본과 강제 도구(equimetre_data)로
  const call = cl.calls[before].body;
  assert.equal(call.tool_choice.name, 'equimetre_data');
  assert.equal(call.messages[0].content[0].type, 'document');
});

// ───────────────────────── 도구 강제를 받지 않는 모델
test('리포트 읽기: 도구 강제를 받지 않는 모델이면 자동 선택으로 다시 부르고(모델 기억), 글로 온 JSON 도 읽고, 없으면 한 번 더 부탁함', async () => {
  const eq = require('../src/tools/equimetre');
  const inbox = require('../src/tools/inbox');
  const model0 = config.get().model;
  config.update({ model: 'claude-test-noforce' });
  try {
    const V = (horse, dt, ms) => ({ horse, datetime: dt, summary: S({ max_speed: ms }), sectionals: [], history: [] });
    const refuse = () => ({ status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: 'tool_choice: type "tool" and "any" are not supported for this model' } } });
    const asTool = v => body => (body.tool_choice ? refuse() : cl.tool('equimetre_data', v)());
    const before = cl.calls.length;
    // ① 강제 → 400 → 자동 선택(도구로 답)
    const f1 = inbox.save(Buffer.from('%PDF-1.4 nf_1'), 'nf_1.pdf');
    cl.script.push(refuse, asTool(V('마루별', '2026-12-01 06:00', '57.1')));
    const r1 = await eq.importFiles({ files: [f1] });
    assert.match(r1.text, /측정 모음에 넣음 1개/);
    assert.equal(cl.calls.length - before, 2);
    assert.equal(cl.calls[before].body.tool_choice.type, 'tool');
    assert.equal(cl.calls[before + 1].body.tool_choice, undefined);
    assert.ok(cl.calls[before + 1].body.tools.some(t => t.name === 'equimetre_data'));
    // ② 같은 모델은 강제 없이 바로 자동 선택 — 도구 대신 글로 준 JSON 도 읽음
    const f2 = inbox.save(Buffer.from('%PDF-1.4 nf_2'), 'nf_2.pdf');
    cl.script.push(body => (body.tool_choice ? refuse() : cl.reply('```json\n' + JSON.stringify(V('바람별(BARAM)', '2026-12-02 06:10', '55.3')) + '\n```')()));
    const r2 = await eq.importFiles({ files: [f2] });
    assert.match(r2.text, /측정 모음에 넣음 1개/);
    assert.equal(cl.calls.length - before, 3);
    // ③ 값 없이 글만 오면 한 번 더 부탁(반드시 도구로) → 도구로 답
    const f3 = inbox.save(Buffer.from('%PDF-1.4 nf_3'), 'nf_3.pdf');
    cl.script.push(cl.reply('리포트를 확인했습니다.'), asTool(V('구름별', '2026-12-03 06:20', '58.4')));
    await eq.importFiles({ files: [f3] });
    assert.equal(cl.calls.length - before, 5);
    assert.match(cl.calls[before + 4].body.messages[0].content[1].text, /반드시 equimetre_data 도구를/);
    const db = eq.db().sessions;
    for (const n of ['마루별', '바람별', '구름별']) assert.ok(db.find(s => s.name === n), n);
    assert.equal(db.find(s => s.name === '바람별').en, 'BARAM');
    // ④ 두 번 다 값이 없으면 모델 답을 붙여 알림
    const f4 = inbox.save(Buffer.from('%PDF-1.4 nf_4'), 'nf_4.pdf');
    cl.script.push(cl.reply('이 파일은 읽을 수 없습니다.'), cl.reply('이 파일은 읽을 수 없습니다.'));
    const r4 = await eq.importFiles({ files: [f4] });
    assert.match(r4.text, /리포트에서 값을 읽지 못했습니다\(모델 답: 이 파일은 읽을 수 없습니다\.\)/);
    assert.equal(cl.calls.length - before, 7);
  } finally {
    config.update({ model: model0 });
  }
});

// ───────────────────────── 텔레그램 → 분석 → 보고서
test('텔레그램: K-NICKS 엑셀은 저절로 저장, 이퀴미터 리포트 묶음 → 말혈통정보·K-NICKS 를 붙여 분석 → Word 보고서', { skip: !CHROME }, async () => {
  const eq = require('../src/tools/equimetre');
  eq.saveCrit({ reg_a: 0.9, reg_b: 0.4, slope: 0.015, vmax: 58.5, best600: 37.5, v200: 41, rec55: '2:10', sf60: 2.4, bv_s: 140, mstn: 'AG', org: '시험연구소' });
  // ① K-NICKS 표(엑셀)를 보냄 → 비서(Claude)를 부르지 않고 저장
  const calls0 = cl.calls.length;
  tg.files['docs/KN1'] = XLS;
  tg.push({ message: { message_id: 9001, chat: { id: 5551, type: 'private' }, from: { id: 5551 }, document: { file_id: 'KN1', file_name: 'k-nicks경주마.xls', mime_type: 'application/vnd.ms-excel' } } });
  await until(() => tg.sent.find(x => x.method === 'sendMessage' && /K-NICKS 결과 표를 저장했습니다: k-nicks경주마\.xls · 600두/.test(x.text)), 15000, 'K-NICKS 저장 안내');
  assert.equal(cl.calls.length, calls0);
  // ② 리포트 두 개를 한 묶음으로(한 개는 PDF 제목이 Equimetre)
  tg.files['docs/P1'] = Buffer.from('%PDF-1.4\n1 0 obj << /Title (Equimetre) >> endobj\n%%EOF');
  tg.files['docs/P2'] = Buffer.from('%PDF-1.4\n% plain\n%%EOF');
  let firstAsk = null, toolOut = null;
  cl.script.push(
    body => { firstAsk = body; const t = JSON.stringify(body.messages); const files = [...new Set(t.match(/\d{8}-\d{6}-[0-9a-f]{2}_g_\d{4}\.pdf/g))]; return cl.tool('equimetre_analyze', { files })(); },
    extractStep, extractStep,
    body => { const last = body.messages[body.messages.length - 1]; toolOut = last.content.find(b => b.type === 'tool_result').content;
      return cl.tool('equimetre_report', { horse: '가온마루', summary: '가온마루(AG) 클래스 잠정 판정: 브리즈 최고 57.9km/h\n심폐 양호(V200 46.8km/h)', sections: [{ heading: '거리 적성', body: '- 60km/h 환산 보빈도 2.23 — 스테이어형 쪽임' }] })(); },
    cl.reply('가온마루(AG) 보고서를 보냈습니다.'));
  tg.push({ message: { message_id: 9002, media_group_id: 'G1', chat: { id: 5551, type: 'private' }, from: { id: 5551 }, document: { file_id: 'P1', file_name: 'g_1130.pdf', mime_type: 'application/pdf' } } });
  tg.push({ message: { message_id: 9003, media_group_id: 'G1', chat: { id: 5551, type: 'private' }, from: { id: 5551 }, document: { file_id: 'P2', file_name: 'g_1129.pdf', mime_type: 'application/pdf' } } });
  const doc = await until(() => tg.sent.find(x => x.method === 'sendDocument' && /^이퀴미터분석_가온마루_20261130\.docx$/.test(x.document.name)), 60000, '보고서');
  await until(() => tg.sent.find(x => x.method === 'sendMessage' && /보고서를 보냈습니다/.test(x.text)), 15000, '마지막 답');
  // 묶음은 한 번에: 받은 파일 이름 두 개, 제목이 Equimetre 인 PDF 는 붙이지 않고 다른 하나만 붙임
  const blocks = firstAsk.messages[firstAsk.messages.length - 1].content;
  assert.equal(blocks.filter(b => b.type === 'document').length, 1);
  const list = blocks.find(b => b.type === 'text' && /받은 파일/.test(b.text)).text;
  assert.match(list, /_g_1130\.pdf \(PDF, 이퀴미터 리포트로 보임\)/);
  assert.match(list, /_g_1129\.pdf \(PDF\)/);
  // 비서에게 간 분석 자료
  const out = Array.isArray(toolOut) ? toolOut.map(b => b.text || '').join('') : String(toolOut);
  assert.match(out, /\[이퀴미터 분석 자료\] 가온마루\(GAON MARU\) · 마번 0099001 · MSTN AG · 서울/);
  assert.match(out, /V200 46\.8km\/h\(구간 보간\)/);
  assert.match(out, /45km\/h 심박 198bpm · 50km\/h 심박 205bpm · 50km\/h 보폭 6\.60m/);
  assert.match(out, /60km\/h 환산 보빈도: 회귀식 2\.24 · 가장 빠른 구간 57\.1km\/h 2\.19회\/초에서 늘려 잡음 2\.23 → 2\.23회\/초/);
  assert.match(out, /스피드 최고속도 · 베스트 600m 57\.9km\/h · 38\.40초 → 미달/);
  assert.match(out, /유전 종합육종가 151\.3 → 충족\(140 이상\)/);
  assert.match(out, /측정 모음의 브리즈 \d+회\(\d두\) 가운데: 최고속도 \d번째/);
  assert.match(out, /같은 말 측정 추이: 2026-11-15 캔터 .* \/ 2026-11-29 갤럽 .*45km\/h 심박 196 \/ 2026-11-30 브리즈/);
  assert.match(out, /K-NICKS\(유전체 분석, 기준일 2026-10-15\): MSTN AG · 종합육종가 151\.3/);
  assert.match(out, /부마 가짜부마 · 모마 가짜모마 · 외조부 가짜외조부/);
  assert.match(out, /진료\(최근 1년\): 2026-10-02 좌전지 찰과상/);
  assert.match(out, /로그인이 필요해 못 읽은 탭: 프로필/);
  assert.match(out, /\[판정 쓰는 법\]/);
  for (const nm of [OWNER_NM, BREEDER_NM, JOCKEY_NM]) assert.ok(!out.includes(nm), `${nm} 이 분석 자료에 나옴`);
  // Word 보고서
  const text = docxText(fs.readFileSync(core.dataPath('reports', doc.document.name)));
  for (const want of ['가온마루(AG) 이퀴미터 조교 분석', '작성 시험연구소 · 길잡이 비서', '1. 종합 판정', '가온마루(AG) 클래스 잠정 판정', '2. 말 정보', `${TRAINER_NM}(3조) · 서울`,
    '200m 구간', '46.8km/h', '60km/h 환산 보빈도', '스테이어형', '기준 대비', '측정 모음과 비교', '다온빛', '가온마루 측정 추이', 'K-NICKS 유전 평가', '151.3(정확도',
    '경주 성적', '37.8', '좌전지 찰과상', '분석 의견', '거리 적성', '스테이어형 쪽임']) assert.ok(text.includes(want), `보고서에 ‘${want}’ 없음`);
  for (const nm of [OWNER_NM, BREEDER_NM, JOCKEY_NM]) assert.ok(!text.includes(nm), `보고서에 ${nm} 이 나옴`);
  // 말혈통정보 원문은 PC에 TXT 로(주인 참고용)
  assert.ok(fs.existsSync(core.dataPath('horses', '0099001_가온마루.txt')));
  // 측정 모음: 11/29 는 따로 받은 리포트의 구간표를 지난 측정 표 줄이 지우지 않음
  const s29 = eq.db().sessions.find(s => s.name === '가온마루' && s.datetime === '2026-11-29 06:40');
  assert.equal(s29.sect.length, GALLOP.length);
  assert.equal(s29.hrNo, '0099001');
  // 같은 말 이름으로 마지막 분석을 찾음
  assert.equal(eq.lastAnalysis('가온마루').horse.hrNo, '0099001');
  assert.equal(eq.lastAnalysis('GAON MARU').horse.name, '가온마루');
});

test('말 정보만(horse_info): 말혈통정보 요약 + K-NICKS, 원문 TXT 를 보냄', { skip: !CHROME }, async () => {
  cl.script.push(cl.tool('horse_info', { name: '가온마루' }), cl.reply('정리했습니다.'));
  const n0 = tg.sent.length;
  tg.msg(5551, '가온마루 말 정보 모아 줘');
  const sent = await until(() => tg.sent.slice(n0).find(x => x.method === 'sendDocument' && /0099001_가온마루\.txt/.test(x.document.name)), 30000, '원문 TXT');
  assert.ok(sent);
  await until(() => tg.sent.slice(n0).find(x => x.method === 'sendMessage' && /정리했습니다/.test(x.text)), 15000, '답');
  const res = cl.calls[cl.calls.length - 1].body.messages.slice(-1)[0].content.find(b => b.type === 'tool_result');
  const out = typeof res.content === 'string' ? res.content : res.content.map(b => b.text).join('');
  assert.match(out, /말: 가온마루\(GAON MARU\) · 마번 0099001/);
  assert.match(out, /K-NICKS\(유전체 분석/);
  for (const nm of [OWNER_NM, BREEDER_NM, JOCKEY_NM]) assert.ok(!out.includes(nm));
});

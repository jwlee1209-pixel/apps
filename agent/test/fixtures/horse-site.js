'use strict';
// 말 종합평가 시험이 함께 쓰는 가짜 자료·서버: 가짜 말혈통정보(EUC-KR 화면·말 검색 창·5대 혈통표·연령별성적) + 가짜 K-NICKS III 1:1 + 가짜 공공데이터 조교
// 말·사람 이름, 마번, 등급, 지수, 성적은 모두 지어낸 것. tempHome() 과 GILNAVI_BROWSER 를 정한 뒤에 require 할 것
const assert = require('node:assert');
const zlib = require('zlib');
const { serve } = require('../helpers');
const { fakeTelegram, fakeClaude } = require('../fakes');
const core = require('../../src/core');
const config = require('../../src/config');

function docxXml(buf) {
  let p = buf.length - 22;
  while (p > 0 && buf.readUInt32LE(p) !== 0x06054b50) p--;
  const n = buf.readUInt16LE(p + 10);
  let q = buf.readUInt32LE(p + 16);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(q + 10), csize = buf.readUInt32LE(q + 20), nl = buf.readUInt16LE(q + 28), xl = buf.readUInt16LE(q + 30), cl = buf.readUInt16LE(q + 32), off = buf.readUInt32LE(q + 42);
    if (buf.toString('utf8', q + 46, q + 46 + nl) === 'word/document.xml') {
      const at = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), data = buf.subarray(at, at + csize);
      return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    }
    q += 46 + nl + xl + cl;
  }
  return '';
}
const docxText = buf => docxXml(buf).replace(/<\/w:p>/g, '\n').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'");

// ── 날짜는 오늘 기준
const T0 = core.kstDate(), Y = +T0.slice(0, 4);
const D = n => new Date(Date.parse(T0 + 'T00:00:00Z') - n * 86400e3).toISOString().slice(0, 10);
const yy = n => D(n).slice(2);

// ── 사람 이름: 조교사 말고는 자료·보고서에 나오면 안 됨
const OWNER = '김마주', BREEDER = '이생산', JOCKEY = '홍기수', TRAINER = '가조교';
const PEOPLE = [OWNER, BREEDER, JOCKEY];

// ── 화면 조각(실제 화면과 같은 짜임)
const ent = s => String(s).replace(/[^\x00-\x7f]/g, c => `&#${c.codePointAt(0)};`);   // EUC-KR 화면에 한글을 글자 번호로
const page = body => ent(`<!doctype html><html><head><meta http-equiv="Content-Type" content="text/html; charset=euc-kr"><title>한국마사회 말혈통정보</title></head><body><ul><li><a href="/html/info/ind/s_majuck.jsp?mabun=0000001">차림표</a></li></ul><div id="contents">${body}</div></body></html>`);
const tr = (tag, a) => `<tr>${a.map(x => `<${tag}>${x}</${tag}>`).join('')}</tr>`;
const table = (head, rows) => `<table><thead>${tr('th', head)}</thead><tbody>${rows.map(r => tr('td', r)).join('')}</tbody></table>`;
const NONE = '<p>해당 내용이 없습니다</p>';
const horseLink = (no, nm) => `<span> <a href="/html/info/ind/s_majuck.jsp?mabun=${no}" title="${nm} 개별말정보로 이동합니다.">${nm}</a> </span>`;
const majuck = o => `<table><tr><th>마명</th><td>${o.name}(${o.en})</td><th>마번</th><td>${o.no}</td><th>국제마번</th><td>TST${o.no}</td></tr>
  <tr><th>출생일</th><td>${o.born}</td><th>성별</th><td>${o.sex}</td><th>털색</th><td>갈색</td></tr><tr><th>품종</th><td>더러브렛</td><th>생산국</th><td>${o.country || '한국'}</td><th>최종용도</th><td>${o.use || '경주용'}</td></tr>
  <tr><th>부마명</th><td>${o.sire ? horseLink(o.sire[0], o.sire[1]) : ''}</td><th>생산국</th><td>미국</td><th>생산년도</th><td>2009</td></tr>
  <tr><th>모마명</th><td>${o.dam ? horseLink(o.dam[0], o.dam[1]) : ''}</td><th>생산국</th><td>한국</td><th>생산년도</th><td>2012</td></tr>
  <tr><th>경주성적</th><td>${o.rec || ''}</td><th>수득상금</th><td>${o.prize || ''}</td><th>군(등급)</th><td>${o.cls || ''}</td></tr>
  <tr><th>소유자</th><td>${OWNER}</td><th>생산자</th><td>${BREEDER}</td><th>소재지</th><td>${o.place || ''}</td></tr></table>`;
// 5대 혈통표: rowspan 16·8·4·2·1, 5대 뒤에 모계번호·상세 칸. 이름 위에 셰프드라스 표시, 근친 공통선조는 em2
const ANC = [2, 4, 8, 16, 32].map((n, g) => Array.from({ length: n }, (_, i) => ({ name: `${'ABCDE'[g]}LINE ${i + 1}`, mark: '' })));
ANC[0] = [{ name: '가짜부마', mark: '' }, { name: '가짜모마', mark: '' }];
ANC[1][0].mark = '{C}'; ANC[2][0].mark = '{IC}'; ANC[2][4].mark = '{Q}';
ANC[3][1] = { name: "SAMPLE'S PRIDE", mark: '{B}', x: true }; ANC[4][20] = { name: "SAMPLE'S PRIDE", mark: '', x: true };
const ancTd = (a, rs, k) => `<td${rs > 1 ? ` rowspan="${rs}"` : ''} class="${k % 2 ? 'redBg' : 'blueBg'} td1"><a href="/html/info/ind/s_blood_table.jsp?mabun=6000000"><img alt="혈통표 조회 링크"></a> ${rs > 1 ? `<font class="em3">${a.mark}</font><br>` : ''}<a class="02${a.x ? ' em2' : ''}" href="/html/info/ind/s_majuck.jsp?mabun=6000000"> ${a.name}</a></td>`;
const ped5 = () => `<div class="blood_top1"><h5>가온마루 (한) ${Y - 3}</h5><table><tr><th rowspan="2">Dosage Profile</th><th>B</th><th>I</th><th>C</th><th>S</th><th>P</th></tr><tr><td>3</td><td>5</td><td>12</td><td>1</td><td>1</td></tr></table>
  <p>Dosage Index : 1.75 Center of Distribution : 0.36</p><p>근교계수 : 0.39%</p></div>
  <table><thead><tr>${['1대', '2대', '3대', '4대', '5대'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: 32 }, (_, r) => `<tr>${[0, 1, 2, 3, 4].filter(g => r % (32 / ANC[g].length) === 0).map(g => ancTd(ANC[g][r / (32 / ANC[g].length)], 32 / ANC[g].length, r / (32 / ANC[g].length))).join('')}<td>3J</td><td><a href="/html/info/ind/s_blood_simul2_detail.jsp?mabun=6000000">상세</a></td></tr>`).join('')}</tbody></table>
  <h5>근친교배</h5><table><tr><th>부마명</th><th>모마명</th></tr><tr><td>* SAMPLE'S PRIDE 4S X 5D </td><td>&nbsp;</td></tr></table>`;
const bloodTable = (no, sire, dam) => `<p><a href="/html/info/ind/s_blood_simul2.jsp?mabun=${no}&amp;fhr_mabun=${sire[0]}&amp;mhr_mabun=${dam[0]}&amp;prd_cty=한국&amp;prd_cty2=KOR&amp;yyyy=${Y - 3}&amp;sire_gubun=">5대 혈통표</a></p>
  ${table(['1대', '2대', '3대', '4대'], [[sire[1], 'BLINE 1', '', '']])}${table(['1대', '2대', '3대', '4대'], [[dam[1], 'BLINE 3(USA)', '', '']])}<p>형제마</p>`;
const AGE_HEAD = ['연령', '연도', '출전', '1위', '2위', '대상우승', '수득상금', '우승거리', 'RI', 'CPI', 'SPR', '평균속도지수', '최대속도지수'];
const RACE_HEAD = ['경주일', '경주', '경주명', '거리', '군', '번호', '순위', '도착차', '출전 두수', '주로상태', '기록', 'S1F기록', 'G3F기록', 'G1F기록', '수득상금', '부담중량', '마체중', '기수', '조교사', '소유자', '공원'];
const race = (n, dist, rank, runners, gap, time, g3f, body, grade = '국4') => [yy(n), '3', '일반', String(dist), grade, '5', String(rank), gap, String(runners), '건조', time, '14.1', g3f, '13.1', '1,000', '54', String(body), JOCKEY, TRAINER, OWNER, '부경'];
const TRAIN_HEAD = ['훈련일자', '훈련시작', '훈련종료', '시간', '기승자', '출전구분', '조교사', '수영훈련'];
const PO_HEAD = ['소재지', '입사일', '퇴사일', '입사사유', '퇴사사유', '소재지 세부명', '소유자(입사일기준)'];
const S1 = ['0088001', '가짜부마'], M1 = ['0088002', '가짜모마'], S2 = ['0088003', '모름부마'], M2 = ['0088004', '모름모마'];
const HORSES = {
  // 3세, 부경 소속, 3전 1승. K-NICKS 결과 표에도 있음
  '0099001': {
    s_majuck: majuck({ name: '가온마루', en: 'GAON MARU', no: '0099001', born: `${Y - 3}-03-15`, sex: `거 (${Y - 1}-09-04)`, sire: S1, dam: M1, rec: '<a href="#">3전(1/1/0/0/0)</a>', prize: ' 21,000,000원', cls: '국4', place: '부산경마공원' }),
    s_race_result: table(RACE_HEAD, [race(12, 1600, 1, 10, '.3', '1:41.2', '38.0', 482), race(40, 1600, 2, 11, '1', '1:42.0', '38.9', 478), race(75, 1200, 6, 12, '5.2', '1:14.9', '39.2', 470)]),
    s_rc_age_idx: table(AGE_HEAD, [['2세', Y - 1, '1', '0', '0', '0', '500,000', '', '0.20', '0.10', '22', '84', '84'], ['3세', Y, '2', '1', '1', '0', '20,500,000', '1600', '2.31', '2.90', '91', '101', '104'], ['계', '-', '3', '1', '1', '0', '21,000,000', '1600', '1.61', '1.95', '77', '95', '104']]),
    s_training_list: table(TRAIN_HEAD, [...[1, 2, 3, 5, 8, 9, 10, 15, 16, 22, 23, 24].map((n, i) => [D(n), '06:10', '06:40', String(20 + i), i % 3 ? '관리사' : JOCKEY, '', TRAINER, '']), [D(6), '09:00', '09:10', '10', '수영', '', TRAINER, '1']]),
    s_training_test: table(['검사일', '구분', '경주', '번호', '순위', '기록', '합격여부', '부담중량', '마체중', '주로습도', '기수', '조교사', '훈련검사사유'], [[D(120), '주행심사', '', '', '', '1:03.0', '합격', '', '', '', JOCKEY, TRAINER, '주행미합(신)']]),
    s_clinic_list: table(['진료일자', '질병명', '진료병원', '진료장소'], [[D(30), '우전지 근육통', '동물병원', '마방'], [D(500), '구내염', '동물병원', '마방']]),
    s_tame_list: NONE,
    s_po_change: table(PO_HEAD, [[`${TRAINER}(부산3조)`, D(300), '', '- 재입사', '', '', OWNER], ['가짜목장', `${Y - 3}-03-15`, D(301), '', '출사', '', OWNER]]),
    s_bv_list: table(['기준년월', '구분', '단거리', '정확도', '중장거리', '정확도', '전체', '정확도'], [[`${Y - 1}.12`, '수득상금', '118.0', '0.50', '126.0', '0.51', '123.0', '0.52'], [`${Y}.10`, '주파기록', '-1.2', '0.65', '-2.5', '0.66', '-2.0', '0.67'], [`${Y}.10`, '수득상금', '120.1', '0.60', '131.5', '0.61', '128.0', '0.62']]),
    s_blood_table: bloodTable('0099001', S1, M1), s_blood_simul2: ped5(),
    s_rc_program_I: table(['경주일자', '요일', '경주번호', '출전번호', '경주명', '경주거리', '군', '출발시간', '경마공원', '결과'], [[D(-5), '토', '5', '3', '일반', '1800', '국4', '14:00', '부경', '']]),
  },
  // 2세 미출주, 결과 표에 없음, 부모 유전자형 자료 없음, 조교 없음
  '0099002': {
    s_majuck: majuck({ name: '노을별', en: 'NOEUL BYEOL', no: '0099002', born: `${Y - 2}-04-20`, sex: '암', sire: S2, dam: M2, place: '가짜목장' }),
    s_race_result: NONE, s_rc_age_idx: NONE, s_training_list: NONE, s_training_test: NONE, s_clinic_list: NONE, s_tame_list: NONE, s_bv_list: NONE, s_rc_program_I: NONE,
    s_po_change: table(PO_HEAD, [['가짜목장', `${Y - 2}-04-20`, '', '', '', '', OWNER]]), s_blood_table: bloodTable('0099002', S2, M2), s_blood_simul2: NONE,
  },
  // 같은 이름 둘(2년 차이), 옛 이름을 다시 쓴 말, 부모 마번이 없는 말
  '0099003': { s_majuck: majuck({ name: '쌍둥이별', en: 'TWIN A', no: '0099003', born: `${Y - 6}-02-01`, sex: '수', sire: S1, dam: M1, use: '승용', place: '가짜승마장' }) },
  '0099004': { s_majuck: majuck({ name: '쌍둥이별', en: 'TWIN B', no: '0099004', born: `${Y - 4}-02-01`, sex: '암', sire: S1, dam: M1 }) },
  '0099006': { s_majuck: majuck({ name: '바람결', en: 'BARAM GYEOL', no: '0099006', born: `${Y - 5}-02-01`, sex: '수' }) },
};
// 말 검색 창(이름 앞부분이 같은 말)
const LOOK = [['0099001', '가온마루', '한국', Y - 3, '거', S1[1], M1[1]], ['0099002', '노을별', '한국', Y - 2, '암', S2[1], M2[1]], ['0099007', '노을별빛', '한국', Y - 9, '암', '다른부마', '다른모마'],
  ['0099003', '쌍둥이별', '한국', Y - 6, '수', S1[1], M1[1]], ['0099004', '쌍둥이별', '한국', Y - 4, '암', S1[1], M1[1]], ['0099005', '옛이름', '한국', 1995, '수', '다른부마', '다른모마'], ['0099008', '옛이름', '한국', Y - 3, '암', S1[1], M1[1]], ['0099006', '바람결', '한국', Y - 5, '수', '', '']];
// K-NICKS III 1:1
const K3_HEAD = ['씨말', '부계열', '체중', '체고', '체고<br>유전<br>자형', 'AWD', '육종가<br>(정확도)', '스피<br>드형', '배합<br>등급', '혈통<br>유사도', '배합<br>두수', 'B', 'I', 'C', 'S', 'P', 'DI', 'CD', '근교<br>계수<br>(%)', '근친<br>교배', '자마<br>체고', '자마<br>체중', 'GCV', '자마<br>스피<br>드형', '종합<br>등급'];
const SCALE = '가(상위 5%), 나(20%), 다(30%), 라(45%) 순'.replace('가', 'A').replace('나', 'B').replace('다', 'C').replace('라', 'D');
const k3page = (head, row) => `<p>육종가는 평균 100, 표준편차 20</p><p>종합등급은 자마의 능력을 추정한 등급입니다.</p><p>${SCALE}</p><div id="divList"><h5>${head}</h5>${table(K3_HEAD, row ? [row] : [])}</div>`;
const MATE = {
  '0088001|0088002': k3page("<a href='/html/info/ind/s_majuck.jsp?mabun=0088001'>가짜부마 (0088001) Sample'S Pride계</a><br>체중 530 체고 163 평균우승거리(AWD) 1420 체고유전자형 AG 스피드유전자형 AG 육종가 131(0.91)",
    [M1[1], "Sample'S Line", '', '162', 'GG', '1550', '<strong>118<br>(0.72)</strong>', 'AG', 'B+', '62%', '<a href="/html/cross/blood_predict/s_sire_simul_nick.jsp?fhr_mabun=0088002&amp;mhr_mabun=0088001&amp;lvl=1&amp;sire_hr_name=가짜모마&amp;dam_hr_name=BLINE">3두</a>', ' 3', ' 5', ' 12', ' 1', ' 1',
      '<a href="/html/info/ind/s_hr_profile2.jsp?mabun=0088001&amp;fhr_mabun=0088001&amp;mhr_mabun=0088002">1.8</a>', '<a href="/html/cross/after_blood/s_prev_blood_simul2.jsp?mabun=0088002&amp;fhr_mabun=0088001&amp;mhr_mabun=0088002">0.4</a>', '0.4', "Sample'S Pride 4S5D", '16.3H', '507', '<strong>A</strong>', 'ag+', '<strong>D</strong>']),
  '0088003|0088004': k3page("<a href='/html/info/ind/s_majuck.jsp?mabun=0088003'>모름부마 (0088003) </a><br>체중  체고  평균우승거리(AWD)  체고유전자형  스피드유전자형  육종가 ", [M2[1], '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'NA', '']),
};
const NICK_HEAD = ['마명', '생년', '성별', '부마', '모마', '출전', '1위', '2위', '수득상금', '통화', 'RI', 'AWD', '클래스', 'CSI', '근친내역'];
const NICK = `<p>총 <span>[3]</span>건</p>${table(NICK_HEAD, [['하늘결', Y - 5, '수', "SAMPLE'S PRIDE", M1[1], '20', '4', '3', '99,000,000', '원', '1.80', '1450', 'W3군', '77%', ''], ['가온마루', Y - 3, '거', S1[1], M1[1], '3', '1', '1', '21,000,000', '원', '1.61', '1600', 'W4군', '100%', ''], ['나래솔', Y - 4, '암', S1[1], '다른모마', '9', '0', '0', '100,000', '원', '0.12', '', 'np6군', '50%', '']])}`;

// ── K-NICKS 결과 표: 가온마루(AA, 같은 해 40두 가운데 상위), 하늘결(GG), 이름만 같은 다른 말(나래솔 — 생년이 다름)
const KN = ['HR_NO,BV_S,CD_S,BV_SP,BV_L,BV_L2,S1F,G3F,PRECOCITY,DURABILITY,BV_TIME,BV_BB,BREEZE_BB,WG_BB,MSTN,GEBV_CHK,HR_NM,PART,MGR_NM,F_IN_MEET,BIRTH_DT,PRD_CTY'];
KN.push(`"0099001",158.4,0.81,141,160,163,120,150,118,122,149,155.5,120.2,503.1,AA,1,가온마루,3,${TRAINER},부산경마공원,${Y - 3}-03-15,한국`);
for (let i = 0; i < 40; i++) KN.push(`"009710${i}",${100 + i * 1.5},0.7,120,121,122,110,111,112,113,114,,,,AG,1,세살${i},1,${TRAINER},서울경마공원,${Y - 3}-04-01,한국`);
KN.push(`"0097201",120,0.7,120,121,122,110,111,112,113,114,,,,GG,1,하늘결,1,${TRAINER},서울경마공원,${Y - 5}-04-01,한국`, `"0097202",120,0.7,120,121,122,110,111,112,113,114,,,,GG,1,나래솔,1,${TRAINER},서울경마공원,${Y - 7}-04-01,한국`);

// ── 가짜 공공데이터 조교(부경 = meet 3): 가온마루와 다른 말 40두
const KEY = 'fake+key/==';
const G = {};
for (let n = 0; n <= 32; n++) {
  const rows = [], ds = D(n).replace(/-/g, '');
  const add = (nm, no, c, g, min, pr, st = '06:00') => rows.push({ meetNm: '부산경남', trDate: ds, hrNo: no, hrNm: nm, prGubun: pr, prNm: JOCKEY, run1Cnt: c, run2Cnt: g, stTime: st, spTime: '06:30', trTerm: min * 60 });
  if ([1, 2, 3, 5, 8, 9, 10, 15, 16, 22, 23, 24].includes(n)) add('가온마루', '99001', 2, [2, 9, 16, 23].includes(n) ? 1 : 0, 30, n % 2 ? '기' : '관');
  for (let i = 0; i < 40; i++) if ((n + i) % 2 === 0) add(`동료${i}`, String(97000 + i), 1, n % 14 === 0 ? 1 : 0, 25, '관');
  G[ds] = rows;
}

const hits = [], looks = [], api = [];   // 가짜 서버들이 받은 요청
// 서버들과 비서를 켠다
async function start() {
  let sb, pub;
  const tg = await fakeTelegram(), cl = await fakeClaude();
  sb = await serve((req, res) => {
    const u = new URL(req.url, 'http://x'), jsp = (u.pathname.match(/\/(\w+)\.jsp$/) || [])[1] || '', no = u.searchParams.get('mabun') || '';
    hits.push(req.url);
    const send = body => { res.writeHead(200, { 'content-type': 'text/html; charset=euc-kr' }); res.end(page(body)); };
    if (u.pathname.startsWith('/memb/')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><title>로그인</title><form>아이디 <input name=id></form>'); }
    if (/^(s_hr_profile2?|stud_s_mapil_retrieve|s_select_horse)$/.test(jsp)) { res.writeHead(302, { location: '/memb/login.do?r=1' }); return res.end(); }
    if (jsp === 's_sire_simul1') return send('<h4>교배 조건</h4>');
    if (jsp === 's_sire_simul_mamyung') {
      // 주소의 한글은 EUC-KR 로 와야 함(UTF-8 이면 이름이 깨져 아무것도 안 나옴)
      const raw = (req.url.match(/[?&]mabun=([^&]*)/) || [])[1] || '', bytes = Buffer.from(raw.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      const q = new TextDecoder('euc-kr').decode(bytes), sex = decodeURIComponent((req.url.match(/[?&]sex=([^&]*)/) || [])[1] || '');
      looks.push({ q, sex, one: u.searchParams.get('one') });
      const rows = LOOK.filter(r => r[1].startsWith(q) && (sex === "('1')" ? r[4] === '수' || r[4] === '거' : r[4] === '암'));
      return send('<p>원하는 말의 마번을 누르십시오.</p>' + table(['마번', '마명', '생산국', '생년', '성별', '부마', '모마'], rows));   // 없으면 머리 줄만
    }
    if (jsp === 's_sire_simul2') { const k = `${u.searchParams.get('hr_name')}|${u.searchParams.get('m_hr_name')}`; return send(MATE[k] || k3page('(0088009) 체중', null)); }
    if (jsp === 's_sire_simul_nick') return send(NICK);
    send((HORSES[no] || {})[jsp] || NONE);
  });
  pub = await serve((req, res) => {
    const u = new URL(req.url, 'http://x'), q = u.searchParams;
    api.push({ meet: q.get('meet'), date: q.get('tr_date'), key: q.get('serviceKey') });
    const all = q.get('meet') === '3' ? G[q.get('tr_date')] || [] : [];
    res.writeHead(200, { 'content-type': 'application/json;charset=UTF-8' });
    res.end(JSON.stringify({ response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { items: +q.get('pageNo') === 1 && all.length ? { item: all } : '', totalCount: all.length } } }));
  });
  config.update({ port: 0, endpoints: { anthropic: cl.url, telegram: tg.url, studbook: sb.url, studbookPaceMs: 2, kraTraining: `${pub.url}/api`, kraTrainingPaceMs: 0 } });
  const secrets = require('../../src/secrets');
  await secrets.load();
  await secrets.set({ anthropicKey: 'sk-ant-test', telegramToken: 'TESTTOKEN' });
  config.update({ telegram: { ownerChatId: 5551, ownerName: '길동' } });
  const app = await require('../../src/main').main();
  return { tg, cl, async stop() {
    await require('../../src/tools/browser').shutdown(true);
    await app.stopAll();
    for (const s of [tg, cl, sb, pub]) { s.srv.closeAllConnections(); s.srv.close(); }
  } };
}
const setKey = v => require('../../src/secrets').set({ dataGoKey: v });
const clean = (txt, where) => { for (const nm of PEOPLE) assert.ok(!txt.includes(nm), `${where}에 ${nm} 이 나옴`); };


module.exports = { start, setKey, clean, docxText, T0, Y, D, TRAINER, KEY, KN, K3_HEAD, SCALE, hits, looks, api };

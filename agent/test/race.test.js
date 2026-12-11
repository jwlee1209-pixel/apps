'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { tempHome, serve, CHROME } = require('./helpers');
const home = tempHome();
process.env.GILNAVI_BROWSER = CHROME;
process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox';
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();

// ── 가짜 말혈통정보: 목록(서울 12/12 1~3R만 링크), 경주 페이지(왼쪽 메뉴·본문·아래 안내문), 2R은 AJAX 로 늦게 그림
const HORSES = { 1: ['스마트빅', '레드호스', '학산스마티', '그레이트파워', '블루호라이즌', '라온카리스걸'], 2: ['프라임록', '해운대파워', '태양의열정', '판타스틱산타', '컴퍼스포스'], 3: ['다르리여왕', '천둥의불꽃', '마이티포인트', '고산봉', '브라운슈거', '캡마왕'] };
const RACES = { '1|2026-12-12': [1, 2, 3], '3|2026-12-13': [1, 2] };
const WDK = { '2026-12-12': '토', '2026-12-13': '일' };
function body(meet, d, no) {
  const venue = meet === '1' ? '서울' : '부경';
  const hs = HORSES[no] || HORSES[1];
  const rows = hs.map((h, i) => `<tr><td>${i + 1}${h}</td><td>한,${2 + (i % 3)},수</td><td>${(i * 7) % 10}</td><td>${60 + i}</td></tr>`).join('');
  return `<p>출전마 분석정보 내역</p><p class=race_title>* ${venue} ${d}(${WDK[d]}) ${no}경주 일반 국6 1200m 별정A</p>
    <h4>경주성적</h4><table><tr><th>마명</th><th>연령</th><th>최근<br>순위</th><th>레이팅</th></tr>${rows}</table>
    <h4>혈통정보</h4><table><tr><th>마명</th><th>부마</th></tr>${hs.map((h, i) => `<tr><td>${i + 1}${h}</td><td>부마${i}</td></tr>`).join('')}</table>
    <h4>최근 10회 성적</h4><table><tr><td>${hs[0]}</td><td>1-2-3</td></tr></table>`;
}
const page = inner => `<!doctype html><html><head><meta charset=utf-8><title>말혈통정보</title></head><body><div id=menu>왼쪽메뉴<br>출전마분석정보<br>경주마 검색</div><div id=main>${inner}</div><div id=foot>개인정보처리방침 | 이메일무단수집거부 | Copyright KRA</div></body></html>`;
let srv, hits = [];
test.before(async () => {
  srv = await serve((req, res) => {
    const u = new URL(req.url, 'http://x');
    hits.push(u.pathname + u.search);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    if (u.pathname.endsWith('s_rc_program_list.jsp')) return res.end(page('<h3>출전마분석정보</h3>' + [1, 2, 3].map(n => `<a href="s_rc_program3.jsp?rc_ilja=2026-12-12&amp;rc_race=${n}&amp;meet=1">2026-12-12 서울 ${n}경주</a>`).join(' ')));
    const meet = u.searchParams.get('meet'), d = u.searchParams.get('rc_ilja'), no = +u.searchParams.get('rc_race');
    const ok = (RACES[`${meet}|${d}`] || []).includes(no);
    if (u.pathname.endsWith('s_rc_program3_data.jsp')) return res.end(body(meet, d, no));
    if (!ok) return res.end(page('<p>조회된 자료가 없습니다.</p>'));
    if (meet === '1' && no === 2) return res.end(page(`<div id=result>불러오는 중...</div><script>setTimeout(function(){var x=new XMLHttpRequest();x.open('GET','s_rc_program3_data.jsp'+location.search);x.onload=function(){document.getElementById('result').innerHTML=x.responseText};x.send()},400)</script>`));
    res.end(page(body(meet, d, no)));
  });
  config.update({ endpoints: { studbook: srv.url, studbookPaceMs: 10 } });
  // ── 가짜 예상기(주인 예상기와 같은 뼈대: #src·#run·#overview·#races section.race·경주별 배당 칸·결과 복사)
  const MODEL = (ver, tag) => `<!doctype html><meta charset=utf-8><title>출마표 예상 ${tag} ${ver}</title>
<textarea id=src></textarea><button id=run>예상하기</button><button id=cp>결과 복사</button>
<section id=overview></section><section id=races></section>
<script>
const C='①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳', MS={스마트빅:'GG',레드호스:'AA',다르리여왕:'AG'};
let R=[];
document.getElementById('run').onclick=()=>{
  const t=document.getElementById('src').value; R=[];
  const re=/^\\* (\\S+) (\\d{4})-(\\d{2})-(\\d{2})\\((.)\\) (\\d+)경주 (.*)$/gm; let m; const heads=[];
  while((m=re.exec(t))) heads.push({m, at:m.index});
  heads.forEach((h,i)=>{ const seg=t.slice(h.at, i+1<heads.length?heads[i+1].at:t.length);
    const hs=[...seg.split('혈통정보')[0].matchAll(/^(\\d+)([가-힣]+)\\t/gm)].map(x=>({no:+x[1],name:x[2]}));
    const sc=hs.map(x=>({...x,s:(x.name.length*7+x.no*${tag === 'C' ? 5 : 3})%11}));
    sc.sort((a,b)=>b.s-a.s||a.no-b.no);
    R.push({title:h.m[1]+' '+(+h.m[3])+'/'+(+h.m[4])+'('+h.m[5]+') '+h.m[6]+'R '+h.m[7].split(' ')[1], sc}); });
  document.getElementById('overview').innerHTML='<table><tr><th>경주</th><th>${tag} 5두</th><th>판단</th></tr>'+R.map(r=>'<tr><td>'+r.title+'</td><td>'+r.sc.slice(0,5).map(x=>C[x.no-1]).join('')+'</td><td>검토</td></tr>').join('')+'</table>';
  document.getElementById('races').innerHTML=R.map((r,i)=>'<section class=race><div class=rmeta><p>'+r.title+'</p></div><table><tr><th>예상</th><th>말</th><th>3착 내</th></tr>'+r.sc.map((x,k)=>'<tr><td>'+(k+1)+'</td><td>'+C[x.no-1]+x.name+'('+(MS[x.name]||'MSTN 없음')+')</td><td>'+(60-k*9)+'%</td></tr>').join('')+'</table><p class=pick>${tag} 5두 '+r.sc.slice(0,5).map(x=>C[x.no-1]+x.name).join(' ')+'</p><textarea class=odds placeholder="단승 배당 또는 인기" data-i='+i+'></textarea><p class=mk></p></section>').join('');
  document.querySelectorAll('textarea.odds').forEach(f=>f.addEventListener('input',()=>{const o=f.value.trim().split(/\\n/).map(l=>l.split(/\\s+/).map(Number)).filter(x=>x[1]).sort((a,b)=>a[1]-b[1]);f.nextElementSibling.textContent='시장 5두 '+o.slice(0,5).map(x=>C[x[0]-1]).join('')+' · 시장보정 5두 '+o.slice(0,5).map(x=>C[x[0]-1]).reverse().join('');}));
};
document.getElementById('cp').onclick=()=>navigator.clipboard.writeText(R.map(r=>r.title+' ${tag} 5두 '+r.sc.slice(0,5).map(x=>C[x.no-1]).join('')).join('\\n'));
</script>`;
  const md = core.dataPath('models');
  fs.mkdirSync(md, { recursive: true });
  fs.writeFileSync(path.join(md, '출마표_예상_S4_v1.1_20261120.html'), MODEL('v1.1', 'OLD'));
  fs.writeFileSync(path.join(md, '출마표_예상_S4_v1.2_20261205.html'), MODEL('v1.2', 'S4'));
  fs.writeFileSync(path.join(md, '출마표_예상_C_v2.0.html'), MODEL('v2.0', 'C'));
});
test.after(async () => { await require('../src/tools/browser').shutdown(true); srv.srv.closeAllConnections(); srv.srv.close(); });

const race = require('../src/tools/race');

test('예상기 파일: 같은 예상기는 가장 새 판만', () => {
  assert.deepEqual(race.models().map(m => m.name), ['출마표_예상_C_v2.0.html', '출마표_예상_S4_v1.2_20261205.html']);
  assert.throws(() => race.saveModel('x.exe', Buffer.from('a')), /html/);
});

test('출전마분석정보 모으기: 목록 + 목록에 없는 날은 1경주부터 확인', { skip: !CHROME }, async () => {
  const r = await race.collect({ from: '2026-12-12', to: '2026-12-13', meets: ['서울', '부경'] });
  assert.deepEqual(r.files.map(f => [f.name, f.races.join(',')]), [['20261212_서울_출전마분석정보.txt', '1,2,3'], ['20261213_부경_출전마분석정보.txt', '1,2']]);
  const t = fs.readFileSync(core.dataPath('races', '20261212_서울_출전마분석정보.txt'), 'utf8');
  assert.match(t, /^==================== 2026-12-12 \(토\) 서울 1경주 ====================\r\n출전마 분석정보 내역\r\n(\r\n)?\* 서울 2026-12-12\(토\) 1경주 일반 국6 1200m 별정A/);
  assert.match(t, /1스마트빅\t한,2,수/);
  assert.match(t, /최근\r\n순위/, '칸 안 줄바꿈 그대로');
  assert.match(t, /2026-12-12 \(토\) 서울 2경주[\s\S]*1프라임록/, 'AJAX 로 늦게 그려진 경주도');
  assert.doesNotMatch(t, /왼쪽메뉴|개인정보처리방침/, '메뉴·안내문 제외');
  assert.ok(hits.some(h => h.includes('meet=3') && h.includes('rc_race=3')), '부경은 목록에 없어 3R까지 확인');
  assert.ok(!hits.some(h => h.includes('2026-12-12') && h.includes('meet=1') && h.includes('rc_race=4')), '서울은 목록대로 3R까지만');
  assert.match(r.text, /5경주를 모았습니다/);
});

test('예상기로 예상·요약·경주 찾기·배당', { skip: !CHROME }, async () => {
  const r = await race.forecast({ use_saved: false, from: '2026-12-12', to: '2026-12-13' });
  assert.equal(r.results.length, 2);
  const s4 = r.results.find(x => /S4/.test(x.model));
  assert.equal(s4.title, '출마표 예상 S4 v1.2');
  assert.equal(s4.races.length, 5);
  assert.match(s4.copy, /서울 12\/12\(토\) 1R 국6 S4 5두 [①-⑳]{5}/);
  assert.equal(s4.overview[0].join('|'), '경주|S4 5두|판단');
  assert.match(s4.races[0].tables[0].map(x => x.join('|')).join('\n'), /①스마트빅\(GG\)/);
  const sum = race.summaryText(r);
  assert.match(sum, /■ 출마표 예상 C v2.0 — 5경주/);
  const d = race.detail({ race: '서울 1경주' });
  assert.match(d, /■ 출마표 예상 C v2.0 — 서울 12\/12\(토\) 1R 국6/);
  assert.match(d, /예상 \| 말 \| 3착 내/);
  assert.throws(() => race.detail({ race: '제주 9경주' }), /찾지 못했습니다/);
  const o = await race.odds({ race: '서울 1경주', win: { 1: 5.5, 2: 9.8, 3: 2.1, 4: 26.5, 5: 4.4, 6: 15.1 } });
  assert.match(o, /시장 5두: ③ ⑤ ① ② ⑥/);
  assert.match(o, /1 \| ③ \| 2.1 \| /);
  assert.match(o, /■ 출마표 예상 S4 v1.2 — 서울 12\/12\(토\) 1R 국6\nS4 5두 [^\n]+\n시장 5두 ③⑤①②⑥ · 시장보정 5두/);
  // 저장된 자료로 다시 계산만
  const again = await race.forecast({ use_saved: true });
  assert.match(again.text, /저장해 둔/);
  // 보고서
  const doc = await require('../src/tools/race-report').build(r);
  const out = path.join(home, 'rep.docx');
  fs.writeFileSync(out, doc.buf);
  const txt = execFileSync('pandoc', ['-t', 'plain', out], { encoding: 'utf8' });
  assert.match(txt, /출마표 예상 S4 v1.2/);
  assert.match(txt, /①스마트빅\(GG\)/);
  assert.match(doc.name, /^경마예상_\d{8}_서울·부경\.docx$/);
});

test('특정 경주만: 그 경주만 모아 계산·보고하고, 이번 주 예상은 그대로 둠', { skip: !CHROME }, async () => {
  const full = fs.readFileSync(core.dataPath('races', '20261212_서울_출전마분석정보.txt'), 'utf8');
  const before = hits.length;
  const r = await race.forecast({ race: ['서울 2경주'], from: '2026-12-12', to: '2026-12-13' });
  const fetched = hits.slice(before).filter(h => h.includes('s_rc_program3.jsp'));
  assert.deepEqual(fetched.map(h => new URLSearchParams(h.split('?')[1]).get('rc_race')), ['2'], '그 경주 한 페이지만 열기');
  assert.deepEqual(r.files.map(f => f.name), ['20261212_서울_2R_출전마분석정보.txt']);
  assert.equal(fs.readFileSync(core.dataPath('races', '20261212_서울_출전마분석정보.txt'), 'utf8'), full, '하루 전체 파일은 덮지 않음');
  for (const x of r.results) { assert.equal(x.races.length, 1); assert.match(x.races[0].title, /서울 12\/12\(토\) 2R/); }
  assert.deepEqual(r.only, ['서울 2경주']);
  const sum = race.summaryText(r);
  assert.match(sum, /2R/);
  assert.doesNotMatch(sum, /1R|3R/, '다른 경주는 요약에 없음');
  const doc = await require('../src/tools/race-report').build(r);
  assert.match(doc.name, /^경마예상_\d{8}_서울2경주\.docx$/);
  // 이번 주 예상(5경주)은 남아 있고 2경주만 새로
  assert.match(race.detail({ race: '서울 3경주' }), /서울 12\/12\(토\) 3R/);
  assert.match(race.detail({ race: '부경 2경주' }), /부경 12\/13\(일\) 2R/);
  // 날짜 없이 ‘부경 1경주’ → 기간 안에서 부경 경주가 있는 가장 가까운 날(12/13)
  const b = await race.forecast({ race: '부경 1경주', from: '2026-12-12', to: '2026-12-13' });
  assert.deepEqual(b.files.map(f => f.name), ['20261213_부경_1R_출전마분석정보.txt']);
  // 지난 예상에서 꺼내기(다시 모으지 않음)
  const n = hits.length;
  const c = await race.forecast({ race: '서울 3경주', use_saved: true });
  assert.equal(hits.length, n, '사이트를 다시 열지 않음');
  assert.match(c.text, /저장해 둔 예상에서 골랐습니다/);
  for (const x of c.results) { assert.equal(x.races.length, 1); assert.equal(x.copy, null); }
  await assert.rejects(race.forecast({ race: '서울 경주' }), /경주 번호를 찾지 못했습니다/);
});

test('비서 두뇌에서 race_forecast: 보고서·요약을 주인에게 보내고 짧은 결과를 돌려줌', { skip: !CHROME }, async () => {
  const sent = [];
  const { Agent } = require('../src/agent');
  const ag = new Agent({ send: async t => sent.push(['text', t]), sendDocument: async (b, n) => sent.push(['doc', n, b.length]), sendPhoto: async () => {}, typing: () => {}, approve: async () => false });
  const r = await ag.exec({ id: 'tu1', name: 'race_forecast', input: { from: '2026-12-12', to: '2026-12-13' } });
  assert.equal(r.tool_use_id, 'tu1');
  assert.ok(!r.is_error, r.content);
  assert.match(r.content, /되풀이하지 말고/);
  assert.equal(sent[0][0], 'doc');
  assert.match(sent[1][1], /■ 출마표 예상 C v2.0/);
  const c = await ag.exec({ id: 'tu2', name: 'race_collect', input: { from: '2026-12-13', to: '2026-12-13', meets: ['부경'] } });
  assert.match(c.content, /2경주를 모았습니다/);
  assert.ok(sent.some(x => x[0] === 'doc' && x[1] === '20261213_부경_출전마분석정보.txt'));
});

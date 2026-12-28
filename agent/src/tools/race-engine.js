'use strict';
// ‘경주예측’ 꼴의 예상 프로그램(다른 도구로 만든 것, 화면 안에 RacingEngine 이 있음)에서 예상을 꺼낸다.
// 단추를 누르지 않고 계산 부분만 부르므로 그 프로그램의 보관 기록은 건드리지 않는다. 계산은 그 프로그램이 하고, 여기서는 받아 적기만 한다.
const fs = require('fs');
const { pathToFileURL } = require('url');
const browser = require('./browser');
const knicks = require('./knicks');
const { kst, WD, log } = require('../core');

const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const circ = n => CIRC[n - 1] || `(${n})`;
const NAME = '경주예측(A)';

// 이 꼴의 파일인지: 큰 파일(20MB 안팎)이라 앞부분만 보고, 본 결과는 기억해 둔다
const seen = new Map();
function is(m) {
  const k = `${m.path}|${m.size}|${m.mtime}`;
  if (!seen.has(k)) {
    let v = false;
    try { const fd = fs.openSync(m.path, 'r'), b = Buffer.alloc(400000); try { v = isBuf(b.subarray(0, fs.readSync(fd, b, 0, b.length, 0))); } finally { fs.closeSync(fd); } } catch {}
    seen.set(k, v);
  }
  return seen.get(k);
}
const isBuf = buf => /RACING_BUNDLE\s*=|RacingEngine\s*=/.test(buf.subarray(0, 400000).toString('utf8'));

// 표시: ‘일치마’(v1.11부터)는 하위권 신호와 종반 빠름, 두 규칙이 같은 말을 고른 것. 한 말에 하나만 붙이므로 맨 앞에 둔다
// 출마표 글의 ‘줄바꿈 없는 빈칸’은 이 프로그램이 못 읽어 보통 빈칸으로 바꿔 넣는다(화면에서 복사해 붙이면 저절로 바뀌는 글자)
const READ = `(text, ex) => {
  if (typeof RacingEngine === 'undefined' || !RacingEngine || typeof RacingEngine.predictRace !== 'function') return null;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null), v = (document.title.match(/v\\d+(\\.\\d+)*/) || [''])[0], out = [];
  for (const race of RacingEngine.parseCards(text.replace(/\\u00a0/g, ' '))) {
    const g = { ver: v, venue: race.venue, date: race.date, no: race.raceNo, dist: num(race.distance), cls: race.classLabel || '', start: race.scheduledTime || '' };
    const opt = { excludedNumbers: (ex || {})[race.raceNo] || [] };
    try {
      const p = RacingEngine.predictRace(race, { ...opt, variant: 'baseline' }), on = p.runners.filter(h => !h.excluded);
      let d10 = null, w = null;
      try { d10 = RacingEngine.predictRace(race, { ...opt, variant: 'distance10' }).selectedNumbers; } catch (e) {}
      try { if (typeof KRAOutsider !== 'undefined') w = KRAOutsider.select(race, p); } catch (e) {}
      const why = {}; for (const r of (w && w.rows) || []) why[r.number] = (r.reasons || []).slice(0, 2);
      const u = (w && w.watch) || {};
      out.push({ ...g, run: on.map(h => ({ no: h.number, name: h.name, score: num(h.score), p3: num(h.classifierScore), bv: num(h.bv), cd: num(h.cd) })), five: p.selectedNumbers, d10,
        extra: [...(u.match ? [[u.match, '일치마']] : []), ...(u.six || []).map(n => [n, 'A 6위']), ...(u.rule || []).map(n => [n, '하위권 신호']), ...(u.end || []).map(n => [n, '종반 빠름'])], why, noHist: !race.runners.some(h => (h.history || []).length) });
    } catch (e) { out.push({ ...g, error: String((e && e.message) || e).slice(0, 160) }); }
  }
  return out;
}`;
async function read(file, text, ex) {
  await browser.gotoTrusted(pathToFileURL(file).href);
  const out = await browser.evalTrusted(`(${READ})(${JSON.stringify(text)}, ${JSON.stringify(ex || {})})`, 120000);
  if (!out) throw new Error('이 프로그램에서 계산 부분(RacingEngine)을 찾지 못했습니다');
  for (const r of out) {
    r.extra = (r.extra || []).filter(([n], i, a) => a.findIndex(x => x[0] === n) === i);
    for (const k of Object.keys(r.why || {})) r.why[k] = r.why[k].map(s => String(s).replace(/능검/g, '주행심사'));
    if (r.noHist) log('경주예측: 최근 10회 성적을 읽지 못함', r.date, r.venue, r.no);
  }
  return out;
}

const name = h => { const k = knicks.find({ name: h.name }); return `${circ(h.no)}${h.name}${k && k.mstn ? `(${k.mstn})` : ''}`; };
const wd = d => WD[kst(new Date(`${d}T00:00:00+09:00`)).wd];
// 경마 예상(race_forecast)에 다른 예상기와 나란히 놓을 꼴로
async function run(m, text) {
  const list = await read(m.path, text), races = [], copy = [];
  const ver = (list[0] || {}).ver || '';
  for (const r of list) {
    const title = `${r.venue} ${+r.date.slice(5, 7)}/${+r.date.slice(8, 10)}(${wd(r.date)}) ${r.no}R ${[r.cls, r.dist ? r.dist + 'm' : ''].filter(Boolean).join(' ')}`;
    if (r.error) { races.push({ title, tables: [], lines: [title, `계산하지 못함: ${r.error}`] }); continue; }
    const five = `A 5두 ${r.five.map(circ).join('')}`, ex = r.extra.length ? ` · 추가 후보 ${r.extra.map(([n, w]) => `${circ(n)}(${w})`).join(' ')}` : '', d10 = r.d10 ? ` · 동일거리판 5두 ${r.d10.map(circ).join('')}` : '';
    copy.push(`${title} ${five}${ex}`);
    races.push({ title, lines: [title, five + ex + d10], tables: [[['A 순위', '말', 'A 점수', 'BV(정확도)', '표시'], ...r.run.map((h, i) => [String(i + 1), name(h), h.score == null ? '-' : h.score.toFixed(1), h.bv == null ? '-' : `${Math.round(h.bv)}${h.cd == null ? '' : `(${h.cd.toFixed(2)})`}`, [i < 5 ? '선발' : '', ...r.extra.filter(([n]) => n === h.no).map(([, w]) => w), ...((r.why || {})[h.no] || [])].filter(Boolean).join(' · ')])]] });
  }
  return { model: m.name, title: `경주예측 ${ver}`.trim(), overview: [['경주', 'A 5두', '추가 후보'], ...list.filter(r => !r.error).map((r, i) => [races[list.indexOf(r)].title, r.five.map(circ).join(''), r.extra.map(([n, w]) => `${circ(n)} ${w}`).join(' ')])], races, copy: copy.length ? copy.join('\n') : null };
}

module.exports = { NAME, is, isBuf, read, run, READ };

'use strict';
// 예약 작업·알림. 한국 시간 기준. 일정이 지나 PC 가 꺼져 있었으면 6시간 안의 것만 늦게라도 한 번 실행한다.
const crypto = require('crypto');
const { dataPath, readJson, writeJson, parseTime, kst, p2, WD, KST_MS, fmtKst, note } = require('../core');

const FILE = () => dataPath('schedules.json');
const load = () => readJson(FILE(), []);
const save = l => writeJson(FILE(), l);
const DAYMAP = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6, sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function atKst(y, m, d, h, mi) { return Date.UTC(y, m - 1, d, h, mi) - KST_MS; }
function nextOf(it, after) {
  const r = it.repeat;
  if (!r) return null;
  const [h, mi] = r.time.split(':').map(Number);
  const k = kst(new Date(after));
  for (let i = 0; i < 400; i++) {
    const base = new Date(Date.UTC(k.y, k.m - 1, k.d + i));
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate(), wd = base.getUTCDay();
    const t = atKst(y, m, d, h, mi);
    if (t <= after) continue;
    if (r.type === 'daily') return t;
    if (r.type === 'weekdays' && wd >= 1 && wd <= 5) return t;
    if (r.type === 'weekly' && (r.days || []).includes(wd)) return t;
    if (r.type === 'monthly' && d === r.day) return t;
  }
  return null;
}
function describe(it) {
  const r = it.repeat;
  const when = !r ? fmtKst(new Date(it.next)) : r.type === 'daily' ? `매일 ${r.time}` : r.type === 'weekdays' ? `평일 ${r.time}` :
    r.type === 'weekly' ? `매주 ${(r.days || []).map(d => WD[d]).join('·')} ${r.time}` : `매달 ${r.day}일 ${r.time}`;
  return `${it.id} | ${when} | ${it.kind === 'remind' ? '알림' : '작업'}: ${it.text}${r ? ` (다음: ${fmtKst(new Date(it.next))})` : ''}`;
}

function add({ kind = 'remind', text, at, repeat, time, days, day } = {}) {
  if (!text) throw new Error('내용(text)을 주세요');
  if (!['remind', 'task'].includes(kind)) throw new Error("kind 는 'remind'(알림만) 또는 'task'(그때 비서가 일하기)");
  const list = load();
  if (list.length >= 50) throw new Error('예약은 50개까지입니다. 안 쓰는 것을 지워 주세요.');
  const it = { id: 's' + crypto.randomBytes(3).toString('hex'), kind, text: String(text).slice(0, 500), created: Date.now() };
  if (repeat) {
    if (!/^\d{1,2}:\d{2}$/.test(time || '')) throw new Error('반복 예약은 time(HH:MM)이 필요합니다');
    const [hh, mm] = time.split(':');
    it.repeat = { type: repeat, time: `${p2(+hh)}:${mm}` };
    if (repeat === 'weekly') {
      it.repeat.days = [].concat(days || []).map(x => (typeof x === 'number' ? x : DAYMAP[String(x).trim().toLowerCase().slice(0, String(x).match(/^[a-z]/i) ? 3 : 1)])).filter(x => x >= 0 && x <= 6);
      if (!it.repeat.days.length) throw new Error('매주 반복은 요일(days)이 필요합니다');
    } else if (repeat === 'monthly') {
      it.repeat.day = Math.max(1, Math.min(31, +day || 1));
    } else if (!['daily', 'weekdays'].includes(repeat)) throw new Error("repeat 은 daily·weekdays·weekly·monthly 중 하나");
    it.next = nextOf(it, Date.now());
  } else {
    const t = parseTime(at);
    if (!t) throw new Error('at 은 YYYY-MM-DDTHH:MM(한국 시간) 형식');
    if (t.getTime() < Date.now() - 60e3) throw new Error('이미 지난 시각입니다');
    it.next = t.getTime();
  }
  list.push(it);
  save(list);
  note('예약', describe(it));
  return '예약했습니다: ' + describe(it);
}
function listText() {
  const l = load().sort((a, b) => a.next - b.next);
  return l.length ? l.map(describe).join('\n') : '예약된 것이 없습니다.';
}
function remove({ id }) {
  const l = load();
  const i = l.findIndex(x => x.id === id);
  if (i < 0) throw new Error('그런 예약이 없습니다: ' + id);
  const [it] = l.splice(i, 1);
  save(l);
  return '지웠습니다: ' + describe(it);
}
// 때가 된 것들을 돌려주고 다음 시각을 정한다
function due(now = Date.now()) {
  const l = load();
  const out = [];
  let changed = false;
  for (const it of l) {
    if (!it.next || it.next > now) continue;
    const late = now - it.next > 6 * 3600e3;
    if (!late) out.push({ ...it, late: now - it.next > 5 * 60e3 });
    if (it.repeat) it.next = nextOf(it, now); else it.done = true;
    changed = true;
  }
  if (changed) save(l.filter(x => !x.done && x.next));
  return out;
}

module.exports = { add, listText, remove, due, nextOf, describe };

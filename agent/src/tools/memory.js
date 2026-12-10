'use strict';
// 비서 메모: 주인이 기억해 달라고 한 것(선호·자주 쓰는 정보). 시스템 안내에 붙는다.
const { dataPath, readJson, writeJson } = require('../core');
const FILE = () => dataPath('memory.json');
const list = () => readJson(FILE(), []);
function add({ text }) {
  const t = String(text || '').trim().slice(0, 300);
  if (!t) throw new Error('기억할 내용을 주세요');
  if (/(비밀번호|password|카드\s*번호|cvc|주민|계좌\s*번호|인증\s*번호)/i.test(t)) throw new Error('비밀번호·카드·계좌·주민번호 같은 것은 기억하지 않습니다.');
  const l = list();
  if (l.includes(t)) return '이미 기억하고 있습니다.';
  if (l.length >= 60) throw new Error('메모가 가득 찼습니다(60개). 안 쓰는 것을 지워 주세요.');
  l.push(t);
  writeJson(FILE(), l);
  return `기억했습니다(${l.length}번).`;
}
function remove({ n }) {
  const l = list();
  const i = +n - 1;
  if (!(i >= 0 && i < l.length)) throw new Error('그런 번호가 없습니다');
  const [t] = l.splice(i, 1);
  writeJson(FILE(), l);
  return `지웠습니다: ${t}`;
}
const text = () => list().map((t, i) => `${i + 1}. ${t}`).join('\n');
module.exports = { list, add, remove, text };

'use strict';
// 안전장치: 프로그램이 직접 막거나 승인을 받는 규칙(모델 판단과 상관없이 항상 적용)
const dns = require('dns').promises;
const net = require('net');

// 되돌리기 어려운 마지막 단계 버튼 — 누르기 전에 주인 승인
const FINAL_KO = [
  /^(예약|신청|결제|구매|주문|제출|전송|확정|송금|이체|충전|가입|발권|예매)$/,
  /(결제|구매|주문|구입|예매|발권)\s*(하기|완료|진행|요청)?$/,
  /예약\s*(하기|확정|완료|신청|접수|요청)$/,
  /신청\s*(하기|완료|접수)$/,
  /(보내기|전송|제출|확정)(\s*하기)?$/,
  /(삭제|탈퇴|취소|해지)\s*하기$/, /예약\s*취소/, /동의\s*하고/, /가입\s*하기/,
  /(송금|이체|충전|후원|기부)/,
];
const FINAL_EN = /\b(pay|payment|purchase|buy|order|checkout|check out|book|reserve|reservation|confirm|submit|send|place order|delete|remove account|sign up|subscribe|donate|transfer)\b/i;
function isFinalAction(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 80) return false;
  return FINAL_KO.some(r => r.test(t)) || FINAL_EN.test(t);
}

// 비밀번호·카드·인증번호·주민번호 칸에는 입력하지 않는다
const SECRET_HINT = /(password|passwd|passcode|pwd|비밀\s*번호|비번|card|카드|cvc|cvv|security\s*code|유효\s*기간|expir|otp|one-?time|인증\s*번호|인증\s*코드|verification\s*code|auth\s*code|주민|resident|ssn|social\s*security|계좌\s*번호|account\s*number|routing|iban|pin\b|핀\s*번호|간편\s*비밀)/i;
function isSecretField(m = {}) {
  const type = String(m.type || '').toLowerCase();
  if (type === 'password') return true;
  const ac = String(m.autocomplete || '').toLowerCase();
  if (/cc-|current-password|new-password|one-time-code/.test(ac)) return true;
  const hay = [m.name, m.id, m.placeholder, m.label, m.aria, m.title].filter(Boolean).join(' ');
  return SECRET_HINT.test(hay);
}

// 기차표(코레일·SRT): 조회만. 예매·결제·로그인은 막는다(매크로 의심 시 회원 정지 위험)
const TRAIN_HOSTS = /(^|\.)(letskorail\.com|korail\.com|srail\.kr|srail\.co\.kr)$/i;
const TRAIN_BLOCK = /(예매|예약|결제|발권|구매|구입|좌석\s*선택|승차권\s*구|로그인|login|book|reserve|purchase|pay)/i;
const TRAIN_LOGIN_FIELD = /(회원\s*번호|아이디|멤버십|membership|login|user\s*id|\bid\b)/i;
const isTrainHost = h => TRAIN_HOSTS.test(String(h || ''));
function trainClickBlocked(text) { return TRAIN_BLOCK.test(String(text || '')); }
function trainTypeBlocked(m = {}) {
  return TRAIN_LOGIN_FIELD.test([m.name, m.id, m.placeholder, m.label, m.aria].filter(Boolean).join(' '));
}

// 내 컴퓨터·집 안 네트워크 주소로는 가지 않는다(설정 화면 등 보호)
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    if (s === '::1' || s === '::') return true;
    if (s.startsWith('::ffff:')) return isPrivateIp(s.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb)/.test(s);
  }
  return true;
}
async function checkPublicUrl(u) {
  let url;
  try { url = new URL(u); } catch { throw new Error('주소 형식이 맞지 않습니다'); }
  if (!/^https?:$/.test(url.protocol)) throw new Error('http(s) 주소만 열 수 있습니다');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (process.env.GILNAVI_ALLOW_LOCAL === '1') return url;
  if (/^localhost$/i.test(host) || host.endsWith('.localhost') || host.endsWith('.local')) throw new Error('내 컴퓨터·집 안 주소는 열 수 없습니다');
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(x => x.address);
  if (!ips.length || ips.some(isPrivateIp)) throw new Error('내 컴퓨터·집 안 주소는 열 수 없습니다');
  return url;
}

module.exports = { isFinalAction, isSecretField, isTrainHost, trainClickBlocked, trainTypeBlocked, isPrivateIp, checkPublicUrl };

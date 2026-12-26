// ───────────────────────── Claude API 쓴 양 ─────────────────────────
// 웹 판에서 내 키로 물을 때만 센다. 값: 100만 토큰에 달러(2026-12-25 공식 요금표, 10만 토큰 이하 요청)
const MODELS = {
  quick: { id: 'claude-haiku-5-5', name: 'Haiku 5.5', in: 0.1, out: 0.5 },
  default: { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', in: 2, out: 10 },
};
function addUse(use, month, tier, inTok, outTok) {
  const u = use && typeof use === 'object' ? use : {};
  const m = u[month] = Object.assign({ n: 0, qi: 0, qo: 0, di: 0, do: 0 }, u[month]);
  m.n++;
  if (tier === 'default') { m.di += inTok | 0; m.do += outTok | 0; } else { m.qi += inTok | 0; m.qo += outTok | 0; }
  for (const k of Object.keys(u).sort().slice(0, -12)) delete u[k];   // 열두 달만
  return u;
}
const costOf = m => (m ? (m.qi * MODELS.quick.in + m.qo * MODELS.quick.out + m.di * MODELS.default.in + m.do * MODELS.default.out) / 1e6 : 0);
const costLabel = usd => (usd < 0.01 ? '0.01달러 미만' : `약 ${usd < 1 ? usd.toFixed(2) : usd.toFixed(1)}달러`);

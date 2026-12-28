// 번역 일꾼(앱 안 번역기): 모질라 파이어폭스 번역의 모형 둘을 이 기기 안에서 잇달아 돌린다. 외국어→영어→우리말, 우리말→영어→외국어(바로 옮기는 작은 모형은 없다)
//  나란히 일본어의 것을 옮기고(인도네시아어→영어만 OPUS-MT), 가운데의 영어를 손보는 자리(fix)를 냈다. 모형은 ONNX 로 바꾼 것을 쓴다(원래 실행기는 메모리를 1.5GB 나 쓴다. 이 방식은 0.4GB 안팎)
//  글 → 낱말 조각(SentencePiece unigram: 점수의 합이 가장 큰 나눔) → 인코더 → 한 조각씩 고르기 → 글
//  받는 말  { kit: { ort, wasm, je, jd, js, jw, jt, ke, kd, ks, kw, kt, fix } } (j 첫 모형, k 둘째 모형: e 인코더, d 디코더, s 조각의 점수, w 조각의 번호, t 나오는 조각의 번호. fix { any, horse }: [정규식, 글] 들)
//           { id, t: [글…], h 말(馬) 자리인지 }      보내는 말  { ready, ms } · { id, k: [나온 글…], e: [가운데의 영어…] } · { fail }
class Pieces {
  // tsv '조각<탭>점수' 줄들, ids { 조각: 번호 } 넣는 쪽, json { 조각: 번호 } 나오는 쪽
  constructor(tsv, ids, json) {
    this.all = JSON.parse(ids); this.id = new Map(); this.at = []; this.max = 1; let low = 0;
    for (const l of tsv.split('\n')) {
      const [p, s] = l.split('\t'), v = +s;
      if (!p || s === undefined || /^<0x[0-9A-F]{2}>$/.test(p) || /^(?:<\/s>|<unk>|<s>|<pad>|__\w+__)$/.test(p)) continue;
      this.id.set(p, [this.all[p] === undefined ? 1 : this.all[p], v]); if (p.length > this.max) this.max = p.length; if (v < low) low = v;
    }
    this.unk = low - 10;
    const out = JSON.parse(json);
    for (const p in out) this.at[out[p]] = p;
    this.pad = this.at.length - 1;                                       // 맨 끝은 <pad>: 첫 조각을 고를 때 앞말 대신 넣는다
  }
  encode(text) {
    const s = '▁' + String(text).normalize('NFKC').replace(/[\s\u200b]+/g, ' ').trim().replace(/ /g, '▁'), n = s.length, best = new Float64Array(n + 1).fill(-1e18), from = new Int32Array(n + 1), get = new Array(n + 1);
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] < -1e17) continue;
      const c = s.codePointAt(i) > 0xffff ? 2 : 1;
      let one = false;
      for (let k = Math.min(this.max, n - i); k > 0; k--) {
        const g = this.id.get(s.slice(i, i + k));
        if (!g) continue;
        if (k === c) one = true;
        if (best[i] + g[1] > best[i + k]) { best[i + k] = best[i] + g[1]; from[i + k] = i; get[i + k] = [g[0]]; }
      }
      if (!one && best[i] + this.unk > best[i + c]) { best[i + c] = best[i] + this.unk; from[i + c] = i; get[i + c] = [...new TextEncoder().encode(s.slice(i, i + c))].map(b => this.all[`<0x${b.toString(16).toUpperCase().padStart(2, '0')}>`] || 1); }      // 모르는 글자는 바이트로
    }
    const out = [];
    for (let i = n; i > 0; i = from[i]) out.unshift(...get[i]);
    return out;
  }
  decode(ids) {
    let t = '', b = [];
    const put = () => { if (b.length) { t += new TextDecoder().decode(Uint8Array.from(b)); b = []; } };
    for (const i of ids) { const p = this.at[i] || '', m = /^<0x([0-9A-F]{2})>$/.exec(p); if (m) b.push(parseInt(m[1], 16)); else { put(); t += p; } }
    put();
    return t.replace(/▁/g, ' ').trim();
  }
}
class Nmt {
  constructor(ort, enc, dec, P) { Object.assign(this, { ort, enc, dec, P }); }
  async run(text) {
    const { ort, P } = this, ids = [...P.encode(text).slice(0, 400), 0], I = d => new ort.Tensor('int64', BigInt64Array.from(d, BigInt), [1, d.length]), F = (n, d) => new ort.Tensor('float32', new Float32Array(0), [1, 1, n, d]);
    const mask = I(ids.map(() => 1)), h = (await this.enc.run({ input_ids: I(ids), attention_mask: mask })).last_hidden_state, no = new ort.Tensor('bool', Uint8Array.of(0), [1]), out = [], most = Math.ceil(ids.length * 2.5) + 8;
    const past = {};
    const L = this.dec.inputNames.filter(x => /^past_key_values\.\d+\.decoder\.key$/.test(x)).length, d = h.dims, W = d.length > 3 ? d[1] * d[3] : d[2];      // 층의 수 + 1(마지막은 몇 번째 낱말인지). 인도네시아어로 옮기는 모형은 작아서 층도 너비도 다르다
    for (let i = 0; i < L; i++) past[`past_key_values.${i}.decoder.key`] = F(0, i < L - 1 ? W : 1);
    for (let t = P.pad; out.length < most;) {
      const o = await this.dec.run({ input_ids: I([t]), encoder_attention_mask: mask, encoder_hidden_states: h, use_cache_branch: no, ...past }), l = o.logits.data;
      t = 0;
      for (let i = 1; i < P.pad; i++) if (l[i] > l[t]) t = i;
      if (!t) break;                                                    // </s>
      out.push(t);
      if (out.length > 24 && loops(out)) { out.length -= 16; break; }   // 같은 말을 끝없이 되풀이하면 그만둔다
      for (let i = 0; i < L; i++) past[`past_key_values.${i}.decoder.key`] = o[`present.${i}.decoder.key`];
    }
    return P.decode(out);
  }
}
// ── 인도네시아어 → 영어: 이 짝은 모질라의 모형이 없어 Helsinki-NLP 의 OPUS-MT(Marian)를 쓴다. 조각의 점수는 SentencePiece 파일(.spm)에서 바로 읽는다
function spm(buf) {                                                      // ModelProto.pieces(1) = { piece 1, score 2(float) }
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = [];
  let i = 0;
  const vint = () => { let r = 0, s = 1; for (;;) { const b = buf[i++]; r += (b & 127) * s; if (b < 128) return r; s *= 128; } };
  const skip = w => { if (w === 0) vint(); else if (w === 1) i += 8; else if (w === 5) i += 4; else { const n = vint(); i += n; } };
  while (i < buf.length) {
    const t = vint();
    if (t >> 3 !== 1 || (t & 7) !== 2) { skip(t & 7); continue; }
    const n = vint(), end = i + n;
    let p = '', s = 0;
    while (i < end) { const u = vint(); if (u >> 3 === 1) { const k = vint(); p = new TextDecoder().decode(buf.subarray(i, i + k)); i += k; } else if (u >> 3 === 2) { s = d.getFloat32(i, true); i += 4; } else skip(u & 7); }
    i = end;
    out.push([p, s]);
  }
  return out;
}
class Opus {
  constructor(ort, enc, dec, sp, vocab) {
    Object.assign(this, { ort, enc, dec, v: JSON.parse(vocab) });
    this.at = []; for (const p in this.v) this.at[this.v[p]] = p;
    this.id = new Map(); this.max = 1; let low = 0;
    for (const [p, s] of spm(sp)) { if (/^<.*>$/.test(p)) continue; this.id.set(p, s); if (p.length > this.max) this.max = p.length; if (s < low) low = s; }
    this.unk = low - 10; this.pad = this.v['<pad>'];
  }
  encode(text) {
    const s = '▁' + String(text).normalize('NFKC').replace(/[\s\u200b]+/g, ' ').trim().replace(/ /g, '▁'), n = s.length, best = new Float64Array(n + 1).fill(-1e18), from = new Int32Array(n + 1), out = [];
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] < -1e17) continue;
      const c = s.codePointAt(i) > 0xffff ? 2 : 1;
      let one = false;
      for (let k = Math.min(this.max, n - i); k > 0; k--) { const g = this.id.get(s.slice(i, i + k)); if (g === undefined) continue; if (k === c) one = true; if (best[i] + g > best[i + k]) { best[i + k] = best[i] + g; from[i + k] = i; } }
      if (!one && best[i] + this.unk > best[i + c]) { best[i + c] = best[i] + this.unk; from[i + c] = i; }
    }
    for (let i = n; i > 0; i = from[i]) { const x = this.v[s.slice(from[i], i)]; out.unshift(x === undefined ? 1 : x); }
    return out;
  }
  async run(text) {
    const { ort } = this, ids = [...this.encode(text).slice(0, 300), 0], I = d => new ort.Tensor('int64', BigInt64Array.from(d, BigInt), [1, d.length]), mask = I(ids.map(() => 1)), h = (await this.enc.run({ input_ids: I(ids), attention_mask: mask })).last_hidden_state, out = [], most = Math.ceil(ids.length * 2.2) + 16, past = {};
    for (let i = 0; i < 6; i++) for (const a of ['decoder', 'encoder']) for (const b of ['key', 'value']) past[`past_key_values.${i}.${a}.${b}`] = new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 64]);
    for (let t = this.pad, step = 0; out.length < most; step++) {
      const o = await this.dec.run({ input_ids: I([t]), encoder_attention_mask: mask, encoder_hidden_states: h, use_cache_branch: new ort.Tensor('bool', Uint8Array.of(step ? 1 : 0), [1]), ...past }), l = o.logits.data;
      t = 0;
      for (let i = 2; i < this.pad; i++) if (l[i] > l[t]) t = i;          // 0 끝, 1 모르는 조각(고르지 않는다)
      if (!t) break;
      out.push(t);
      if (out.length > 24 && loops(out)) { out.length -= 16; break; }
      for (let i = 0; i < 6; i++) for (const b of ['key', 'value']) { past[`past_key_values.${i}.decoder.${b}`] = o[`present.${i}.decoder.${b}`]; if (!step) past[`past_key_values.${i}.encoder.${b}`] = o[`present.${i}.encoder.${b}`]; }
    }
    return out.map(i => this.at[i] || '').join('').replace(/▁/g, ' ').trim();
  }
}
// 끝 스물네 조각이 여덟 조각 아래의 같은 토막을 세 번 넘게 되풀이한 것인지
function loops(a) { const e = a.slice(-24); for (let k = 1; k <= 8; k++) if (e.every((x, i) => i < k || x === e[i - k])) return true; return false; }

let J = null, K = null, fix = { any: [], horse: [] }, busy = Promise.resolve();
const mend = (s, h) => [...(h ? fix.horse : []), ...fix.any].reduce((t, [re, to]) => t.replace(re, to), s);
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url);
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  const mk = async n => { const s = await ort.InferenceSession.create(new Uint8Array(k[n]), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }); k[n] = null; return s; }, T = b => new TextDecoder().decode(b);
  J = k.jt ? new Nmt(ort, await mk('je'), await mk('jd'), new Pieces(T(k.js), T(k.jw), T(k.jt))) : new Opus(ort, await mk('je'), await mk('jd'), new Uint8Array(k.js), T(k.jw));      // jt 가 없으면 OPUS-MT
  K = new Nmt(ort, await mk('ke'), await mk('kd'), new Pieces(T(k.ks), T(k.kw), T(k.kt)));
  if (k.fix) fix = Object.assign(fix, k.fix);
  await K.run(await J.run('OK.'));
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
self.onmessage = e => {
  const m = e.data, bad = x => postMessage({ fail: String((x && x.message) || x) });
  if (m.kit) boot(m.kit).catch(bad);
  else if (m.t) busy = busy.then(async () => { const en = [], ko = []; for (const x of m.t) { const a = m.only === 'b' ? x : await J.run(x); en.push(a); if (m.only !== 'a') ko.push(await K.run(mend(a, m.h))); } postMessage({ id: m.id, k: ko, e: en }); }).catch(bad);      // only 'a' 영어까지만 · 'b' 영어에서부터
};

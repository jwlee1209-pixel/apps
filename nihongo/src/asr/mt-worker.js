// 번역 일꾼(앱 안 번역기): 모질라 파이어폭스 번역의 일→영, 영→한 모형을 이 기기 안에서 잇달아 돌린다(일→한을 바로 옮기는 작은 모형은 없다)
//  모형은 ONNX 로 바꾼 것을 쓴다. 원래 실행기(Bergamot)는 두 모형에 메모리를 1.5GB 나 써서 휴대폰이 견디지 못한다(이 방식은 0.4GB 안팎)
//  글 → 낱말 조각(SentencePiece unigram: 점수의 합이 가장 큰 나눔) → 인코더 → 한 조각씩 고르기 → 글
//  받는 말  { kit: { ort, wasm, je, jd, js, jw, jt, ke, kd, ks, kw, kt } } (e 인코더, d 디코더, s 조각의 점수, w 조각의 번호, t 나오는 조각의 번호) · { id, t: [일본어…] }   보내는 말 { ready, ms } · { fail } · { id, k: [우리말…], e: [영어…] }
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
    for (let i = 0; i < 5; i++) past[`past_key_values.${i}.decoder.key`] = F(0, i < 4 ? 384 : 1);
    for (let t = P.pad; out.length < most;) {
      const o = await this.dec.run({ input_ids: I([t]), encoder_attention_mask: mask, encoder_hidden_states: h, use_cache_branch: no, ...past }), l = o.logits.data;
      t = 0;
      for (let i = 1; i < P.pad; i++) if (l[i] > l[t]) t = i;
      if (!t) break;                                                    // </s>
      out.push(t);
      if (out.length > 24 && loops(out)) { out.length -= 16; break; }   // 같은 말을 끝없이 되풀이하면 그만둔다
      for (let i = 0; i < 5; i++) past[`past_key_values.${i}.decoder.key`] = o[`present.${i}.decoder.key`];
    }
    return P.decode(out);
  }
}
// 끝 스물네 조각이 여덟 조각 아래의 같은 토막을 세 번 넘게 되풀이한 것인지
function loops(a) { const e = a.slice(-24); for (let k = 1; k <= 8; k++) if (e.every((x, i) => i < k || x === e[i - k])) return true; return false; }

let J = null, K = null, busy = Promise.resolve();
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url);
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  const mk = async n => { const s = await ort.InferenceSession.create(new Uint8Array(k[n]), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }); k[n] = null; return s; }, T = b => new TextDecoder().decode(b);
  J = new Nmt(ort, await mk('je'), await mk('jd'), new Pieces(T(k.js), T(k.jw), T(k.jt)));
  K = new Nmt(ort, await mk('ke'), await mk('kd'), new Pieces(T(k.ks), T(k.kw), T(k.kt)));
  await K.run(await J.run('はい。'));
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
self.onmessage = e => {
  const m = e.data, bad = x => postMessage({ fail: String((x && x.message) || x) });
  if (m.kit) boot(m.kit).catch(bad);
  else if (m.t) busy = busy.then(async () => { const en = [], ko = []; for (const x of m.t) { en.push(await J.run(x)); ko.push(await K.run(en[en.length - 1])); } postMessage({ id: m.id, k: ko, e: en }); }).catch(bad);
};

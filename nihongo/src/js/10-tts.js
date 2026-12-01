// ───────────────────────── 일본어 소리(기기의 음성 합성) ─────────────────────────
// 기기에 일본어 목소리가 있으면 그것으로 읽는다. 없으면 lang=ja-JP 만 맞추어 기기에 맡긴다.
const TTS = {
  ok: typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined',
  voice: null, checked: false, cur: null,
  pick() {
    if (!this.ok) return;
    const vs = speechSynthesis.getVoices() || [];
    const ja = vs.filter(v => /^ja([-_]|$)/i.test(v.lang));
    this.voice = ja.find(v => /google|kyoko|o-ren|nanami|haruka|ayumi/i.test(v.name)) || ja[0] || null;
    this.checked = this.checked || vs.length > 0;
  },
  init() {
    this.t0 = Date.now();
    if (!this.ok) return;
    this.pick();
    try { speechSynthesis.addEventListener('voiceschanged', () => this.pick()); } catch (e) { /* 옛 브라우저 */ }
  },
  // 일본어 목소리를 찾았나(목록을 아직 못 받았으면 null)
  hasJa() { if (!this.ok) return false; this.pick(); return this.voice ? true : this.checked || Date.now() - (this.t0 || 0) > 2500 ? false : null; },
  speak(text, { rate, onend } = {}) {
    if (!this.ok || !text) { if (onend) onend(); return false; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      if (this.voice) u.voice = this.voice;
      u.rate = rate || store.settings.rate || 0.9;
      u.onend = u.onerror = () => { if (this.cur === u) this.cur = null; if (onend) onend(); };
      this.cur = u;
      speechSynthesis.speak(u);
      return true;
    } catch (e) { if (onend) onend(); return false; }
  },
  stop() { if (this.ok) try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ } },
};
// 소리 내기: 낱말은 가나 읽기로(한자 읽기를 틀리지 않게), 문장은 표기 그대로
const sayWord = w => TTS.speak(w.kana);
const saySent = s => TTS.speak(sentSpeak(s));
const sayJa = markup => TTS.speak(furiSpeak(markup));
// 소리 단추
function sayBtn(fn, { big = false, label = '듣기' } = {}) {
  const b = h('button', { class: 'say' + (big ? ' say--big' : ''), type: 'button', 'aria-label': label, html: ic('sound'), onclick: e => { e.stopPropagation(); b.classList.add('on'); fn(); setTimeout(() => b.classList.remove('on'), 600); } });
  return b;
}

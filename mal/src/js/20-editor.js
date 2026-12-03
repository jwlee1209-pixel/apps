// ── 공책(편집기): 투명한 textarea 위에 쓰고, 아래 <pre> 가 색칠해서 보여 준다
const OPENERS = /^(if|repeat|while|for|fun|function|class|try)\b/;
const MIDDLES = /^(else|elif|catch|finally)\b/;

const Editor = {
  init() {
    this.ed = $('#ed'); this.ta = $('#code'); this.hl = $('#hl'); this.nums = $('#nums');
    this.page = $('#page'); this.marks = $('#marks'); this.curLine = $('#curLine'); this.gut = $('.ed__gut');
    this.hl.classList.add('hl');
    this.lineCount = 0;
    this.err = null;
    this.onChange = () => {};
    this.canvas = document.createElement('canvas').getContext('2d');
    const ta = this.ta;
    ta.addEventListener('input', e => {
      this.render(); this.clearError(true); this.onChange();
      // end·else 를 다 치면 짝이 되는 줄에 맞춰 내어 쓴다(글자가 들어간 뒤에 보아야 정확)
      if (e.inputType === 'insertText' && e.data && /^[a-z]$/.test(e.data) && !e.isComposing) this.autoDedent();
    });
    ta.addEventListener('keydown', e => this.key(e));
    ta.addEventListener('scroll', () => { ta.scrollTop = 0; ta.scrollLeft = 0; });
    document.addEventListener('selectionchange', () => { if (document.activeElement === ta) this.caret(); });
    ta.addEventListener('click', () => this.caret());
    ta.addEventListener('focus', () => this.caret());
    new ResizeObserver(() => this.fit()).observe(this.ed);
  },
  get value() { return this.ta.value; },
  set(text) {
    this.ta.value = text;
    this.clearError();
    this.render();
    this.ta.setSelectionRange(0, 0);
    this.ed.scrollTop = 0; this.ed.scrollLeft = 0;
    this.caret();
  },
  render() {
    const v = this.ta.value;
    this.hl.innerHTML = hlCode(v) + '\n ';
    const n = v.split('\n').length;
    if (n !== this.lineCount) {
      this.lineCount = n;
      let s = '';
      for (let i = 1; i <= n; i++) s += `<div>${i}</div>`;
      this.nums.innerHTML = s;
      if (this.err) this.markGutter();
    }
    this.fit();
  },
  fit() {
    const ta = this.ta, page = this.page;
    // 페이지 크기는 그대로 둔 채 재야 스크롤이 튀지 않는다
    ta.style.height = '0px'; ta.style.width = '0px';
    const sh = ta.scrollHeight, sw = ta.scrollWidth;
    const minW = Math.max(0, this.ed.clientWidth - this.gut.offsetWidth - 6);
    const w = Math.max(minW, sw + 2), hgt = Math.max(this.ed.clientHeight, sh);
    ta.style.width = w + 'px'; ta.style.height = hgt + 'px';
    page.style.width = w + 'px'; page.style.height = hgt + 'px';
  },
  metrics() {
    const cs = getComputedStyle(this.ta);
    return { lh: parseFloat(cs.lineHeight) || 24, padt: parseFloat(cs.paddingTop) || 14, padl: parseFloat(cs.paddingLeft) || 14, font: cs.font };
  },
  lineCol(pos = this.ta.selectionStart) {
    const before = this.ta.value.slice(0, pos);
    const line = before.split('\n').length;
    return { line, col: pos - before.lastIndexOf('\n') };
  },
  caret() {
    const { line, col } = this.lineCol(this.ta.selectionEnd);
    const m = this.metrics();
    this.curLine.style.top = (m.padt + (line - 1) * m.lh) + 'px';
    $('#pos').textContent = `줄 ${line}, 칸 ${col}`;
    WordDoc.show(this.wordAt());
  },
  wordAt() {
    const v = this.ta.value, p = this.ta.selectionStart;
    const isW = c => c && /[\wÀ-￿]/.test(c);
    let a = p, b = p;
    while (a > 0 && isW(v[a - 1])) a--;
    while (b < v.length && isW(v[b])) b++;
    const w = v.slice(a, b);
    const lineStart = v.lastIndexOf('\n', a - 1) + 1;
    const pre = v.slice(lineStart, a);
    const afterPipe = /\|\s*$/.test(pre);
    return { word: w, afterPipe };
  },
  // 고칠 때 되돌리기(Ctrl+Z)가 되도록 insertText 로
  replace(from, to, text, selFrom, selTo) {
    const ta = this.ta;
    ta.focus();
    ta.setSelectionRange(from, to);
    if (!document.execCommand('insertText', false, text)) {
      ta.setRangeText(text, from, to, 'end');
      ta.dispatchEvent(new Event('input'));
    }
    if (selFrom != null) ta.setSelectionRange(selFrom, selTo != null ? selTo : selFrom);
  },
  insert(text) { this.replace(this.ta.selectionStart, this.ta.selectionEnd, text); },
  lineRange(from, to) {
    const v = this.ta.value;
    const a = v.lastIndexOf('\n', from - 1) + 1;
    let b = v.indexOf('\n', to > from && v[to - 1] === '\n' ? to - 1 : to);
    if (b < 0) b = v.length;
    return [a, b];
  },
  key(e) {
    const ta = this.ta;
    if (e.isComposing || e.keyCode === 229) return;
    const v = ta.value, s = ta.selectionStart, t = ta.selectionEnd;
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (s === t && !e.shiftKey) { this.insert('  '); return; }
      const [a, b] = this.lineRange(s, t);
      const lines = v.slice(a, b).split('\n');
      const out = lines.map(l => e.shiftKey ? l.replace(/^( {1,2}|\t)/, '') : (l.trim() ? '  ' + l : l));
      const text = out.join('\n');
      const d0 = out[0].length - lines[0].length;
      this.replace(a, b, text, Math.max(a, s + d0), s === t ? Math.max(a, s + d0) : a + text.length);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === '/' || e.code === 'Slash')) {
      e.preventDefault();
      const [a, b] = this.lineRange(s, t);
      const lines = v.slice(a, b).split('\n');
      const all = lines.filter(l => l.trim()).every(l => /^\s*#/.test(l));
      const out = lines.map(l => !l.trim() ? l : all ? l.replace(/^(\s*)# ?/, '$1') : l.replace(/^(\s*)/, '$1# '));
      const text = out.join('\n');
      this.replace(a, b, text, a, a + text.length);
      return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && s === t) {
      const a = v.lastIndexOf('\n', s - 1) + 1;
      const line = v.slice(a, s);
      const ind = line.match(/^[ \t]*/)[0];
      const code = line.trim().replace(/\s+#.*$/, '');
      let extra = '';
      const oneLineFun = /^(fun|function)\b[^=]*\)\s*=/.test(code);
      const oneLineIf = /^if\b.*\bthen\b/.test(code);
      if ((OPENERS.test(code) && !oneLineFun && !oneLineIf) || MIDDLES.test(code)) extra = '  ';
      if (!extra && !line.trim()) { e.preventDefault(); this.insert('\n' + ind); return; }
      if (!extra) {
        if (/[([{,|+\-*/=]\s*$/.test(code) && code) extra = '  ';  // 이어지는 줄
      }
      e.preventDefault();
      // 새 블록이면 아래에 end 를 미리 넣는다 (아래 줄이 이미 더 들여 쓰여 있지 않을 때)
      if (OPENERS.test(code) && !oneLineFun && !oneLineIf && s === a + line.length) {
        const rest = v.slice(s);
        const nextLine = (rest.startsWith('\n') ? rest.slice(1) : rest).split('\n').find(l => l.trim()) || '';
        const nextInd = (nextLine.match(/^[ \t]*/) || [''])[0];
        const hasEnd = this.hasMatchingEnd(v, s, ind);
        if (!hasEnd && !(nextLine && nextInd.length > ind.length)) {
          this.insert('\n' + ind + '  ' + '\n' + ind + 'end');
          const p = s + 1 + ind.length + 2;
          ta.setSelectionRange(p, p);
          return;
        }
      }
      this.insert('\n' + ind + extra);
      return;
    }
    if (e.key === 'Backspace' && s === t && s > 0) {
      const a = v.lastIndexOf('\n', s - 1) + 1;
      const before = v.slice(a, s);
      if (before.length >= 2 && /^ +$/.test(before)) {
        e.preventDefault();
        const n = before.length % 2 === 0 ? 2 : 1;
        this.replace(s - n, s, '');
      }
      return;
    }
  },
  hasMatchingEnd(v, pos, ind) {
    // pos 아래에서 같은 들여쓰기의 end 가 이 블록의 짝으로 남아 있는가(대충: 같은 들여쓰기에서 여는 것·닫는 것 세기)
    const lines = v.slice(pos).split('\n').slice(1);
    let depth = 1;
    for (const l of lines) {
      if (!l.trim()) continue;
      const li = l.match(/^[ \t]*/)[0];
      const c = l.trim().replace(/\s+#.*$/, '');
      if (li.length < ind.length) break;
      if (li.length === ind.length) {
        if (/^end\b/.test(c)) { depth--; if (depth === 0) return true; }
        else if (OPENERS.test(c) && !/^(fun|function)\b[^=]*\)\s*=/.test(c) && !/^if\b.*\bthen\b/.test(c)) return false;
        else if (!MIDDLES.test(c)) return false;
      }
    }
    return false;
  },
  autoDedent() {
    const ta = this.ta, v = ta.value, s = ta.selectionStart;
    if (s !== ta.selectionEnd) return;
    const a = v.lastIndexOf('\n', s - 1) + 1;
    let b = v.indexOf('\n', s); if (b < 0) b = v.length;
    const line = v.slice(a, b);
    const m = line.match(/^([ \t]*)(end|else|elif|catch|finally)$/);
    if (!m || s !== b) return;
    // 위쪽에서 짝이 되는 여는 줄의 들여쓰기
    const above = v.slice(0, a).split('\n');
    let depth = 0, want = null;
    for (let i = above.length - 1; i >= 0; i--) {
      const l = above[i];
      if (!l.trim()) continue;
      const li = l.match(/^[ \t]*/)[0];
      const c = l.trim().replace(/\s+#.*$/, '');
      if (/^end\b/.test(c)) { depth++; continue; }
      if (OPENERS.test(c) && !/^(fun|function)\b[^=]*\)\s*=/.test(c) && !/^if\b.*\bthen\b/.test(c)) {
        if (depth === 0) { want = li; break; }
        depth--;
      }
    }
    if (want == null || want === m[1]) return;
    this.replace(a, a + m[1].length, want, a + want.length + m[2].length);
  },
  goTo(line, col = 1) {
    const lines = this.ta.value.split('\n');
    line = Math.max(1, Math.min(line, lines.length));
    let p = 0;
    for (let i = 0; i < line - 1; i++) p += lines[i].length + 1;
    p += Math.max(0, Math.min(col - 1, lines[line - 1].length));
    this.ta.focus({ preventScroll: true });
    this.ta.setSelectionRange(p, p);
    const m = this.metrics();
    const y = m.padt + (line - 1) * m.lh;
    const ed = this.ed;
    if (y < ed.scrollTop + m.lh || y > ed.scrollTop + ed.clientHeight - m.lh * 3) ed.scrollTop = Math.max(0, y - ed.clientHeight / 3);
    this.caret();
  },
  // 빨간 펜
  setError(err) {
    this.err = err;
    this.drawError();
  },
  clearError(onlyRun) {
    if (onlyRun && this.err && this.err.sticky) return;
    this.err = null;
    this.marks.innerHTML = '';
    $$('.is-err', this.nums).forEach(e => { e.classList.remove('is-err'); e.textContent = e.textContent; });
  },
  markGutter() {
    $$('.is-err', this.nums).forEach(e => { e.classList.remove('is-err'); e.textContent = e.textContent; });
    const d = this.err && this.nums.children[this.err.line - 1];
    if (d) { d.classList.add('is-err'); d.innerHTML = `<span>${this.err.line}</span>`; }
  },
  drawError() {
    this.marks.innerHTML = '';
    const err = this.err;
    if (!err || !err.line) return;
    const lines = this.ta.value.split('\n');
    if (err.line > lines.length) return;
    this.markGutter();
    const text = lines[err.line - 1].replace(/\t/g, '  ');
    const m = this.metrics();
    this.canvas.font = m.font;
    const w = s => this.canvas.measureText(s).width;
    let c0 = err.col ? err.col - 1 : text.length - text.trimStart().length;
    c0 = Math.min(c0, text.length);
    let c1 = text.length;
    if (err.col) {   // 그 자리의 낱말 하나만
      const mm = text.slice(c0).match(/^([\wÀ-￿]+|"[^"]*"?|\S)/);
      c1 = c0 + (mm ? mm[0].length : 1);
    } else {
      c1 = text.replace(/\s+#.*$/, '').trimEnd().length;
    }
    const x0 = m.padl + w(text.slice(0, c0)), x1 = m.padl + w(text.slice(0, Math.max(c1, c0 + 1)));
    const y = m.padt + (err.line - 1) * m.lh;
    this.marks.append(h('div', { class: 'mk-wave', style: `left:${x0}px;top:${y + m.lh - 6}px;width:${Math.max(14, x1 - x0)}px` }));
    const note = h('div', { class: 'mk-note', title: '눌러서 숨기기', style: `top:${y + m.lh + 1}px` }, err.msg, err.hint ? h('small', null, err.hint) : null);
    note.addEventListener('click', () => note.remove());
    this.marks.append(note);
  },
};

// 아래 줄: 커서 아래 낱말 설명
const WordDoc = {
  last: '',
  show({ word, afterPipe }) {
    const el = $('#wordDoc');
    if (word === this.last) return;
    this.last = word;
    if (!word) { el.textContent = ''; return; }
    if (afterPipe && DOCS.verbs[word]) {
      const [d, ex] = DOCS.verbs[word];
      el.innerHTML = `<b>| ${esc(word)}</b> ${esc(d)} — <span class="mono">${esc(ex)}</span>`;
      return;
    }
    if (DOCS.fn[word]) {
      const [sig, d] = DOCS.fn[word];
      el.innerHTML = `<b>${esc(word)}${esc(sig)}</b> ${esc(d)}`;
      return;
    }
    if (DOCS.verbs[word]) {
      const [d, ex] = DOCS.verbs[word];
      el.innerHTML = `<b>| ${esc(word)}</b> ${esc(d)} — <span class="mono">${esc(ex)}</span>`;
      return;
    }
    const kw = KW_DOC[word];
    el.innerHTML = kw ? `<b>${esc(word)}</b> ${esc(kw)}` : '';
  },
};
const KW_DOC = {
  if: '조건: if 조건 … else if … else … end', else: '아니면', elif: '아니면 만약(= else if)', end: '블록 끝',
  repeat: '반복: repeat 3 times · repeat i = 1 to 10 · repeat x in 목록 · repeat while 조건', times: '횟수만큼 반복',
  to: '…까지(끝 포함): 1 to 10', step: '간격: 1 to 10 step 2', until: '…될 때까지 반복', while: '…동안 반복',
  for: '하나씩(= repeat x in 목록)', in: '…안에서 하나씩', fun: '함수 만들기: fun 이름(값) … end', function: '함수 만들기(= fun)',
  return: '함수의 결과 돌려주기', stop: '반복 멈추기(= break)', skip: '이번 차례 건너뛰기(= continue)', class: '나만의 자료형',
  try: '오류 받기: try … catch err … end', catch: '오류가 나면', finally: '오류가 나든 안 나든 마지막에', use: '파이썬 라이브러리 쓰기: use math',
  and: '그리고', or: '또는', not: '아니다', is: '같다(==)', true: '참', false: '거짓', none: '값 없음', it: '| 단계 안의 지금 값',
  desc: '큰 것부터(내림차순)', asc: '작은 것부터', self: '클래스 안에서 자기 자신', then: '한 줄 if: if x > 3 then show "크다"',
  using: '머신러닝에 쓸 열', on: 'join 기준 열',
};

// ── 오른쪽 탭: 결과·파일·파이썬·도움말·AI 도우미
const Tabs = {
  cur: 'out',
  init() {
    $$('.tab').forEach(b => b.addEventListener('click', () => this.show(b.dataset.tab)));
    $('.tabs').addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const tabs = $$('.tab'), i = tabs.findIndex(t => t.dataset.tab === this.cur);
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      this.show(n.dataset.tab); n.focus();
    });
  },
  show(name) {
    this.cur = name;
    $$('.tab').forEach(b => { const on = b.dataset.tab === name; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    $$('.tabp').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
    $('#clearBtn').hidden = name !== 'out';
    if (name === 'py') PyView.refresh();
    if (name === 'help') Help.render();
    if (name === 'ai') AI.render();
  },
};

const PyView = {
  refresh: debounce(async () => {
    if (Tabs.cur !== 'py') return;
    const pre = $('#pyCode');
    pre.classList.add('hl');
    if (!Engine.ready) { pre.textContent = '파이썬 엔진이 준비되면 보여 드립니다…'; return; }
    try {
      const r = await Engine.ask('py', { src: Editor.value });
      if (!r) { pre.textContent = '실행이 끝나면 보여 드립니다…'; return; }
      if (r.err) { pre.innerHTML = ''; pre.append(`문법 오류(${r.err.line || '?'}번째 줄): ${r.err.msg}`); return; }
      pre.innerHTML = hlPython(r.py);
    } catch (e) { pre.textContent = e.message; }
  }, 350),
  init() {
    $('#pyCopy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($('#pyCode').textContent); toast('파이썬 코드를 복사했습니다'); }
      catch (e) { toast('복사하지 못했습니다'); }
    });
  },
};

const Help = {
  done: false,
  render() {
    if (this.done) return;
    this.done = true;
    const box = $('#help');
    const q = h('input', { type: 'search', placeholder: '함수·낱말 찾기 (예: 평균, read, 정렬)', 'aria-label': '도움말 찾기' });
    box.append(q);
    box.append(h('h3', null, '한눈에 보기'));
    const cheat = h('pre', { class: 'cheat hl' });
    cheat.innerHTML = DOCS.cheat.split('\n').slice(1).map(l => {
      const m = l.match(/^(\s{2}.*?)(\s{2,})(\S.*)$/);
      return m ? hlCode(m[1]) + m[2] + `<span class="c">${esc(m[3])}</span>` : esc(l);
    }).join('\n');
    box.append(cheat);
    box.append(h('h3', null, '흐름 | 다음에 쓰는 일'));
    const vl = h('dl');
    for (const [k, [d, ex]] of Object.entries(DOCS.verbs)) vl.append(this.item('| ' + k, ex, d));
    box.append(vl);
    for (const [g, names] of DOCS.groups) {
      if (!names.length) continue;
      box.append(h('h3', null, g));
      const dl = h('dl');
      for (const n of names) { const [sig, d] = DOCS.fn[n] || ['', '']; dl.append(this.item(n, n + sig, d)); }
      box.append(dl);
    }
    box.append(h('h3', null, '낱말'));
    const kl = h('dl');
    for (const [k, d] of Object.entries(KW_DOC)) kl.append(this.item(k, '', d));
    box.append(kl);
    box.append(h('h3', null, '단축키'));
    box.append(h('div', { class: 'keys' },
      h('span', null, h('kbd', null, 'Ctrl'), '+', h('kbd', null, 'Enter')), h('span', null, '실행'),
      h('span', null, h('kbd', null, 'Tab'), ' / ', h('kbd', null, 'Shift'), '+', h('kbd', null, 'Tab')), h('span', null, '들여쓰기 / 내어쓰기(여러 줄도)'),
      h('span', null, h('kbd', null, 'Ctrl'), '+', h('kbd', null, '/')), h('span', null, '설명(주석)으로 바꾸기·되돌리기'),
      h('span', null, h('kbd', null, 'Ctrl'), '+', h('kbd', null, 'S')), h('span', null, '.mal 파일로 내려받기'),
      h('span', null, h('kbd', null, 'F1')), h('span', null, '커서 아래 낱말 도움말')));
    q.addEventListener('input', () => {
      const s = q.value.trim().toLowerCase();
      $$('.fx', box).forEach(r => { r.hidden = !!s && !r.textContent.toLowerCase().includes(s); });
      $$('h3', box).forEach(hd => {
        const nx = hd.nextElementSibling;
        if (nx && nx.tagName === 'DL') hd.hidden = !!s && !$$('.fx', nx).some(r => !r.hidden);
        else if (nx) { hd.hidden = !!s; nx.hidden = !!s; }
      });
    });
    this.q = q;
  },
  item(name, sig, doc) {
    return h('div', { class: 'fx', 'data-name': name }, h('dt', null, name.replace(/^\| /, '| '), sig && sig !== name ? h('small', null, sig) : null), h('dd', null, doc || ''));
  },
  find(word) {
    Tabs.show('help');
    if (!word || !this.q) return;
    this.q.value = '';
    this.q.dispatchEvent(new Event('input'));
    const row = $$('.fx', $('#help')).find(r => r.dataset.name === word || r.dataset.name === '| ' + word);
    if (row) {
      $$('.is-hit', $('#help')).forEach(r => r.classList.remove('is-hit'));
      row.classList.add('is-hit');
      row.scrollIntoView({ block: 'center' });
    }
  },
};

// ── AI 도우미 (Claude API, 이 기기의 열쇠로 직접)
const AI_SYSTEM = () => `너는 'Mal(말)' 프로그래밍 언어 도우미다. Mal 은 파이썬으로 바뀌어 실행되는 쉬운 언어이고, 사용자는 한국어를 쓰는 초보·중급 프로그래머다.
반드시 지킬 것:
- 한국어로 짧고 분명하게 답한다.
- 코드는 Mal 문법으로만 쓰고 \`\`\`mal 코드 블록 하나에 담는다(파이썬 문법을 섞지 않는다). 설명은 # 주석으로 짧게 단다.
- 블록은 if/repeat/while/fun/class/try … end 로 닫는다. 들여쓰기는 2칸.
- 글자 안에 값 넣기는 "{이름}". 같다 비교는 == (조건 안의 = 도 됨). 거듭제곱은 ^.
- 표는 read "파일.csv" 로 읽고 | where · sort … desc · select · add 새열 = 식 · group … | summarize 이름 = 함수(열) · count · top n 처럼 흐름(|)으로 다룬다. 열 이름은 따옴표 없이 쓴다(한글 열 이름 그대로).
- show 는 값을 보여 준다(show 표 | top 5 처럼 흐름 전체를 보여 줌). 그림: 표 | bar 열 · scatter x, y · line x, y · hist 열 · pie 열, 값.
- 머신러닝: 모형 = 표 | learn 목표열, using: [열1, 열2] → 새표 | predict 모형. 무리: 표 | cluster 3, using: [열…].
- AI: ai("질문", 자료) 는 Claude 에게 묻는다.
- 없는 함수를 지어내지 않는다. 아래 목록에 있는 것만 쓰거나, use 로 파이썬 라이브러리를 불러 쓴다.

[한눈에 보기]
${DOCS.cheat}

[흐름 단계]
${Object.entries(DOCS.verbs).map(([k, [d, ex]]) => `| ${k}: ${d} — ${ex}`).join('\n')}

[함수]
${Object.entries(DOCS.fn).map(([k, [sig, d]]) => `${k}${sig}: ${d}`).join('\n')}

[예]
\`\`\`mal
horses = read "horses.csv"
horses | where 체중 > 500 | sort 레이팅 desc | select 마명, 체중, 레이팅 | top 5
horses | group 성별 | summarize 마리 = count(), 평균체중 = round(mean(체중), 1)
fun 등급(r)
  if r >= 80
    return "상"
  else if r >= 60
    return "중"
  end
  return "하"
end
horses | add 등급 = 등급(레이팅) | count 등급
\`\`\``;

const AI = {
  done: false, busy: false, ctrl: null, history: [],
  render() {
    const box = $('#ai');
    if (this.done) { this.keyNote(); return; }
    this.done = true;
    box.append(h('p', null, '하고 싶은 일을 말로 쓰면 Claude 가 Mal 프로그램을 만들어 줍니다. 지금 프로그램을 설명하거나 고쳐 달라고 해도 됩니다.'));
    this.note = h('p', { class: 'hint' });
    box.append(this.note);
    this.ta = h('textarea', { placeholder: '예: horses.csv 에서 성별마다 평균 체중을 구하고 막대그림으로 보여 줘', 'aria-label': 'AI 에게 할 말' });
    this.ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.ask(); } });
    this.useCode = h('input', { type: 'checkbox', id: 'aiUseCode', checked: true });
    box.append(this.ta, h('div', { class: 'ai__bar' },
      h('button', { class: 'btn btn--run', onclick: () => this.ask() }, '만들기·묻기'),
      h('button', { class: 'btn', onclick: () => this.ask('지금 프로그램이 무엇을 하는지 한 줄씩 쉽게 설명해 줘.') }, '지금 프로그램 설명'),
      h('label', { style: 'display:inline-flex;gap:6px;align-items:center;font-size:13.5px;color:var(--ink-2)' }, this.useCode, '지금 프로그램을 함께 보냄'),
      this.stopBtn = h('button', { class: 'btn btn--ghost', hidden: true, onclick: () => this.ctrl && this.ctrl.abort() }, '그만')));
    this.ans = h('div', { class: 'ai__ans' });
    box.append(this.ans);
    this.keyNote();
  },
  keyNote() {
    if (!this.note) return;
    this.note.innerHTML = '';
    if (!Settings.v.aiKey) this.note.append('먼저 ', h('button', { class: 'lnk', onclick: () => SettingsDlg.open() }, '설정'), '에서 Claude API 열쇠를 넣어 주세요. 열쇠는 이 기기에만 저장됩니다.');
    else this.note.append(`모델: ${Settings.v.aiModel || DEFAULTS.aiModel} · 보내는 것: 쓴 글${this.useCode && this.useCode.checked ? ', 지금 프로그램' : ''}, 작업 폴더의 파일 이름(내용은 보내지 않음)`);
  },
  context() {
    const parts = [];
    if (this.useCode.checked && Editor.value.trim()) parts.push('[지금 프로그램]\n```mal\n' + Editor.value + '\n```');
    if (Files.list.length) parts.push('[작업 폴더의 파일] ' + Files.list.slice(0, 40).map(f => f.path).join(', '));
    return parts.join('\n\n');
  },
  explainError(err, src) {
    Tabs.show('ai');
    this.useCode.checked = true;
    const where = err.line ? `${err.line}번째 줄` : '';
    this.ask(`이 오류가 왜 났는지 쉽게 설명하고, 고친 프로그램 전체를 보여 줘.\n[오류] ${where} ${err.msg}${err.hint ? ' / ' + err.hint : ''}`, src);
  },
  async ask(text, srcOverride) {
    if (this.busy) return;
    text = (text || this.ta.value).trim();
    if (!text) { this.ta.focus(); return; }
    if (!Settings.v.aiKey) { this.keyNote(); SettingsDlg.open(); return; }
    const ctx = srcOverride != null ? '[지금 프로그램]\n```mal\n' + srcOverride + '\n```' : this.context();
    const user = (ctx ? ctx + '\n\n' : '') + '[부탁] ' + text;
    this.ans.innerHTML = '';
    this.ans.append(h('p', { class: 'o-note' }, '물음: ' + text));
    await this.send([{ role: 'user', content: user }], 0);
  },
  async send(messages, depth) {
    const out = h('div', { class: 'md' });
    const busyNote = h('p', { class: 'ai__busy' }, 'Claude 가 생각하는 중…');
    this.ans.append(busyNote, out);
    this.busy = true; this.stopBtn.hidden = false;
    this.ctrl = new AbortController();
    let text = '';
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: this.ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': Settings.v.aiKey, 'anthropic-version': AI_VERSION, 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: Settings.v.aiModel || DEFAULTS.aiModel, max_tokens: 4096, stream: true, system: AI_SYSTEM(), messages }),
      });
      if (!res.ok) {
        let msg = res.status + '';
        try { const j = await res.json(); msg += ' ' + ((j.error && j.error.message) || ''); } catch (e) { /* 무시 */ }
        throw new Error(msg);
      }
      const rd = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const data = chunk.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
          if (!data) continue;
          let ev; try { ev = JSON.parse(data); } catch (e) { continue; }
          if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') { text += ev.delta.text; busyNote.remove(); this.md(out, text, false); }
          else if (ev.type === 'error') throw new Error((ev.error && ev.error.message) || '오류');
        }
      }
      busyNote.remove();
      await this.md(out, text, true);
      // 만든 코드에 문법 오류가 있으면 한 번은 스스로 고치게
      const code = this.firstCode(text);
      if (code && depth < 1 && Engine.ready) {
        const r = await Engine.ask('check', { src: code }).catch(() => null);
        if (r && r.err) {
          $$('.ai__bar', out).forEach(b => b.remove());
          $$('pre', out).forEach(p => { p.style.opacity = '.55'; });
          this.ans.append(h('p', { class: 'o-note' }, `만든 코드에 문법 오류가 있어(${r.err.line || '?'}번째 줄: ${r.err.msg}) 고쳐 달라고 다시 묻습니다…`));
          this.busy = false;
          await this.send(messages.concat([{ role: 'assistant', content: text }, { role: 'user', content: `위 코드를 Mal 로 검사했더니 문법 오류가 났어: ${r.err.line || '?'}번째 줄 ${r.err.msg}${r.err.hint ? ' (' + r.err.hint + ')' : ''}. 고친 코드 전체를 다시 보여 줘.` }]), depth + 1);
          return;
        }
      }
    } catch (e) {
      busyNote.remove();
      const m = String(e.message || e);
      const hint = /401|authentication/i.test(m) ? ' — 설정의 API 열쇠를 확인하세요' : /Failed to fetch|NetworkError/i.test(m) ? ' — 인터넷 연결을 확인하세요' : '';
      if (e.name !== 'AbortError') this.ans.append(h('div', { class: 'o-err' }, h('div', { class: 'o-err__t' }, 'AI 오류'), h('div', null, m + hint)));
    } finally {
      this.busy = false; this.stopBtn.hidden = true; this.ctrl = null;
    }
  },
  firstCode(text) { const m = text.match(/```(?:mal)?\n([\s\S]*?)```/); return m ? m[1].replace(/\n$/, '') : null; },
  md(el, text, final) {
    el.innerHTML = '';
    const parts = text.split(/(```[a-zA-Z]*\n[\s\S]*?(?:```|$))/);
    for (const p of parts) {
      if (!p) continue;
      const cm = p.match(/^```([a-zA-Z]*)\n([\s\S]*?)(?:```)?$/);
      if (cm) {
        const code = cm[2].replace(/\n$/, '');
        const pre = h('pre', { class: 'hl' });
        pre.innerHTML = cm[1] === 'python' ? hlPython(code) : hlCode(code);
        const wrap = h('div', { class: 'ai__code' }, pre);
        if (final && cm[1] !== 'python') wrap.append(h('div', { class: 'ai__bar' },
          h('button', { class: 'btn btn--run', onclick: () => Progs.newFrom('AI 가 만든 프로그램', code) }, '새 프로그램으로 열기'),
          h('button', { class: 'btn', onclick: () => { if (confirm('지금 프로그램을 이 코드로 바꿀까요? (Ctrl+Z 로 되돌릴 수 있어요)')) { Editor.replace(0, Editor.value.length, code, 0); toast('바꿨습니다'); } } }, '지금 프로그램 바꾸기'),
          h('button', { class: 'btn btn--ghost', onclick: () => navigator.clipboard.writeText(code).then(() => toast('복사했습니다')) }, '복사')));
        el.append(wrap);
        continue;
      }
      for (const para of p.split(/\n{2,}/)) {
        if (!para.trim()) continue;
        const lines = para.split('\n');
        if (lines.every(l => /^\s*[-*]\s+/.test(l) || !l.trim())) {
          el.append(h('ul', null, lines.filter(l => l.trim()).map(l => this.inline(h('li'), l.replace(/^\s*[-*]\s+/, '')))));
        } else el.append(this.inline(h('p'), para));
      }
    }
  },
  inline(node, s) {
    const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
    let i = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > i) node.append(s.slice(i, m.index));
      node.append(m[0][0] === '`' ? h('code', null, m[0].slice(1, -1)) : h('b', null, m[0].slice(2, -2)));
      i = m.index + m[0].length;
    }
    if (i < s.length) node.append(s.slice(i));
    return node;
  },
};

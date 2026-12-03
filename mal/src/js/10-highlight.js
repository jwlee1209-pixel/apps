// ── Mal 글자 색칠(편집기·도움말·AI 답)
const KW = new Set(DOCS.keywords);
const CTX = new Set(['times', 'to', 'step', 'until', 'desc', 'asc', 'it', 'on', 'by', 'using', 'self', 'then']);
const VERB_SET = new Set(Object.keys(DOCS.verbs).concat(['where', 'keep', 'map', 'each', 'any', 'all', 'add', 'summarize', 'summary', 'sort', 'select', 'drop', 'group', 'unique', 'count', 'rename', 'join', 'top', 'bottom']));
const FN_SET = new Set(Object.keys(DOCS.fn).concat(['print', 'len', 'list', 'dict', 'range', 'str', 'int', 'float', 'enumerate', 'zip', 'super', 'isinstance', 'abs', 'sorted']));

const RE_TOK = /(#[^\n]*)|([rRbBfF]{0,2}(?:"""|'''|"|'))|(\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_À-￿][\wÀ-￿]*)|(->|\|\||&&|[|])|(\s+)|([^\s\w])/gy;

function hlString(src, i, prefix, q) {
  // i: 따옴표 다음 위치. 돌려주기 [끝 위치, html]
  const raw = /[rR]/.test(prefix);
  const tq = q.length === 3;
  let j = i, out = '', buf = '';
  const flush = cls => { if (buf) { out += cls ? `<span class="${cls}">${esc(buf)}</span>` : esc(buf); buf = ''; } };
  while (j < src.length) {
    const c = src[j];
    if (!tq && c === '\n') break;
    if (src.startsWith(q, j)) { buf += q; j += q.length; flush(); return [j, `<span class="s">${esc(prefix + q)}${out}</span>`]; }
    if (c === '\\' && !raw) { buf += src.slice(j, j + 2); j += 2; continue; }
    if (c === '{' && !raw) {
      if (src[j + 1] === '{') { buf += '{{'; j += 2; continue; }
      flush();
      let depth = 1, k = j + 1;
      while (k < src.length && depth > 0 && (tq || src[k] !== '\n')) {
        if (src[k] === '{') depth++;
        else if (src[k] === '}') depth--;
        if (depth > 0) k++;
      }
      const inner = src.slice(j + 1, k);
      out += `<span class="i">{</span>${hlCode(inner, true)}${k < src.length && src[k] === '}' ? '<span class="i">}</span>' : ''}`;
      j = k + (src[k] === '}' ? 1 : 0);
      continue;
    }
    if (c === '}' && src[j + 1] === '}' && !raw) { buf += '}}'; j += 2; continue; }
    buf += c;
    j++;
  }
  flush();
  return [j, `<span class="s">${esc(prefix + q)}${out}</span>`];
}

function hlCode(src, inner = false) {
  let out = '', i = 0, afterPipe = false, lineStart = true, prevName = '';
  RE_TOK.lastIndex = 0;
  while (i < src.length) {
    RE_TOK.lastIndex = i;
    const m = RE_TOK.exec(src);
    if (!m) { out += esc(src[i]); i++; continue; }
    const [all, com, strq, num, name, op, ws] = m;
    if (com !== undefined) { out += `<span class="c">${esc(com)}</span>`; i += all.length; continue; }
    if (strq !== undefined) {
      const q = strq.replace(/^[rRbBfF]+/, '');
      const prefix = strq.slice(0, strq.length - q.length);
      const [j, html] = hlString(src, i + strq.length, prefix, q);
      out += html; i = j; afterPipe = false; lineStart = false; continue;
    }
    if (num !== undefined) { out += `<span class="n">${esc(num)}</span>`; i += all.length; afterPipe = false; lineStart = false; continue; }
    if (name !== undefined) {
      let cls = '';
      const next = src.slice(i + name.length).match(/^[ \t]*(\(|[^\s])?/);
      const nextCh = next && next[1];
      if (KW.has(name)) cls = 'k';
      else if (CTX.has(name)) cls = 'x';
      else if (afterPipe) cls = 'v';
      else if (FN_SET.has(name) && (nextCh === '(' || (lineStart && nextCh && nextCh !== '=' && nextCh !== '.' && nextCh !== ',' && nextCh !== ')'))) cls = 'f';
      else if (prevName === 'fun' || prevName === 'function' || prevName === 'class') cls = 'd';
      out += cls ? `<span class="${cls}">${esc(name)}</span>` : esc(name);
      i += name.length; afterPipe = false; lineStart = false; prevName = name; continue;
    }
    if (op !== undefined) {
      if (op === '|') { out += '<span class="p">|</span>'; afterPipe = true; }
      else { out += `<span class="o">${esc(op)}</span>`; afterPipe = false; }
      i += op.length; lineStart = false; continue;
    }
    if (ws !== undefined) {
      out += esc(ws);
      if (ws.includes('\n')) { lineStart = true; prevName = ''; afterPipe = false; }
      i += ws.length; continue;
    }
    out += esc(all); i += all.length; afterPipe = false; lineStart = false;
  }
  return out;
}

// 파이썬 보기용(간단히)
const PY_KW = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
function hlPython(src) {
  return src.replace(/(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_\u00C0-\uFFFF][\w\u00C0-\uFFFF]*)|([^#"'\w\u00C0-\uFFFF]+|[^])/g, (m, c, s, n, w, o) => {
    if (c) return `<span class="c">${esc(c)}</span>`;
    if (s) return `<span class="s">${esc(s)}</span>`;
    if (n) return `<span class="n">${n}</span>`;
    if (w) return PY_KW.has(w) ? `<span class="k">${w}</span>` : w.startsWith('_m_') ? `<span class="x">${w}</span>` : esc(w);
    return esc(o);
  });
}

'use strict';
// 웹 글 읽기: 주소의 본문을 글자로 바꿔 돌려준다(검색은 Claude 의 웹 검색 도구가 한다)
const safety = require('../safety');

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', copy: '©', reg: '®', times: '×' };
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); try { return String.fromCodePoint(n); } catch { return m; } }
    return ENT[e.toLowerCase()] ?? m;
  });
}
function htmlToText(html) {
  let s = String(html);
  const title = (s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  s = s.replace(/<(script|style|noscript|svg|template|iframe|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|header|footer|li|ul|ol|tr|table|h[1-6]|blockquote|pre|dd|dt|figcaption)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ').replace(/<(td|th)[^>]*>/gi, ' | ')
    .replace(/<h([1-6])[^>]*>/gi, '\n## ')
    .replace(/<[^>]+>/g, ' ');
  s = decode(s).replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title: decode(title).trim(), text: s };
}

async function readUrl(u, offset = 0, len = 12000) {
  const url = await safety.checkPublicUrl(u);
  const res = await fetch(url.href, {
    redirect: 'follow', signal: AbortSignal.timeout(25000),
    headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36', 'accept-language': 'ko-KR,ko;q=0.9,en;q=0.7' },
  });
  if (res.url && res.url !== url.href) await safety.checkPublicUrl(res.url);
  if (!res.ok) throw new Error(`페이지를 읽지 못했습니다(HTTP ${res.status}). 비서용 크롬(browser_open)으로 열어 보세요.`);
  const type = res.headers.get('content-type') || '';
  const buf = Buffer.from(await res.arrayBuffer());
  if (/pdf/.test(type)) return `PDF 파일입니다(${Math.round(buf.length / 1024)}KB). 글로 읽으려면 browser_open 으로 여세요.`;
  let charset = (type.match(/charset=([\w-]+)/i) || [])[1] || '';
  if (!charset) charset = (buf.slice(0, 2048).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  let raw;
  try { raw = new TextDecoder(charset.toLowerCase()).decode(buf); } catch { raw = buf.toString('utf8'); }
  const { title, text } = /html|xml/.test(type) || /<html|<body|<p[\s>]/i.test(raw.slice(0, 3000)) ? htmlToText(raw) : { title: '', text: raw };
  const part = text.slice(offset, offset + len);
  return `제목: ${title || '(없음)'}\n주소: ${res.url || url.href}\n글 ${offset}~${offset + part.length}자 / 전체 ${text.length}자${offset + len < text.length ? ` (다음: offset ${offset + len})` : ''}\n\n${part}`;
}

module.exports = { readUrl, htmlToText };

// 글자 파일 다루기: 확장자, 바이너리 가려내기, 인코딩 알아내 풀기, 사람 눈에 맞는 정렬
// (화면 코드와 작업자(Web Worker)가 함께 쓴다)
const SNIFF = 8192;           // 앞부분 이만큼을 보고 바이너리·UTF-16 을 가린다
// '모든 파일'을 켰을 때 읽지도 않고 넘기는 확장자(그림·압축·오피스·R 자료 따위)
const BIN_EXT = new Set(('png jpg jpeg gif bmp ico webp tif tiff heic psd ai eps pdf zip gz tgz 7z rar tar xz bz2 zst lz4 cab ' +
  'exe dll so dylib msi bin iso img dmg class jar war pyc pyo o obj lib a pdb ' +
  'xls xlsx xlsm xlsb doc docx ppt pptx hwp hwpx odt ods odp key pages numbers ' +
  'mp3 mp4 m4a m4v wav flac ogg opus avi mov mkv wmv webm ' +
  'rds rdata rda rdb rdx feather parquet arrow fst qs sqlite sqlite3 db mdb accdb sav dta sas7bdat sas7bcat xpt zsav por ' +
  'woff woff2 ttf otf eot ttc').split(' '));
// UTF-8 이 아닌 파일을 읽을 인코딩(설정)
const ENC_NAME = { 'euc-kr': 'EUC-KR', 'shift_jis': 'Shift_JIS', 'gb18030': 'GB18030', 'big5': 'Big5', 'windows-1252': 'Windows-1252' };

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i < 0 || i === name.length - 1 ? '' : name.slice(i + 1).toLowerCase();
}

// 앞부분을 보고 → 'utf8bom' | 'utf16le' | 'utf16be' | 'binary' | ''(보통 글: UTF-8 이나 옛 인코딩)
function sniffBytes(u8) {
  const n = Math.min(u8.length, SNIFF);
  if (n >= 3 && u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return 'utf8bom';
  if (n >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) return 'utf16le';
  if (n >= 2 && u8[0] === 0xFE && u8[1] === 0xFF) return 'utf16be';
  let z0 = 0, z1 = 0, ctl = 0;
  for (let i = 0; i < n; i++) {
    const b = u8[i];
    if (b === 0) { if (i & 1) z1++; else z0++; }
    else if (b < 9 || (b > 13 && b < 32 && b !== 27)) ctl++;
  }
  if (!z0 && !z1) return ctl > n * 0.1 ? 'binary' : '';
  // BOM 없는 UTF-16: 영문·숫자가 많으면 두 바이트 중 한쪽이 거의 0
  const half = n / 2;
  if (n >= 4 && z1 > half * 0.4 && z0 < half * 0.05) return 'utf16le';
  if (n >= 4 && z0 > half * 0.4 && z1 < half * 0.05) return 'utf16be';
  return 'binary';
}

const DECODERS = {};
function decoderFor(label, fatal) {
  const k = label + (fatal ? '!' : '');
  if (!DECODERS[k]) { try { DECODERS[k] = new TextDecoder(label, { fatal: !!fatal }); } catch (e) { return null; } }
  return DECODERS[k];
}

// 바이트 → { text, enc } 또는 { binary: true }
// UTF-8(BOM)·UTF-16(BOM 또는 0 바이트 모양)을 먼저 보고, UTF-8 로 깨끗이 풀리지 않으면 fallback(처음엔 EUC-KR = CP949)
function decodeBytes(u8, fallback) {
  const kind = sniffBytes(u8);
  if (kind === 'binary') return { binary: true };
  if (kind === 'utf8bom') return { text: decoderFor('utf-8').decode(u8.subarray(3)), enc: 'UTF-8 BOM' };
  if (kind === 'utf16le') return { text: decoderFor('utf-16le').decode(u8[0] === 0xFF && u8[1] === 0xFE ? u8.subarray(2) : u8), enc: 'UTF-16' };
  if (kind === 'utf16be') return { text: decoderFor('utf-16be').decode(u8[0] === 0xFE && u8[1] === 0xFF ? u8.subarray(2) : u8), enc: 'UTF-16BE' };
  try { return { text: decoderFor('utf-8', true).decode(u8), enc: 'UTF-8' }; } catch (e) { /* UTF-8 이 아니다 */ }
  const label = fallback && decoderFor(fallback) ? fallback : 'euc-kr';
  return { text: decoderFor(label).decode(u8), enc: ENC_NAME[label] || label };
}

// 파일 이름·경로 정렬: 한글 자모 순, 숫자는 크기대로(파일2 < 파일10)
const COLLATOR = (() => { try { return new Intl.Collator('ko', { numeric: true, sensitivity: 'base' }); } catch (e) { return null; } })();
function natCmp(a, b) { return COLLATOR ? COLLATOR.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0); }

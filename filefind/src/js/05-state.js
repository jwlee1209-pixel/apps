// ───────────────────────── 상태 ─────────────────────────
const S = {
  prefs: loadPrefs(),
  roots: [],          // 고른 폴더: { id, name, kind: 'handle'|'entry'|'files', handle|entry|files, state: 'ok'|'walking'|'locked'|'gone', entries, errs, realPath, dbId }
  gen: 0,             // 찾기 차례(새로 찾으면 앞의 것은 버린다)
  staleAt: 0,         // 다른 창에 다녀온 때 → 그 전에 읽은 폴더는 다음 찾기 전에 다시 읽는다
  walking: null,      // 폴더 다시 읽는 중(Promise)
  extCount: new Map(),// 고른 폴더들의 확장자별 파일 수
  R: null,            // 지금 찾기 결과
  showN: 100,         // 결과 파일을 몇 개까지 그렸나
  openFiles: new Set(), // 줄을 모두 펼친 파일(id)
  shutFiles: new Set(), // 접은 파일(id)
  V: null,            // 파일 보기
  recents: [],        // 최근 폴더 기록(IndexedDB)
};
const PRESET_MAIN = ['txt', 'sql', 'r', 'rmd', 'qmd', 'py', 'csv', 'md', 'log', 'json', 'xml', 'html'];
const PRESET_MORE = ['tsv', 'ipynb', 'sas', 'do', 'm', 'js', 'css', 'ini', 'cfg', 'conf', 'yaml', 'yml', 'toml', 'sh', 'bat', 'ps1', 'tex', 'rd', 'lst', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'properties'];
const EXT_LABEL = { r: 'R', rmd: 'Rmd', rd: 'Rd', rhistory: 'Rhistory', rprofile: 'Rprofile', rproj: 'Rproj', '': '(확장자 없음)' };
const extLabel = x => EXT_LABEL[x] !== undefined ? EXT_LABEL[x] : x;

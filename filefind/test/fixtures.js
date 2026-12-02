// 시험용 폴더 만들기(지어낸 내용): test/out/fixture/analysis/… (맨 위 폴더 이름은 영문: Playwright 의 폴더 올리기가 한글 이름에서 멈춘다)
// 인코딩 여러 가지(UTF-8·BOM·UTF-16·CP949), 바이너리, 건너뛸 폴더(node_modules·.git), 긴 줄, 오래된 파일
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const cp949 = s => execSync('iconv -f UTF-8 -t CP949', { input: s });
const utf16 = s => Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(s, 'utf16le')]);
const bom8 = s => Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(s, 'utf8')]);

const LONG = '회의 메모: ' + '자료 정리 '.repeat(60) + '여기서 read_csv 로 읽은 뒤 ' + '표를 만든다 '.repeat(60);
const FILES = {
  'R/load_data.R': 'library(readr)\n\n# 매출 자료 읽기\nsales <- read_csv("data/sales.csv")\nsummary(sales)\n\n  region <- read_csv("data/region.csv")  # 지역\n',
  'R/model.r': 'fit <- lm(y ~ x, data = sales)\nx2 <- read_csv2("data/semicolon.csv")\nplot(fit)\n',
  'R/report.Rmd': '---\ntitle: "고객 분석 보고서"\n---\n\n```{r}\nsales <- read_csv("x.csv")\n```\n\n고객 수가 늘었다.\n',
  'R/old_script.R': cp949('# 고객 명단 정리 똠방각하\ncustomers <- read.csv("고객.csv", fileEncoding = "CP949")\nnrow(customers)\n'),
  'sql/customers.sql': utf16('-- 고객 연락처\r\nSELECT name, phone\r\nFROM customer\r\nWHERE region = \'가온시\';\r\n'),
  'sql/orders.SQL': bom8('SELECT *\r\nFROM orders\r\nWHERE order_date >= \'2026-01-01\'\r\n  AND status = \'done\';\r\n'),
  'sql/legacy/join.sql': 'SELECT o.id, c.name\nFROM orders o\nLEFT JOIN customer c ON c.id = o.customer_id;\n',
  'notes.txt': '첫 줄\n' + LONG + '\n끝 줄 sales\n',
  '보고서/2026_분기.txt': '분기별 매출: read_csv 로 정리\n2분기 매출 증가\n',
  'script.py': 'import pandas as pd\ndf = pd.read_csv("sales.csv")\n',
  'data.bin.txt': Buffer.concat([Buffer.from('read_csv'), Buffer.alloc(300), Buffer.from('read_csv')]),
  'image.png': Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(200, 7)]),
  'big.log': Buffer.from(('2026-11-30 10:00:00 INFO step ok\n').repeat(40000) + 'ERROR read_csv failed\n'),
  'node_modules/pkg/index.R': 'read_csv("should be skipped")\n',
  '.git/config': '[core]\n read_csv = no\n',
  'old/archive.txt': '오래된 메모 read_csv\n',
};
const OLD = ['old/archive.txt'];

// ascii: 한글 경로를 영문으로(Playwright 의 폴더 올리기는 한글 경로 파일을 읽지 못한다 — 실제 브라우저에서는 된다)
const ASCII = { '보고서/2026_분기.txt': 'reports/2026_q2.txt' };
function make(dir, { ascii = false } = {}) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [p0, body] of Object.entries(FILES)) {
    const p = ascii && ASCII[p0] ? ASCII[p0] : p0;
    const fp = path.join(dir, p);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, body);
  }
  const twoYears = (Date.now() - 2 * 365 * 86400000) / 1000;
  for (const p of OLD) fs.utimesSync(path.join(dir, p), twoYears, twoYears);
  return dir;
}
// 브라우저 OPFS 에 넣을 때: [{ path, b64, old }]
function list({ ascii = false } = {}) {
  return Object.entries(FILES).map(([p, body]) => ({ path: ascii && ASCII[p] ? ASCII[p] : p, b64: Buffer.from(body).toString('base64'), old: OLD.includes(p) }));
}
module.exports = { make, list, FILES, ASCII };
if (require.main === module) console.log(make(path.join(__dirname, 'out', 'fixture', 'analysis')));

// 앱 다섯의 이름표와 빛깔. 빌드(build.js)·아이콘(tools/assets.py 는 build 가 낸 apps.json 을 읽는다)·시험이 함께 쓴다
//  id src/lang 의 폴더 · dir 주소의 폴더이자 저장 키의 앞머리(바꾸지 않는다) · name 말의 이름(‘외국어’ 자리에 들어간다) · mark 아이콘의 글자
//  light·dark: 상대 자리(you 단추, board 자막판, boardFo 자막판의 외국어, num 수 칩)와 내 자리(me). 바탕(bg)에도 옅게 물들인다
const APPS = [
  { id: 'de', dir: 'deutsch', name: '독일어', mark: 'ß',      // 먹색과 금빛
    light: { bg: '#F6F6F3', you: '#2B2B2F', you2: '#17171A', youInk: '#FFFFFF', youSoft: '#ECEBE5', board: '#1C1C1F', boardFo: '#DAD5C6', num: '#FFCE4A', me: '#85560A', me2: '#694305', meInk: '#FFFFFF', meSoft: '#FAF0DA' },
    dark: { bg: '#131313', you: '#D9D4C4', you2: '#EDE9DC', youInk: '#1C1C1F', youSoft: '#2E2D29', board: '#2A2A2E', boardFo: '#D3CDBB', num: '#FFCE4A', me: '#F0BE5B', me2: '#F6D084', meInk: '#33240A', meSoft: '#362B16' } },
  { id: 'es', dir: 'espanol', name: '스페인어', mark: 'ñ',      // 주황과 자두빛
    light: { bg: '#FAF6F1', you: '#B3460A', you2: '#943805', youInk: '#FFFFFF', youSoft: '#FCEBDD', board: '#7D2F06', boardFo: '#FAD6BC', num: '#FFDA6E', me: '#7A1F4B', me2: '#60163A', meInk: '#FFFFFF', meSoft: '#F9E8F0' },
    dark: { bg: '#161210', you: '#FFAE7A', you2: '#FFC49D', youInk: '#3B1602', youSoft: '#3A241A', board: '#6B2805', boardFo: '#F5CDB0', num: '#FFDA6E', me: '#F0A3C6', me2: '#F6BCD6', meInk: '#3F0A25', meSoft: '#3A1E2C' } },
  { id: 'fr', dir: 'francais', name: '불어', mark: 'ç',      // 파랑과 장밋빛
    light: { bg: '#F5F6FA', you: '#234A9E', you2: '#1A3A80', youInk: '#FFFFFF', youSoft: '#E6ECF9', board: '#17327A', boardFo: '#CAD7F7', num: '#FFD9A0', me: '#A8325A', me2: '#8A2547', meInk: '#FFFFFF', meSoft: '#FBE8EE' },
    dark: { bg: '#111318', you: '#9DB8F5', you2: '#B7CBF9', youInk: '#0B1E4A', youSoft: '#1D2840', board: '#152C66', boardFo: '#C2D0F3', num: '#FFD9A0', me: '#F5A0BB', me2: '#F9BACE', meInk: '#46091F', meSoft: '#3A1D28' } },
  { id: 'it', dir: 'italiano', name: '이탈리아어', mark: 'è',      // 올리브빛과 토마토빛
    light: { bg: '#F6F7F1', you: '#4A6118', you2: '#3A4D12', youInk: '#FFFFFF', youSoft: '#EDF2DE', board: '#33440F', boardFo: '#DCE8BE', num: '#FFD36A', me: '#963A2A', me2: '#7A2D20', meInk: '#FFFFFF', meSoft: '#FBE9E4' },
    dark: { bg: '#121410', you: '#BFD68A', you2: '#D0E3A4', youInk: '#1F2B06', youSoft: '#28301A', board: '#2F3F0E', boardFo: '#D3E0B2', num: '#FFD36A', me: '#F5A896', me2: '#F9BFB1', meInk: '#460F06', meSoft: '#3B211C' } },
  { id: 'id', dir: 'indonesia', name: '인도네시아어', mark: 'id',      // 바틱의 밤빛과 쪽빛
    light: { bg: '#F9F5F0', you: '#6B4220', you2: '#533217', youInk: '#FFFFFF', youSoft: '#F5EADF', board: '#46290F', boardFo: '#EBD5BD', num: '#FFCF6B', me: '#3B4C9B', me2: '#2E3C7D', meInk: '#FFFFFF', meSoft: '#E8EBF8' },
    dark: { bg: '#151210', you: '#E0B48B', you2: '#EBC8A7', youInk: '#33200C', youSoft: '#33271C', board: '#40260F', boardFo: '#E3CBB0', num: '#FFCF6B', me: '#A9B6F5', me2: '#C0CAF9', meInk: '#101A4A', meSoft: '#212642' } },
];
const BASE = { light: { surface: '#FFFFFF', ink: '#1F1C1A', ink2: '#48433F', muted: '#6C655F', line: '#E3DED8', line2: '#CBC4BC', boardInk: '#FFFFFF', mark: '#FFEBB0', bad: '#A3151C', badSoft: '#FBE7E6', ok: '#17653F' },
  dark: { surface: '#1F1C1A', ink: '#F4F0EC', ink2: '#D4CDC7', muted: '#A9A19A', line: '#38332F', line2: '#544D47', boardInk: '#FFFFFF', mark: '#4D3E10', bad: '#FF9F96', badSoft: '#3B1D1B', ok: '#6FCB98' } };
const colorsOf = (a, k) => ({ ...BASE[k], ...a[k] });
const vars = c => Object.entries(c).map(([k, v]) => `--${k.replace(/[A-Z]/g, x => '-' + x.toLowerCase())}:${v}`).join(';');
const cssOf = a => `:root{--z:1;--sans:Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic","Segoe UI",Roboto,sans-serif;${vars(colorsOf(a, 'light'))};color-scheme:light}\n@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${vars(colorsOf(a, 'dark'))};color-scheme:dark}}\n:root[data-theme=dark]{${vars(colorsOf(a, 'dark'))};color-scheme:dark}`;
module.exports = { APPS, colorsOf, cssOf };

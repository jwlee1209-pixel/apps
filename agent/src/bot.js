'use strict';
// 텔레그램 창구: 주인 연결(짝 코드), 명령, 승인 버튼, 파일 주고받기
const crypto = require('crypto');
const config = require('./config');
const secrets = require('./secrets');
const claude = require('./claude');
const schedule = require('./tools/schedule');
const memory = require('./tools/memory');
const mail = require('./tools/mail');
const calendar = require('./tools/calendar');
const race = require('./tools/race');
const daangn = require('./tools/daangn');
const price = require('./tools/price');
const phone = require('./tools/phone');
const knicks = require('./tools/knicks');
const horse = require('./tools/horse');
const conformation = require('./tools/conformation');
const battery = require('./tools/battery');
const bets = require('./tools/bets');
const inbox = require('./tools/inbox');
const { readTable } = require('./tools/xlsx');
const { Telegram } = require('./telegram');
const { Agent } = require('./agent');
const { log, note, sleep, clip, fmtKst } = require('./core');

const HELP = `길잡이 비서입니다. 하고 싶은 일을 그냥 글로 보내세요.
예) 이번 토요일 저녁 7시 강남역 근처 한식당 4명 예약해 줘
예) 내일 오전 서울→부산 KTX 남은 자리 알려 줘
예) 안 읽은 메일 중 중요한 것만 정리해 줘
예) 다음 주 일정 보여 줘 / 금요일 3시 치과 일정 넣어 줘
예) 연말 휴진하는 동네 병원 조사해서 보고서로
예) 평일 아침 7시에 날씨와 오늘 일정 알려 줘
예) 이번 주 경마 예상 보여 줘 (출마표 예상기 HTML 파일을 이 대화에 한 번 보내 두세요)
예) 배당판 사진 + ‘서울 5경주’ → 시장 5두와 예상기 결과
예) 서울 5경주 베팅 → 기대 회수율 90% 이상인 승식별 조합 묶음과 사유(모의) / 오늘 서울 베팅 조합 → 배당 문턱 조건표 / 베팅 성적
예) 당근에서 접이식 자전거 15만원 이하 찾아서 정리해 줘 / 계속 찾아 줘(새 매물 알림)
예) 인터넷에서 에어팟 프로 최저가 찾아 줘 / 이 상품 30만원 아래로 내리면 알려 줘(가격 알림)
예) 우유 2L·계란 30구·신라면 멀티팩 장보기 — 제일 싸게 장바구니에 담아 줘
예) 이 선크림 실제 사용 후기만(광고·협찬 빼고) 정리해 줘 / (가진 화장품 사진) 이거 보유 제품에 넣어 줘
예) 가온식당에 전화해서 토요일 저녁 7시 4명 예약해 줘 — 걸기 전에 승인을 받고, AI 비서라고 밝히고 겁니다(설정 화면 ⑫에서 연결)
예) (이퀴미터 리포트 PDF를 보내며) 분석해 줘 → 말혈통정보·K-NICKS·조교 자료를 붙인 조교 분석 Word 보고서
예) (예전 이퀴미터 리포트 여러 개) 비교 기준으로 넣어 줘 / (K-NICKS 결과 엑셀) → 저절로 저장
예) 가온마루 → 마명만 보내면 종합평가: 마적·5대 혈통표·도시지·경주성적·조교·K-NICKS III(부마×모마)를 모은 Word 보고서
예) (경주마 옆모습 사진·걸음걸이 영상·경매 카탈로그 PDF를 보내며) 평가해 줘 → 1세마 체형·보행 평가 Word 평가서(5~10분)
예) 배터리 10% → 꺼지기 전에 할 일(충전돼지 앱 단추·오늘 남은 일정)을 바로 보냄

명령: /new 새 대화 · /stop 멈추기 · /status 상태 · /budget 5 하루 한도($) · /schedules 예약 목록 · /memory 메모 보기 · /battery 배터리 방전 대비 · /bet 서울 5 베팅 조합`;

// 이퀴미터 리포트 알아보기: 주인이 그렇게 말했거나, 파일 이름·PDF 제목에 있으면
const EQ_WORDS = /이퀴|equim|아리오네오|arioneo|조교\s*분석/i;
function eqPdf(name, buf) {
  if (/equim|이퀴|arioneo/i.test(name)) return true;
  const n = buf.length, s = buf.subarray(0, Math.min(n, 65536)).toString('latin1') + buf.subarray(Math.max(0, n - 65536)).toString('latin1');
  return /\/Title\s*\(\s*(Equimetre|Arioneo)/i.test(s);
}
// 받은 표(엑셀·CSV)의 앞부분을 글로
function tablePreview(buf, name) {
  try {
    const sheets = readTable(buf, name);
    const sh = sheets.slice().sort((a, b) => b.rows.length - a.rows.length)[0];
    if (!sh) return '(빈 표)';
    const head = `시트 ${sheets.map(x => `${x.name}(${x.rows.length}줄)`).join(', ')} — ${sh.name} 앞 40줄:`;
    return clip(head + '\n' + sh.rows.slice(0, 40).map(r => r.join('\t')).join('\n'), 20000);
  } catch (e) { return `(표를 읽지 못함: ${e.message})`; }
}
const GROUP_MS = 1500;
const TG_MAX = 20 * 1024 * 1024;   // 텔레그램이 봇에게 내주는 파일 크기 한도
const isVideo = (name, mime) => /^video\//.test(mime || '') || /\.(mp4|mov|m4v|webm)$/i.test(name || '');
const mb = n => (n / 1048576).toFixed(1) + 'MB';

class Bot {
  constructor() {
    this.tg = null;
    this.groups = new Map();   // 여러 장 묶음(media_group_id) 모으는 중
    this.getting = 0;          // 파일을 내려받는 중인 메시지 수
    this.running = false;
    this.pending = new Map(); // 승인 대기
    this.badTries = new Map();
    this.me = null;
    this.status = '꺼짐';
    this.agent = new Agent(this.channel());
  }
  owner() { return config.get().telegram.ownerChatId; }
  channel() {
    const to = () => this.owner();
    return {
      send: t => (this.tg && to() ? this.tg.sendText(to(), t).catch(e => log('보내기 실패', e.message)) : Promise.resolve()),
      edit: (id, t) => (this.tg && to() ? this.tg.editText(to(), id, t) : Promise.resolve()),
      sendPhoto: (b, c) => (this.tg && to() ? this.tg.sendPhoto(to(), b, c).catch(e => log('사진 보내기 실패', e.message)) : Promise.resolve()),
      sendDocument: (b, n, c) => (this.tg && to() ? this.tg.sendDocument(to(), b, n, c) : Promise.reject(new Error('텔레그램 연결 없음'))),
      sendPhotos: items => (this.tg && to() ? this.tg.sendPhotoUrls(to(), items) : Promise.resolve()),
      typing: () => (this.tg && to() ? this.tg.typing(to()) : null),
      approve: q => this.approve(q),
      receiving: () => this.getting > 0 || this.groups.size > 0,
      battery: o => this.batteryCard(o),
    };
  }

  async start() {
    const token = secrets.get('telegramToken');
    if (!token) { this.status = '봇 토큰 없음'; return; }
    if (this.running) await this.stop();
    this.tg = new Telegram(token);
    try {
      this.me = await this.tg.getMe();
    } catch (e) {
      this.status = '봇 토큰 확인 실패: ' + e.message;
      log(this.status);
      this.tg = null;
      return;
    }
    this.running = true;
    this.status = '연결됨';
    this.ctl = new AbortController();
    this.loop = this.poll(this.ctl.signal);
    note('텔레그램', `@${this.me.username} 연결`);
  }
  async stop() {
    this.running = false;
    if (this.ctl) this.ctl.abort();
    try { await this.loop; } catch {}
    this.status = '꺼짐';
  }

  async poll(signal) {
    let offset = config.get().telegram.offset || 0;
    let backoff = 1000;
    while (this.running) {
      try {
        const ups = await this.tg.getUpdates(offset, 50, signal);
        backoff = 1000;
        for (const u of ups) {
          offset = u.update_id + 1;
          config.update({ telegram: { offset } });
          this.onUpdate(u).catch(e => log('업데이트 처리 오류', e));
        }
      } catch (e) {
        if (!this.running) break;
        if (e.code === 401 || e.code === 404) { this.status = '봇 토큰이 더는 맞지 않습니다'; this.running = false; break; }
        if (e.code === 409) this.status = '같은 봇을 다른 곳에서도 쓰고 있습니다(한 곳에서만 실행)';
        log('텔레그램 받기 오류', e.message);
        await sleep(backoff);
        backoff = Math.min(backoff * 2, 60000);
      }
    }
  }

  async onUpdate(u) {
    if (u.callback_query) return this.onCallback(u.callback_query);
    const m = u.message;
    if (!m || !m.chat) return;
    const chat = m.chat.id;
    const owner = this.owner();
    if (!owner) return this.tryPair(m);
    if (chat !== owner) return; // 주인이 아니면 대답하지 않는다
    if (m.media_group_id) return this.groupAdd(m);   // 여러 장을 한 번에 보낸 것은 모아서 한 번에
    const text = (m.text || m.caption || '').trim();
    if (text.startsWith('/')) return this.command(text);
    // 승인 대기 중 글로 답하기
    if (this.pending.size && /^(예|네|응|ㅇㅇ|좋아|승인|확인|yes|ok|y)$/i.test(text)) return this.resolveLatest(true);
    if (this.pending.size && /^(아니|아니요|아뇨|거절|취소|no|n)$/i.test(text)) return this.resolveLatest(false);
    const bt = m.text && battery.isCall(text);   // ‘배터리 10%’ — 곧 꺼질 휴대폰이라 Claude 를 거치지 않고 바로 답한다
    if (bt) return this.batteryCard(bt);
    const bet = m.text && bets.isCall(text);     // ‘서울 5경주 베팅’ — 출발이 가까울 때 쓰는 말이라 역시 바로 셈한다
    if (bet) return this.betJob(text, bet);
    const content = await this.contentOf([m], text);
    if (!content) return;
    const r = this.agent.submit(content);
    if (r === 'queued') await this.tg.sendPlain(owner, '(하던 일에 이어서 반영할게요. 멈추려면 /stop)');
  }
  // 베팅 조합: 비서용 크롬을 쓰는 일이라 하던 일이 있으면 그 뒤에 한다
  async betJob(said, o) {
    if (this.agent.submit({ said, go: io => bets.run(o, io) }, { kind: 'direct' }) === 'waiting') await this.tg.sendPlain(this.owner(), '하던 일이 끝나는 대로 셈하겠습니다. 급하면 /stop 을 보낸 뒤 다시 보내 주세요.');
  }
  // 배터리 안내: 단추 달린 글을 먼저 보내고, 오늘 남은 일정은 캘린더를 읽는 대로 이어 보낸다
  async batteryCard(o = {}) {
    const to = this.owner(), c = o.ready ? battery.ready() : battery.card(o);
    await this.tg.sendText(to, c.text, { reply_markup: c.markup });
    if (o.ready) return;
    try { const t = await battery.today(); if (t) await this.tg.sendText(to, t); } catch (e) { log('배터리 안내: 일정을 읽지 못함', e.message); }
  }
  groupAdd(m) {
    const id = m.media_group_id;
    let g = this.groups.get(id);
    if (!g) { g = { msgs: [], timer: null }; this.groups.set(id, g); }
    g.msgs.push(m);
    clearTimeout(g.timer);
    g.timer = setTimeout(() => { this.groups.delete(id); this.flushGroup(g.msgs).catch(e => log('묶음 처리 오류', e)); }, GROUP_MS);
  }
  async flushGroup(msgs) {
    msgs.sort((a, b) => a.message_id - b.message_id);
    const text = msgs.map(x => String(x.caption || '').trim()).filter(Boolean).join('\n');
    if (text.startsWith('/')) return this.command(text);
    const content = await this.contentOf(msgs, text);
    if (!content) return;
    const r = this.agent.submit(content);
    if (r === 'queued') await this.tg.sendPlain(this.owner(), '(하던 일에 이어서 반영할게요. 멈추려면 /stop)');
  }

  // 받은 메시지(들) → Claude 에게 줄 내용. 받은 파일은 받은 파일함(inbox)에 저장하고 이름을 알려 준다(도구가 그 이름으로 씀).
  async contentOf(msgs, text) {
    this.getting++;
    try { return await this.readMsgs(msgs, text); } finally { this.getting--; }
  }
  async readMsgs(msgs, text) {
    const blocks = [], got = [], notes = [];
    const eqHint = EQ_WORDS.test(text || '');
    let pdfShown = 0, hidden = 0;
    const say = t => this.tg.sendPlain(this.owner(), t);
    try {
      for (const m of msgs) {
        if (m.photo && m.photo.length) {
          const best = m.photo[m.photo.length - 1];
          const { buf } = await this.tg.download(best.file_id, 10 * 1024 * 1024);
          got.push({ name: inbox.save(buf, `photo${got.length + 1}.jpg`), kind: '사진' });
          blocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: buf.toString('base64') } });
        } else if (m.video || m.animation || (m.document && isVideo(m.document.file_name, m.document.mime_type))) {
          // 걸음걸이 영상(소리 없는 영상은 텔레그램이 animation 으로 보낸다). Claude 에게는 이름만 알리고 도구가 파일을 쓴다
          const d = m.video || m.animation || m.document, ext = /quicktime/.test(d.mime_type || '') ? '.mov' : /webm/.test(d.mime_type || '') ? '.webm' : '.mp4';
          const fname = isVideo(d.file_name) ? d.file_name : `video${got.length + 1}${ext}`, tooBig = async () => {
            await say(`영상 ‘${fname}’${d.file_size ? `(${mb(d.file_size)})` : ''}은 텔레그램이 봇에게 내주는 크기(20MB)를 넘어 받지 못했습니다. 다음 가운데 편한 방법으로 다시 주세요.\n① 텔레그램에서 ‘파일’이 아니라 ‘동영상’으로 보내기(앱이 줄여서 보냄)\n② 집 PC의 폴더(${conformation.folder()})에 넣고 “PC 폴더에서 ${(fname.match(/hip[\s_#.-]*\d+/i) || ['이 말'])[0].replace(/_/g, ' ')} 평가해 줘”라고 보내기\n③ 영상 파일을 바로 받는 인터넷 주소 보내기`);
            notes.push(`[영상 ${fname} 은 20MB 를 넘어 받지 못함 — 다시 보내는 방법을 주인에게 이미 안내했음. 주인이 영상 없이 하라고 하기 전에는 이 말의 평가를 시작하지 마세요.]`);
          };
          if (d.file_size > TG_MAX) { await tooBig(); continue; }
          let buf; try { ({ buf } = await this.tg.download(d.file_id, TG_MAX)); } catch (e) { if (!/too big|너무 큽니다/i.test(e.message)) throw e; await tooBig(); continue; }
          got.push({ name: inbox.save(buf, fname), kind: `영상${d.duration ? ` ${d.duration}초` : ''}, ${mb(buf.length)}` });
        } else if (m.document) {
          const d = m.document, fname = d.file_name || 'file', mime = d.mime_type || '';
          if (/\.html?$/i.test(fname)) {
            if (d.file_size > TG_MAX) {   // 큰 예상 프로그램(경주예측 등)은 텔레그램이 봇에게 내주지 않는다
              await say(`‘${fname}’(${mb(d.file_size)})은 텔레그램이 봇에게 내주는 크기(20MB)를 넘어 받지 못했습니다. 집 PC 설정 화면 ⑧의 ‘넣기’에서 이 파일을 고르거나, 비서 프로그램 옆 ‘베팅’ 폴더에 두세요(다음 예상·베팅 때 스스로 가져갑니다).`);
              notes.push(`[예상 프로그램 ${fname} 은 20MB 를 넘어 받지 못함 — 넣는 방법을 이미 안내했음]`);
              continue;
            }
            const { buf } = await this.tg.download(d.file_id, 40 * 1024 * 1024);
            if (conformation.inspect(buf)) {   // ‘체형·보행 평가’ 프로그램
              try { const r = conformation.saveProgram(buf); await say(conformation.programText(r)); notes.push(`[체형·보행 평가 프로그램 ${conformation.verT(r)}을 저장함]`); } catch (e) { await say(e.message); }
              continue;
            }
            // 그 밖의 HTML = 출마표 예상기 파일로 저장(경마 예상에 씀)
            const saved = race.saveModel(fname, buf);
            const now = race.models().map(x => x.name).join(', ');
            await say(`예상기 파일로 저장했습니다: ${saved}\n지금 쓰는 예상기: ${now}\n“이번 주 경마 예상”이라고 보내면 이 예상기로 계산합니다.`);
            notes.push(`[예상기 파일 ${saved} 를 저장함]`);
          } else if (/\.(xlsx|xlsm|xls|csv|tsv)$/i.test(fname) || /spreadsheet|ms-excel|text\/csv/.test(mime)) {
            const { buf } = await this.tg.download(d.file_id, 20 * 1024 * 1024);
            const saved = inbox.save(buf, fname);
            if (knicks.looksLike(buf, fname)) {
              // K-NICKS 결과 표 = 저장해 두고 이퀴미터 분석에 씀
              const t = knicks.load(buf, fname);
              await say(knicks.loadText(t));
              notes.push(`[K-NICKS 결과 표 ${fname} 를 저장함: ${t.n}두 — 이퀴미터 분석에 씀]`);
            } else {
              got.push({ name: saved, kind: '표' });
              blocks.push({ type: 'text', text: `[첨부 표 ${fname}]\n${tablePreview(buf, fname)}` });
            }
          } else if (/^image\/(jpeg|png|gif|webp)$/.test(mime)) {
            const { buf } = await this.tg.download(d.file_id, TG_MAX), small = buf.length <= 5e6;   // 큰 원본 사진은 저장만 하고 도구가 읽는다
            got.push({ name: inbox.save(buf, fname), kind: small ? '사진' : `사진 원본 ${mb(buf.length)}, 커서 내용은 붙이지 않음` });
            if (small) blocks.push({ type: 'image', source: { type: 'base64', media_type: mime, data: buf.toString('base64') } });
          } else if (mime === 'application/pdf' || /\.pdf$/i.test(fname)) {
            const { buf } = await this.tg.download(d.file_id, 20 * 1024 * 1024);
            const saved = inbox.save(buf, fname);
            // 이퀴미터 리포트로 보이면 내용을 붙이지 않는다(도구가 따로 읽음). 다른 PDF 는 두 개까지만 붙인다.
            const eq = eqHint || eqPdf(fname, buf);
            const attach = !eq && pdfShown < 2;
            if (!eq && !attach) hidden++;
            got.push({ name: saved, kind: eq ? 'PDF, 이퀴미터 리포트로 보임' : attach ? 'PDF' : 'PDF, 내용은 붙이지 않음' });
            if (attach) { pdfShown++; blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') }, title: fname }); }
          } else if (/\.json$/i.test(fname) && d.file_size > 2 * 1024 * 1024 || /체형.*자료/.test(fname) && /\.json$/i.test(fname)) {
            // 체형 평가 자료 묶음(대장·구매마 기록·경매 결과·지난 평가)
            const { buf } = await this.tg.download(d.file_id, TG_MAX);
            if (!conformation.isData(buf)) { await say(`이 JSON 파일(${fname})은 비서가 쓰는 자료가 아닙니다.`); continue; }
            const r = conformation.importData(buf);
            await say(`체형 평가 자료를 넣었습니다(${r.n}건${r.kept ? `, 이 PC 것이 더 새것이라 그대로 둔 것 ${r.kept}건` : ''}).\n${conformation.dataText()}`);
            notes.push('[체형 평가 자료 파일을 저장함]');
          } else if (/^text\//.test(mime) || /\.(txt|md|json)$/i.test(fname)) {
            const { buf } = await this.tg.download(d.file_id, 2 * 1024 * 1024);
            if (bets.isRules(buf)) { await say(bets.rulesText(bets.importRules(buf))); notes.push('[베팅 조합의 과거 회수율 근거 파일을 저장함]'); continue; }
            blocks.push({ type: 'text', text: `[첨부 파일 ${fname}]\n${clip(buf.toString('utf8'), 60000)}` });
          } else {
            await say(/\.hei[cf]$/i.test(fname) ? `아이폰 HEIC 사진(${fname})은 못 읽습니다. ‘파일’이 아니라 ‘사진’으로 보내면 텔레그램이 JPG 로 바꿔 보냅니다.` : `이 파일 형식은 아직 못 읽습니다(${fname}). 사진·영상(MP4·MOV)·PDF·엑셀·글 파일을 보내 주세요.`);
          }
        } else if (m.location) {
          const { latitude: y, longitude: x } = m.location, v = m.venue;
          blocks.push({ type: 'text', text: `[받은 위치] ${v ? `${v.title}${v.address ? ` (${v.address})` : ''}, ` : ''}위도 ${y}, 경도 ${x} — https://map.kakao.com/link/map/${encodeURIComponent((v && v.title || '받은 위치').replace(/[,/]/g, ' '))},${y},${x}` });
        } else if (m.voice || m.audio || m.video_note) {
          await say('음성은 아직 못 알아듣습니다. 휴대폰 키보드의 마이크(받아쓰기)로 글을 보내 주세요.');
          return null;
        }
      }
    } catch (e) {
      await say('파일을 받지 못했습니다: ' + e.message);
      return null;
    }
    const media = blocks.length > 0 || got.length > 0;
    if (!text && !media) return null;   // 저장만 하고 끝난 것(예상기·K-NICKS 표) — 비서를 부르지 않음
    if (got.length) blocks.push({ type: 'text', text: `[받은 파일 — 도구에는 이 이름을 그대로 쓰세요] ${got.map((g, i) => `${i + 1}) ${g.name} (${g.kind})`).join(' · ')}` +
      (hidden ? `\n(PDF 가 여러 개라 처음 ${pdfShown}개만 내용을 붙였습니다. 나머지도 같은 종류로 보이면 이름으로 도구를 부르세요.)` : '') });
    if (notes.length) blocks.push({ type: 'text', text: notes.join('\n') });
    const hn = media ? null : horse.onlyName(text);   // 마명만 보냈으면(K-NICKS 결과 표에 있는 이름) 비서에게 알려 준다
    if (hn) blocks.push({ type: 'text', text: `(‘${hn.name}’은 K-NICKS 결과 표에 있는 말 이름${hn.hrNo ? `, 마번 ${hn.hrNo}` : ''}. 앞 대화에 대한 답이 아니면 horse_evaluate 로 종합평가하라는 뜻)` });
    blocks.push({ type: 'text', text: text || '(글 없이 보냈습니다. 이퀴미터 리포트면 분석하고, 경주마 옆모습 사진·걸음걸이 영상·경매 카탈로그면 체형·보행 평가 안내대로 하고, 그 밖에 무엇을 할지 모르면 짧게 물어보세요.)' });
    return blocks;
  }

  async tryPair(m) {
    const text = String(m.text || '').trim();
    const code = (text.match(/(\d{6})/) || [])[1];
    const t = config.get().telegram;
    const chat = m.chat.id;
    const tries = this.badTries.get(chat) || 0;
    if (tries >= 5) return;
    if (m.chat.type !== 'private') return;
    if (code && t.pairCode && code === t.pairCode && Date.now() < t.pairUntil) {
      const name = [m.from && m.from.first_name, m.from && m.from.last_name].filter(Boolean).join(' ');
      config.update({ telegram: { ownerChatId: chat, ownerName: name, pairCode: '', pairUntil: 0 } });
      note('텔레그램', `주인 연결: ${name}`);
      await this.tg.sendText(chat, `연결됐습니다, ${name}님. 이제 이 대화창으로 일을 시키시면 됩니다.\n\n${HELP}`);
      return;
    }
    this.badTries.set(chat, tries + 1);
    await this.tg.sendPlain(chat, '집 PC 설정 화면에 나온 6자리 연결 코드를 보내 주세요.');
  }

  async command(text) {
    const [cmd, ...rest] = text.split(/\s+/);
    const arg = rest.join(' ');
    const owner = this.owner();
    const say = t => this.tg.sendText(owner, t);
    switch (cmd.replace(/@.*/, '').toLowerCase()) {
      case '/start': case '/help': return say(HELP);
      case '/new': this.agent.reset(); return say('새 대화를 시작합니다.');
      case '/stop': return say(this.agent.stop() ? '멈추는 중입니다…' : '하고 있는 일이 없습니다.');
      case '/status': {
        const c = config.get();
        const acc = Object.values(mail.accounts()).map(a => a.label).join('·') || '없음';
        const cal = calendar.which();
        const ph = phone.status();
        const tel = ph.ready ? `연결됨(${ph.number}) · 오늘 ${ph.today}/${ph.dailyMax}통${ph.busy ? ' · 통화 중' : ''}` : '연결 안 됨';
        return say(`상태: ${this.agent.busy ? '일하는 중' : '쉬는 중'}\n오늘 쓴 돈 약 $${claude.todayUsd().toFixed(2)} / 한도 $${c.dailyBudgetUsd} · 이번 달 약 $${claude.monthUsd().toFixed(2)}\n모델: ${c.model}\n메일: ${acc} · 일정: ${[cal.naver && '네이버', cal.google && '구글'].filter(Boolean).join('·') || '없음'}\n전화: ${tel}\n시각: ${fmtKst(new Date())}`);
      }
      case '/budget': {
        const v = parseFloat(arg);
        if (!(v > 0 && v <= 100)) return say('예) /budget 5  (하루 한도, 달러, 100 이하)');
        config.update({ dailyBudgetUsd: v });
        return say(`하루 한도를 $${v} 로 바꿨습니다.`);
      }
      case '/battery': return this.batteryCard(/준비|대비|미리/.test(arg) ? { ready: true } : { pct: /^\d{1,3}%?$/.test(arg) ? parseInt(arg, 10) : null });
      case '/bet': {
        const o = bets.isCall(`베팅 ${arg}`.trim());
        return o ? this.betJob(`베팅 ${arg}`.trim(), o) : say('예) /bet 서울 5 (그 경주의 조합 묶음) · /bet 오늘 서울 (배당 문턱 조건표) · /bet 성적 (모의 장부)');
      }
      case '/schedules': return say(schedule.listText());
      case '/memory': return say(memory.text() || '기억한 것이 없습니다.');
      default: return say('모르는 명령입니다. /help');
    }
  }

  // ── 승인
  approve({ title, detail = '', photo = null, timeoutMs = 20 * 60e3 }) {
    const owner = this.owner();
    if (!this.tg || !owner) return Promise.resolve(false);
    const id = crypto.randomBytes(4).toString('hex');
    const markup = { inline_keyboard: [[{ text: '✅ 승인', callback_data: `ap:${id}:y` }, { text: '❌ 거절', callback_data: `ap:${id}:n` }]] };
    const text = `${title}\n\n${detail}`.trim();
    return new Promise(async resolve => {
      const entry = { resolve, msg: null, timer: null, title };
      this.pending.set(id, entry);
      entry.timer = setTimeout(() => this.finish(id, false, '시간이 지나 취소됨'), timeoutMs);
      try {
        if (photo) {
          if (text.length > 900) await this.tg.sendText(owner, text);
          entry.msg = await this.tg.sendPhoto(owner, photo, text.length > 900 ? title : text, { reply_markup: markup });
        } else entry.msg = await this.tg.sendText(owner, text, { reply_markup: markup });
      } catch (e) {
        log('승인 요청 보내기 실패', e.message);
        this.finish(id, false);
      }
    });
  }
  finish(id, ok, why) {
    const e = this.pending.get(id);
    if (!e) return;
    this.pending.delete(id);
    clearTimeout(e.timer);
    note(ok ? '승인' : '거절', e.title + (why ? ` (${why})` : ''));
    if (e.msg && this.tg) {
      this.tg.editMarkup(this.owner(), e.msg.message_id, { inline_keyboard: [[{ text: ok ? '✅ 승인함' : `❌ ${why || '거절함'}`, callback_data: 'ap:done' }]] });
    }
    e.resolve(ok);
  }
  resolveLatest(ok) {
    const id = [...this.pending.keys()].pop();
    if (id) this.finish(id, ok);
  }
  async onCallback(q) {
    if (!q.message || q.message.chat.id !== this.owner()) return this.tg.answer(q.id);
    const m = String(q.data || '').match(/^ap:([0-9a-f]+):([yn])$/);
    if (!m) return this.tg.answer(q.id);
    if (!this.pending.has(m[1])) return this.tg.answer(q.id, '이미 끝난 요청입니다');
    await this.tg.answer(q.id, m[2] === 'y' ? '승인' : '거절');
    this.finish(m[1], m[2] === 'y');
  }

  // 예약 작업·알림·당근 찾는 물건
  async tickSchedules() {
    if (!this.tg || !this.owner()) return;
    if (!this.watching && daangn.loadW().length) {
      this.watching = true;
      const to = this.owner();
      daangn.watchCheck({ send: t => this.tg.sendText(to, t), photos: items => this.tg.sendPhotoUrls(to, items) })
        .catch(e => log('당근 확인 오류', e.message)).finally(() => { this.watching = false; });
    }
    if (!this.pricing && price.load().length) {
      this.pricing = true;
      const to = this.owner();
      price.watchCheck({ send: t => this.tg.sendText(to, t) })
        .catch(e => log('가격 알림 확인 오류', e.message)).finally(() => { this.pricing = false; });
    }
    if (!this.charging && battery.due()) {
      this.charging = true;
      const to = this.owner();
      battery.night().then(t => (t ? this.tg.sendText(to, t) : null)).catch(e => log('충전 알림 오류', e.message)).finally(() => { this.charging = false; });
    }
    for (const it of schedule.due()) {
      if (it.kind === 'remind') await this.tg.sendText(this.owner(), `⏰ ${it.text}${it.late ? ' (PC가 꺼져 있어 늦게 알림)' : ''}`).catch(() => {});
      else this.agent.submit(it.text, { kind: 'schedule' });
    }
  }
}

async function testToken(token) {
  try {
    const me = await new Telegram(token).getMe();
    return { ok: true, message: `@${me.username} (${me.first_name})`, username: me.username };
  } catch (e) { return { ok: false, message: e.code === 401 || e.code === 404 ? '봇 토큰이 맞지 않습니다.' : e.message }; }
}

module.exports = { Bot, testToken, HELP };

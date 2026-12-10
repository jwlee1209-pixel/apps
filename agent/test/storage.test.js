'use strict';
// 저장 파일을 읽지 못해도 설정·비밀 값을 빈 값으로 덮어쓰지 않는지
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { tempHome } = require('./helpers');

const home = tempHome();
process.env.GILNAVI_POWERSHELL = 'gilnavi-no-such-powershell';
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
const secrets = require('../src/secrets');
secrets._setRetryMs(10);

const F = n => path.join(home, n);
const ls = () => fs.readdirSync(home);
const real = { telegram: { ownerChatId: 4242, ownerName: '길동' }, gmail: { address: 'me@example.com' }, naver: { id: 'gildong' }, firstRunDone: true };

test('설정: 처음 실행 · 정상 · 깨진 파일은 남기고 잘 읽혔던 판으로 되살림', () => {
  assert.equal(config.load().telegram.ownerChatId, null);
  assert.equal(config.loadInfo().status, 'first');

  fs.writeFileSync(F('config.json'), '﻿' + JSON.stringify(real)); // 메모장이 붙이는 BOM 도 읽는다
  assert.equal(config.load().naver.id, 'gildong');
  assert.equal(config.loadInfo().status, 'ok');
  assert.ok(fs.existsSync(F('config.json.good')));

  fs.writeFileSync(F('config.json'), '{"telegram": {"ownerCh');   // 쓰다 만 파일
  const c = config.load();
  assert.equal(config.loadInfo().status, 'recovered');
  assert.equal(c.telegram.ownerChatId, 4242);
  assert.equal(c.gmail.address, 'me@example.com');
  assert.match(config.loadInfo().reason, /config\.json\.good 에서 되살렸습니다/);
  const kept = ls().filter(n => n.startsWith('config.json.unreadable-'));
  assert.equal(kept.length, 1);
  assert.equal(fs.readFileSync(F(kept[0]), 'utf8'), '{"telegram": {"ownerCh');
  assert.equal(JSON.parse(fs.readFileSync(F('config.json'), 'utf8')).naver.id, 'gildong');

  // 파일이 사라져도 백업에서
  fs.unlinkSync(F('config.json'));
  assert.equal(config.load().naver.id, 'gildong');
  assert.equal(config.loadInfo().status, 'recovered');
});

test('설정: 빈 설정으로 덮였어도 남겨 둔 원본이 읽히면 되살림', () => {
  for (const n of ls()) if (n.startsWith('config.json')) fs.unlinkSync(F(n));
  fs.writeFileSync(F('config.json'), JSON.stringify({ firstRunDone: true }));
  fs.writeFileSync(F('config.json.unreadable-20261211-070600'), JSON.stringify(real));
  const c = config.load();
  assert.equal(c.telegram.ownerChatId, 4242);
  assert.equal(config.loadInfo().status, 'recovered');
  assert.ok(ls().includes('config.json.restored-20261211-070600'));
  // 읽을 백업이 하나도 없으면 원본은 남기고 빈 설정으로 시작(저장은 계속 가능)
  for (const n of ls()) if (n.startsWith('config.json')) fs.unlinkSync(F(n));
  fs.writeFileSync(F('config.json'), 'not json');
  fs.writeFileSync(F('config.json.bak'), 'also bad');
  config.load();
  assert.equal(config.loadInfo().status, 'unreadable');
  assert.ok(config.loadInfo().kept);
  config.update({ naver: { id: 'gildong' } });
  assert.equal(JSON.parse(fs.readFileSync(F('config.json'), 'utf8')).naver.id, 'gildong');
});

test('비밀 값: 풀지 못하면 파일을 그대로 두고, 다시 저장할 때 옆에 남겼다가 나중에 되살림', async () => {
  await secrets.set({ anthropicKey: 'sk-ant-test-1234', telegramToken: '123:AAA' });
  assert.equal(fs.readFileSync(F('secrets.dat'), 'utf8').slice(0, 6), 'plain:');
  const good = fs.readFileSync(F('secrets.dat'), 'utf8');

  // DPAPI 로 저장된 파일인데 PowerShell 을 못 띄우는 경우
  fs.writeFileSync(F('secrets.dat'), 'dpapi:QUJDRA==');
  await secrets.load();
  assert.equal(secrets.loadInfo().status, 'failed');
  assert.match(secrets.loadInfo().reason, /PowerShell 을 실행하지 못했습니다/);
  assert.equal(secrets.get('anthropicKey'), '');
  assert.equal(fs.readFileSync(F('secrets.dat'), 'utf8'), 'dpapi:QUJDRA==');  // 그대로

  // 사용자가 키 하나를 다시 넣으면: 예전 파일은 옆에 남기고 새로 쓴다
  await secrets.set({ naverAppPassword: 'NEWPASS12345' });
  const kept = ls().filter(n => n.startsWith('secrets.dat.unreadable-'));
  assert.equal(kept.length, 1);
  assert.equal(fs.readFileSync(F(kept[0]), 'utf8'), 'dpapi:QUJDRA==');

  // 나중에 그 남긴 파일이 풀리면(여기서는 평문으로 바꿔 흉내) 빠진 값만 되살려 합친다
  fs.writeFileSync(F(kept[0]), good);
  await secrets.load();
  assert.equal(secrets.loadInfo().status, 'ok');
  assert.deepEqual(secrets.loadInfo().restored.sort(), ['anthropicKey', 'telegramToken']);
  assert.equal(secrets.get('anthropicKey'), 'sk-ant-test-1234');
  assert.equal(secrets.get('naverAppPassword'), 'NEWPASS12345');
  assert.ok(ls().some(n => n.startsWith('secrets.dat.restored-')));
  await secrets.load();
  assert.equal(secrets.get('telegramToken'), '123:AAA');
});

test('목록 파일: 깨지면 바로 전 판(.bak)으로', () => {
  const f = F('memo.json');
  core.writeJson(f, [1, 2]);
  core.writeJson(f, [1, 2, 3]);
  assert.deepEqual(JSON.parse(fs.readFileSync(f + '.bak', 'utf8')), [1, 2]);
  fs.writeFileSync(f, '[1, 2, 3');
  assert.deepEqual(core.readJson(f, []), [1, 2]);
  fs.unlinkSync(f + '.bak');
  assert.deepEqual(core.readJson(f, []), []);
  assert.ok(ls().some(n => n.startsWith('memo.json.unreadable-')));
});

'use strict';
// 설정 화면의 스크립트가 문법 오류 없이 돌아가는지(v1.5 에서 한 줄 오류로 화면 전체가 멈췄던 일 재발 방지)
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const page = require('../src/setup-page');

test('설정 화면 스크립트 문법', () => {
  for (const html of [page.html('t0ken'), page.message('제목', '내용')]) {
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new vm.Script(m[1]), '설정 화면 스크립트 문법 오류');
    }
  }
});

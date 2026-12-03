#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Mal(말) — 쉬운 문법, 파이썬의 힘.

Mal 코드를 파이썬 코드로 바꿔 실행한다. 파이썬 라이브러리(pandas·numpy·matplotlib·scikit-learn …)를 그대로 쓴다.

  python mal.py 프로그램.mal        실행
  python mal.py                     대화형(한 줄씩)
  python mal.py --py 프로그램.mal   바뀐 파이썬 코드 보기
  python mal.py --check 프로그램.mal 문법만 검사
  python mal.py -e "show 1 + 2"     한 줄 실행

이 파일 하나가 언어 전체(글자 나누기 → 문법 읽기 → 파이썬 코드 만들기 → 실행 도구)다.
브라우저 편집기(Pyodide)도 같은 파일을 쓴다.
"""
import sys
import os
import re
import io
import math
import json
import types
import keyword as _pykw
import difflib
import traceback
import unicodedata

MAL_VERSION = "1.0"

# ═══════════════════════════════════════════════════════════════
# 1. 오류
# ═══════════════════════════════════════════════════════════════


class MalSyntaxError(Exception):
    """문법 오류: 줄·칸 번호(1부터)와 한국어 설명."""

    def __init__(self, msg, line=None, col=None, hint=None):
        super().__init__(msg)
        self.msg = msg
        self.line = line
        self.col = col
        self.hint = hint


# ═══════════════════════════════════════════════════════════════
# 2. 글자 나누기 (lexer)
# ═══════════════════════════════════════════════════════════════

KEYWORDS = {
    'if', 'elif', 'else', 'then', 'end', 'repeat', 'while', 'for', 'in', 'fun', 'function',
    'return', 'stop', 'skip', 'break', 'continue', 'class', 'try', 'catch', 'finally',
    'use', 'import', 'from', 'as', 'and', 'or', 'not', 'is', 'true', 'false', 'none',
    'True', 'False', 'None', 'global', 'pass',
}
# 줄 끝에 오면 다음 줄로 이어지는 낱말·기호
CONT_OPS = {'+', '-', '*', '/', '//', '%', '^', '**', '==', '!=', '<', '>', '<=', '>=', '=',
            '+=', '-=', '*=', '/=', '%=', '^=', '**=', '//=', ',', '|', '->', '.'}
CONT_WORDS = {'and', 'or', 'not', 'in', 'is', 'to', 'step', 'contains'}
OPS = sorted(['**=', '//=', '**', '//', '==', '!=', '<=', '>=', '->', '+=', '-=', '*=', '/=', '%=', '^=',
              '+', '-', '*', '/', '%', '^', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', '.', ':',
              '|', ';', '@'], key=len, reverse=True)
CLOSE = {'(': ')', '[': ']', '{': '}'}
NUM_RE = re.compile(r'(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?')
NAME_RE = re.compile(r'[^\W\d]\w*')


class Tok:
    __slots__ = ('k', 'v', 'line', 'col', 'sp')

    def __init__(self, k, v, line, col, sp):
        self.k, self.v, self.line, self.col, self.sp = k, v, line, col, sp

    def __repr__(self):
        return 'Tok(%s,%r,%d:%d%s)' % (self.k, self.v, self.line, self.col, ',sp' if self.sp else '')


def _next_code_char(src, i):
    """i 다음 줄부터, 빈 줄·주석 줄을 건너뛴 첫 글자와 그 다음 글자."""
    n = len(src)
    while i < n:
        c = src[i]
        if c in ' \t\r\n':
            i += 1
        elif c == '#':
            while i < n and src[i] != '\n':
                i += 1
        else:
            return c, (src[i + 1] if i + 1 < n else '')
    return '', ''


def lex(src, line0=1, col0=1):
    toks = []
    i, n = 0, len(src)
    line, col = line0, col0
    stack = []  # 열린 괄호 (기호, 줄, 칸)
    sp = True

    def err(msg, l=None, c=None, hint=None):
        raise MalSyntaxError(msg, l or line, c or col, hint)

    while i < n:
        c = src[i]
        if c == '\n':
            if not stack:
                last = toks[-1] if toks else None
                cont = last is not None and ((last.k == 'op' and last.v in CONT_OPS) or
                                             (last.k == 'name' and last.v in CONT_WORDS))
                if not cont:
                    nc, nc2 = _next_code_char(src, i + 1)
                    if (nc == '|') or (nc == '.' and (nc2.isalpha() or nc2 == '_')):
                        cont = True
                if not cont and last is not None and last.k != 'nl':
                    toks.append(Tok('nl', '\n', line, col, sp))
            i += 1
            line += 1
            col = 1
            sp = True
            continue
        if c in ' \t\r﻿':
            i += 1
            col += 1
            sp = True
            continue
        if c == '#':
            while i < n and src[i] != '\n':
                i += 1
            continue
        if c == '\\' and i + 1 < n and src[i + 1] == '\n':
            # 줄 끝 \ : 다음 줄로 이어짐
            i += 2
            line += 1
            col = 1
            sp = True
            continue
        # 글자열
        m_prefix = re.match(r'([rRfF]?)("""|\'\'\'|"|\')', src[i:i + 4])
        if m_prefix and (m_prefix.group(1) == '' or not (toks and toks[-1].k == 'name' and not sp)):
            pre, q = m_prefix.group(1), m_prefix.group(2)
            raw = pre in ('r', 'R')
            sl, sc = line, col
            j = i + len(pre) + len(q)
            parts, buf = [], []
            l2, c2 = line, col + len(pre) + len(q)
            while True:
                if j >= n:
                    err('따옴표(%s)가 닫히지 않았습니다' % q, sl, sc, '글자는 "안녕"처럼 같은 따옴표로 열고 닫습니다')
                ch = src[j]
                if src.startswith(q, j):
                    j += len(q)
                    c2 += len(q)
                    break
                if ch == '\n' and len(q) == 1:
                    err('따옴표(%s)가 닫히지 않았습니다' % q, sl, sc, '여러 줄 글자는 """ … """ 로 씁니다')
                if ch == '\\' and not raw and j + 1 < n:
                    e = src[j + 1]
                    simple = {'n': '\n', 't': '\t', 'r': '\r', '\\': '\\', '"': '"', "'": "'",
                              '{': '{', '}': '}', '0': '\0', '\n': ''}
                    if e in simple:
                        buf.append(simple[e])
                        if e == '\n':
                            l2 += 1
                            c2 = 1
                        else:
                            c2 += 2
                        j += 2
                        continue
                    if e == 'u' and re.match(r'[0-9a-fA-F]{4}', src[j + 2:j + 6]):
                        buf.append(chr(int(src[j + 2:j + 6], 16)))
                        j += 6
                        c2 += 6
                        continue
                    if e == 'x' and re.match(r'[0-9a-fA-F]{2}', src[j + 2:j + 4]):
                        buf.append(chr(int(src[j + 2:j + 4], 16)))
                        j += 4
                        c2 += 4
                        continue
                    buf.append('\\')
                    j += 1
                    c2 += 1
                    continue
                if ch == '{' and not raw:
                    if src.startswith('{{', j):
                        buf.append('{')
                        j += 2
                        c2 += 2
                        continue
                    # {식} 또는 {식:형식}
                    k = j + 1
                    depth, colon = 0, None
                    el, ec = l2, c2 + 1
                    while True:
                        if k >= n:
                            err('글자 안의 { 가 닫히지 않았습니다', l2, c2, '중괄호를 글자로 쓰려면 {{ 또는 \\{ 로 씁니다')
                        ch2 = src[k]
                        if ch2 in '"\'':
                            # 안쪽 글자열 건너뛰기
                            q2 = ch2
                            k += 1
                            while k < n and src[k] != q2:
                                if src[k] == '\\':
                                    k += 1
                                if src[k] == '\n':
                                    err('글자 안의 { 가 닫히지 않았습니다', l2, c2)
                                k += 1
                            k += 1
                            continue
                        if ch2 == '\n':
                            if len(q) == 1:
                                err('글자 안의 { 가 닫히지 않았습니다', l2, c2, '중괄호를 글자로 쓰려면 {{ 또는 \\{ 로 씁니다')
                        if ch2 in '([{':
                            depth += 1
                        elif ch2 in ')]}':
                            if depth == 0:
                                break
                            depth -= 1
                        elif ch2 == ':' and depth == 0 and colon is None:
                            colon = k
                        k += 1
                    inner = src[j + 1:k]
                    spec = None
                    if colon is not None:
                        cand = src[colon + 1:k]
                        if re.fullmatch(r'[\w<>=^+\- #0,._%]*', cand):
                            spec = cand
                            inner = src[j + 1:colon]
                    if not inner.strip():
                        err('글자 안의 { } 가 비었습니다', l2, c2, '값을 넣으려면 {이름}, 중괄호 자체는 {{ }} 로 씁니다')
                    if buf:
                        parts.append(''.join(buf))
                        buf = []
                    parts.append(('expr', inner, el, ec, spec))
                    nl = src.count('\n', j, k + 1)
                    if nl:
                        l2 += nl
                        c2 = k + 1 - src.rfind('\n', j, k + 1)
                    else:
                        c2 += k + 1 - j
                    j = k + 1
                    continue
                if ch == '}' and not raw and src.startswith('}}', j):
                    buf.append('}')
                    j += 2
                    c2 += 2
                    continue
                buf.append(ch)
                if ch == '\n':
                    l2 += 1
                    c2 = 1
                else:
                    c2 += 1
                j += 1
            if buf or not parts:
                parts.append(''.join(buf))
            toks.append(Tok('str', parts, sl, sc, sp))
            i = j
            line, col = l2, c2
            sp = False
            continue
        m = NUM_RE.match(src, i)
        if m and (c.isdigit() or (c == '.' and i + 1 < n and src[i + 1].isdigit())):
            s = m.group(0)
            toks.append(Tok('num', s, line, col, sp))
            i += len(s)
            col += len(s)
            sp = False
            if i < n and (src[i].isalpha() or src[i] == '_') and not src[i].isascii():
                pass
            elif i < n and (src[i].isalpha() or src[i] == '_'):
                err("숫자 '%s' 바로 뒤에 글자 '%s'가 붙었습니다" % (s, src[i]), line, col, '띄어 쓰거나, 이름은 글자로 시작합니다(예: x2)')
            continue
        m = NAME_RE.match(src, i)
        if m:
            s = m.group(0)
            toks.append(Tok('name', s, line, col, sp))
            i += len(s)
            col += len(s)
            sp = False
            continue
        for op in OPS:
            if src.startswith(op, i):
                break
        else:
            op = None
        if op is None or op == '@':
            if src.startswith('&&', i):
                err("'&&' 대신 and 를 씁니다", line, col, '예: if a > 1 and b > 2')
            if src.startswith('||', i):
                err("'||' 대신 or 를 씁니다", line, col, '예: if a > 1 or b > 2')
            if c == '!':
                err("'!' 대신 not 을 씁니다", line, col, "같지 않다는 != 로 씁니다")
            if c == '@':
                err("'@'는 쓰지 않습니다", line, col)
            if c in '“”‘’':
                err("모양이 다른 따옴표(%s)입니다. 키보드의 \" 또는 ' 로 바꾸세요" % c, line, col)
            err("이해할 수 없는 글자 '%s'" % c, line, col)
        if op in '([{':
            stack.append((op, line, col))
        elif op in ')]}':
            if not stack:
                err("'%s'를 열지 않았는데 닫았습니다" % op, line, col)
            o, ol, oc = stack.pop()
            if CLOSE[o] != op:
                err("'%s'(%d번째 줄)를 '%s'로 닫았습니다" % (o, ol, op), line, col, "'%s'로 닫아야 합니다" % CLOSE[o])
        if op == ';' and not stack:
            if toks and toks[-1].k != 'nl':
                toks.append(Tok('nl', ';', line, col, sp))
        else:
            if op == '++' or src.startswith('++', i):
                err("'++' 대신 x += 1 처럼 씁니다", line, col)
            toks.append(Tok('op', op, line, col, sp))
        i += len(op)
        col += len(op)
        sp = False
    if stack:
        o, ol, oc = stack[-1]
        err("'%s'가 닫히지 않았습니다" % o, ol, oc, "'%s'로 닫아야 합니다" % CLOSE[o])
    if toks and toks[-1].k != 'nl':
        toks.append(Tok('nl', '\n', line, col, sp))
    toks.append(Tok('eof', None, line, col, True))
    return toks


# ═══════════════════════════════════════════════════════════════
# 3. 문법 읽기 (parser) → 나무(AST)
# ═══════════════════════════════════════════════════════════════

class N:
    """나무 마디: N('kind', line, 필드=값 …)"""
    __slots__ = ('kind', 'line', 'col', 'f')

    def __init__(self, kind, line, col=0, **f):
        self.kind, self.line, self.col, self.f = kind, line, col, f

    def __getattr__(self, k):
        try:
            return self.f[k]
        except KeyError:
            raise AttributeError(k)

    def __repr__(self):
        return 'N(%s %s)' % (self.kind, self.f)


# 표(table) 흐름 단계: 이름 해석 방식
#  expr  : 열 이름이면 그 열, 아니면 변수 (예: where weight > 500)
#  assign: 이름 = 식, … (add, summarize)
#  cols  : 열 이름 목록(열이 아니면 변수 값) (select, drop, group, unique, count, 그림)
#  sort  : 열 이름 + desc/asc
VERBS = {
    'where': 'expr', 'keep': 'expr', 'map': 'expr', 'each': 'expr', 'any': 'expr', 'all': 'expr',
    'add': 'assign', 'summarize': 'assign', 'summary': 'assign',
    'sort': 'sort', 'select': 'cols', 'drop': 'cols', 'group': 'cols', 'unique': 'cols',
    'count': 'cols', 'rename': 'rename', 'join': 'join',
    'bar': 'cols', 'line': 'cols', 'scatter': 'cols', 'hist': 'cols', 'pie': 'cols', 'box': 'cols',
    'learn': 'cols', 'cluster': 'cols',
}
BLOCK_WORDS = {'if': 'if', 'repeat': 'repeat', 'for': 'repeat', 'while': 'repeat', 'fun': 'fun',
               'function': 'fun', 'class': 'class', 'try': 'try'}
CMP_OPS = {'==', '!=', '<', '>', '<=', '>='}


class Parser:
    def __init__(self, toks, lines=None):
        self.t = toks
        self.i = 0
        self.lines = lines or []
        self.loop = 0
        self.fun = 0
        self.cls = 0
        self.ctx = []   # 'class' / 'fun' 쌓기(메서드인지 알기)
        self.nest = 0   # 함수 부르기 ( ) · [ ] 안: 흐름 단계의 값은 하나만(쉼표는 바깥 것)
        self.cond = 0   # 조건 자리(if·while·where): '=' 도 '같다'로(SQL 버릇)

    # ── 도우미
    def peek(self, k=0):
        return self.t[min(self.i + k, len(self.t) - 1)]

    def next(self):
        tok = self.t[self.i]
        self.i += 1
        return tok

    def at(self, k, v=None, off=0):
        tok = self.peek(off)
        return tok.k == k and (v is None or tok.v == v)

    def at_op(self, *vs):
        tok = self.peek()
        return tok.k == 'op' and tok.v in vs

    def at_word(self, *vs):
        tok = self.peek()
        return tok.k == 'name' and tok.v in vs

    def accept(self, k, v=None):
        if self.at(k, v):
            return self.next()
        return None

    def err(self, msg, tok=None, hint=None):
        tok = tok or self.peek()
        raise MalSyntaxError(msg, tok.line, tok.col, hint)

    def expect_op(self, v, what=None):
        if self.at('op', v):
            return self.next()
        tok = self.peek()
        prev = self.peek(-1)
        if what is None and tok.k in ('name', 'num', 'str') and prev.k == 'name' and prev.v not in KEYWORDS:
            arg = tok.v if tok.k != 'str' else '"…"'
            what = "괄호 없이 부르기('%s %s')는 줄 맨 앞에서만 됩니다. 여기서는 %s(%s) 처럼 쓰세요" % (prev.v, arg, prev.v, arg)
        self.err("'%s'가 있어야 하는데 %s이(가) 있습니다" % (v, describe_tok(tok)), tok, what)

    def expect_name(self, what='이름'):
        tok = self.peek()
        if tok.k == 'name' and tok.v not in KEYWORDS:
            return self.next()
        if tok.k == 'name':
            self.err("'%s'는 Mal 낱말이라 %s(으)로 쓸 수 없습니다" % (tok.v, what), tok, '다른 이름을 쓰세요(예: %s_)' % tok.v)
        self.err('%s이(가) 있어야 하는데 %s이(가) 있습니다' % (what, describe_tok(tok)), tok)

    def end_stmt(self):
        tok = self.peek()
        if tok.k in ('nl', 'eof'):
            if tok.k == 'nl':
                self.next()
            return
        if tok.k == 'op' and tok.v == ':' and self.peek(1).k in ('nl', 'eof'):
            self.next()
            return self.end_stmt()
        hint = None
        if tok.k == 'op' and tok.v == '=':
            hint = "같은지 비교할 때는 == 를 씁니다"
        elif tok.k == 'name' and tok.v in ('end', 'else', 'elif', 'catch', 'finally'):
            hint = "'%s'는 줄의 맨 앞에 혼자 씁니다" % tok.v
        elif tok.k in ('name', 'num', 'str') and self.peek(-1).k in ('name', 'num', 'str'):
            hint = '두 값 사이에 연산자(+, , 등)가 빠지지 않았는지 보세요'
        self.err('이 줄을 끝까지 이해하지 못했습니다(%s)' % describe_tok(tok), tok, hint)

    def skip_nl(self):
        while self.at('nl'):
            self.next()

    # ── 프로그램·블록
    def program(self):
        body = []
        self.skip_nl()
        while not self.at('eof'):
            if self.at_word('end'):
                self.err("'end'가 너무 많습니다(닫을 블록이 없음)", hint='위쪽의 if·repeat·fun 과 end 의 짝을 세어 보세요')
            if self.at_word('else', 'elif', 'catch', 'finally'):
                self.err("'%s' 앞에 짝이 되는 %s 가 없습니다" % (self.peek().v, 'try' if self.peek().v in ('catch', 'finally') else 'if'))
            body.append(self.statement())
            self.skip_nl()
        return body

    def block(self, opener, stops=('end',)):
        """opener: (낱말, 토큰). stops 낱말 중 하나가 나올 때까지 문장들."""
        body = []
        self.skip_nl()
        while True:
            tok = self.peek()
            if tok.k == 'eof':
                w, ot = opener
                raise MalSyntaxError("%d번째 줄의 '%s'를 닫는 'end'가 없습니다" % (ot.line, w), ot.line, ot.col,
                                     "블록 끝에 'end'를 쓰세요")
            if tok.k == 'name' and tok.v in stops:
                return body
            if tok.k == 'name' and tok.v in ('else', 'elif', 'catch', 'finally', 'end') and tok.v not in stops:
                w, ot = opener
                self.err("'%s'가 여기 올 수 없습니다(%d번째 줄 '%s' 블록 안)" % (tok.v, ot.line, w))
            body.append(self.statement())
            self.skip_nl()

    def close_end(self, opener):
        w, ot = opener
        tok = self.peek()
        if not self.at_word('end'):
            self.err("'end'가 있어야 합니다(%d번째 줄 '%s')" % (ot.line, w), tok)
        self.next()
        # end if / end repeat … (짝 확인)
        nxt = self.peek()
        if nxt.k == 'name' and nxt.v in BLOCK_WORDS:
            if BLOCK_WORDS.get(nxt.v) != BLOCK_WORDS.get(w, w):
                self.err("'end %s'로 '%s' 블록(%d번째 줄)을 닫았습니다" % (nxt.v, w, ot.line), nxt,
                         "'end %s' 또는 그냥 'end'로 닫으세요" % w)
            self.next()
        self.end_stmt()

    def header_end(self):
        """블록 머리 끝: 줄바꿈(파이썬 버릇의 ':'도 받아 줌)."""
        if self.at_op(':'):
            self.next()
        tok = self.peek()
        if tok.k not in ('nl', 'eof'):
            self.err('블록 머리 줄 끝에 %s이(가) 있습니다' % describe_tok(tok), tok, '블록 안의 문장은 다음 줄부터 씁니다')
        self.skip_nl()

    # ── 문장
    def statement(self):
        tok = self.peek()
        if tok.k == 'name':
            v = tok.v
            m = getattr(self, 'st_' + v, None) if v in KEYWORDS or v in ('repeat',) else None
            if m:
                return m()
            if v == 'end':
                self.err("'end'가 너무 많습니다")
        return self.simple_statement()

    def simple_statement(self, one_line=False):
        tok = self.peek()
        if tok.k == 'name' and tok.v in ('return', 'stop', 'skip', 'break', 'continue', 'pass', 'global'):
            return getattr(self, 'st_' + tok.v)(one_line=one_line)
        e = self.expr_top(stmt=True)
        if self.at_op(','):
            items = [e]
            while self.accept('op', ','):
                items.append(self.expr_top())
            e = N('tuple', tok.line, tok.col, items=items)
            if not self.at_op('='):
                self.err('쉼표로 늘어놓은 줄은 a, b = 1, 2 처럼 값을 넣을 때만 씁니다',
                         hint='여러 값을 보여 주려면 show a, b')
        if self.at_op('=', '+=', '-=', '*=', '/=', '%=', '^=', '**=', '//='):
            targets = [e]
            op = self.next()
            if op.v == '=':
                value = self.rhs()
                while self.at_op('='):
                    targets.append(value)
                    self.next()
                    value = self.rhs()
            else:
                value = self.rhs()
            for t in targets:
                self.check_target(t, op)
            node = N('assign', tok.line, tok.col, targets=targets, op=op.v, value=value)
        else:
            node = N('expr', tok.line, tok.col, e=e)
        if not one_line:
            self.end_stmt()
        return node

    def rhs(self):
        v = self.expr_top()
        if self.at_op(','):
            items = [v]
            while self.accept('op', ','):
                items.append(self.expr_top())
            v = N('tuple', v.line, v.col, items=items)
        return v

    def check_target(self, t, op):
        if t.kind in ('name', 'attr', 'index'):
            if t.kind == 'name' and t.id in KEYWORDS:
                self.err("'%s'에는 값을 넣을 수 없습니다" % t.id)
            return
        if t.kind == 'tuple' and op.v == '=':
            for x in t.items:
                self.check_target(x, op)
            return
        if t.kind == 'call':
            raise MalSyntaxError('함수 부르기에는 값을 넣을 수 없습니다', t.line, t.col, '같은지 비교하려면 == 를 씁니다')
        raise MalSyntaxError('= 왼쪽에는 이름(변수)이 와야 합니다', op.line, op.col, '같은지 비교하려면 == 를 씁니다')

    def st_return(self, one_line=False):
        tok = self.next()
        if not self.fun:
            self.err("'return'은 함수(fun) 안에서만 씁니다", tok)
        value = None
        if not self.at('nl') and not self.at('eof') and not self.at_word('else'):
            value = self.expr_top()
            if self.at_op(','):
                items = [value]
                while self.accept('op', ','):
                    items.append(self.expr_top())
                value = N('tuple', tok.line, tok.col, items=items)
        if not one_line:
            self.end_stmt()
        return N('return', tok.line, tok.col, value=value)

    def _loopword(self, kind, one_line=False):
        tok = self.next()
        if not self.loop:
            self.err("'%s'는 반복(repeat) 안에서만 씁니다" % tok.v, tok)
        if not one_line:
            self.end_stmt()
        return N(kind, tok.line, tok.col)

    def st_stop(self, one_line=False):
        return self._loopword('break', one_line)

    st_break = st_stop

    def st_skip(self, one_line=False):
        return self._loopword('continue', one_line)

    st_continue = st_skip

    def st_pass(self, one_line=False):
        tok = self.next()
        if not one_line:
            self.end_stmt()
        return N('pass', tok.line, tok.col)

    def st_global(self, one_line=False):
        tok = self.next()
        names = [self.expect_name().v]
        while self.accept('op', ','):
            names.append(self.expect_name().v)
        if not one_line:
            self.end_stmt()
        return N('global', tok.line, tok.col, names=names)

    def st_if(self):
        tok = self.next()
        opener = ('if', tok)
        cond = self.condition()
        if self.at_word('then'):
            # 한 줄 if: if 조건 then 문장 [else 문장]
            self.next()
            body = [self.simple_statement(one_line=True)]
            orelse = []
            if self.at_word('else'):
                self.next()
                orelse = [self.simple_statement(one_line=True)]
            self.end_stmt()
            return N('if', tok.line, tok.col, branches=[(cond, body)], orelse=orelse)
        self.header_end()
        branches = [(cond, self.block(opener, ('else', 'elif', 'end')))]
        orelse = []
        while True:
            if self.at_word('elif') or (self.at_word('else') and self.at('name', 'if', 1)):
                if self.peek().v == 'else':
                    self.next()
                self.next()
                c = self.condition()
                self.header_end()
                branches.append((c, self.block(opener, ('else', 'elif', 'end'))))
                continue
            if self.at_word('else'):
                self.next()
                self.header_end()
                orelse = self.block(opener, ('end',))
            break
        self.close_end(opener)
        return N('if', tok.line, tok.col, branches=branches, orelse=orelse)

    def loop_body(self, opener):
        self.loop += 1
        try:
            body = self.block(opener)
        finally:
            self.loop -= 1
        self.close_end(opener)
        return body

    def st_repeat(self):
        tok = self.next()
        opener = (tok.v, tok)
        nxt = self.peek()
        # repeat (무한)
        if nxt.k in ('nl', 'eof') or (nxt.k == 'op' and nxt.v == ':'):
            self.header_end()
            return N('while', tok.line, tok.col, cond=None, until=False, body=self.loop_body(opener))
        if nxt.k == 'name' and nxt.v == 'while':
            self.next()
            cond = self.condition()
            self.header_end()
            return N('while', tok.line, tok.col, cond=cond, until=False, body=self.loop_body(opener))
        if nxt.k == 'name' and nxt.v == 'until':
            self.next()
            cond = self.condition()
            self.header_end()
            return N('while', tok.line, tok.col, cond=cond, until=True, body=self.loop_body(opener))
        # repeat i = 1 to 10 [step 2]
        if nxt.k == 'name' and nxt.v not in KEYWORDS and self.at('op', '=', 1):
            var = self.next().v
            self.next()
            a = self.expr_add()
            if not self.at_word('to'):
                self.err("'repeat %s = 처음 to 끝' 처럼 'to'가 있어야 합니다" % var, hint='예: repeat i = 1 to 10')
            self.next()
            b = self.expr_add()
            step = None
            if self.at_word('step'):
                self.next()
                step = self.expr_add()
            self.header_end()
            return N('range_loop', tok.line, tok.col, var=var, a=a, b=b, step=step, body=self.loop_body(opener))
        # repeat x in 목록 / repeat a, b in 목록
        j = 0
        names_ok = True
        while True:
            tk = self.peek(j)
            if not (tk.k == 'name' and tk.v not in KEYWORDS):
                names_ok = False
                break
            j += 1
            if self.at('op', ',', j):
                j += 1
                continue
            break
        if names_ok and self.at('name', 'in', j):
            names = []
            while True:
                names.append(self.next().v)
                if not self.accept('op', ','):
                    break
            self.next()  # in
            it = self.expr_top()
            self.header_end()
            return N('for', tok.line, tok.col, names=names, iter=it, body=self.loop_body(opener))
        if tok.v == 'for':
            self.err("'for 이름 in 목록' 또는 'for i = 1 to 10' 처럼 씁니다")
        # repeat 5 times
        n_expr = self.expr_or()
        if not self.at_word('times'):
            self.err("'repeat' 다음을 이해하지 못했습니다", hint='repeat 5 times · repeat i = 1 to 10 · repeat x in 목록 · repeat while 조건')
        self.next()
        self.header_end()
        return N('times', tok.line, tok.col, n=n_expr, body=self.loop_body(opener))

    st_for = st_repeat

    def st_while(self):
        tok = self.next()
        opener = ('while', tok)
        cond = self.condition()
        self.header_end()
        return N('while', tok.line, tok.col, cond=cond, until=False, body=self.loop_body(opener))

    def params(self):
        self.expect_op('(')
        ps = []
        seen_default = False
        while not self.at_op(')'):
            star = ''
            if self.at_op('*', '**'):
                star = self.next().v
            nm = self.expect_name('매개변수 이름')
            default = None
            if self.at_op('=') or (self.at_op(':') and not star):
                self.next()
                default = self.expr_lambda()
                seen_default = True
            elif seen_default and not star:
                self.err("기본값이 있는 매개변수 뒤에 기본값 없는 '%s'가 올 수 없습니다" % nm.v, nm)
            ps.append((star, nm.v, default))
            if not self.accept('op', ','):
                break
        self.expect_op(')')
        return ps

    def st_fun(self):
        tok = self.next()
        opener = (tok.v, tok)
        name = self.expect_name('함수 이름')
        if not self.at_op('('):
            self.err("함수 이름 뒤에 ( )가 있어야 합니다", hint='예: fun add(a, b)  ·  매개변수가 없으면 fun hello()')
        ps = self.params()
        method = bool(self.ctx) and self.ctx[-1] == 'class'
        self.fun += 1
        self.ctx.append('fun')
        saved_loop = self.loop
        self.loop = 0
        try:
            if self.at_op('='):
                # 한 줄 함수: fun sq(x) = x * x
                self.next()
                e = self.expr_top()
                self.end_stmt()
                body = [N('return', e.line, e.col, value=e)]
            else:
                self.header_end()
                body = self.block(opener)
                self.close_end(opener)
        finally:
            self.fun -= 1
            self.ctx.pop()
            self.loop = saved_loop
        return N('fun', tok.line, tok.col, name=name.v, params=ps, body=body, method=method)

    st_function = st_fun

    def st_class(self):
        tok = self.next()
        opener = ('class', tok)
        name = self.expect_name('클래스 이름')
        base = None
        if self.at_op('('):
            self.next()
            if not self.at_op(')'):
                base = self.expr_top()
            self.expect_op(')')
        self.header_end()
        self.cls += 1
        self.ctx.append('class')
        try:
            body = self.block(opener)
        finally:
            self.cls -= 1
            self.ctx.pop()
        self.close_end(opener)
        return N('class', tok.line, tok.col, name=name.v, base=base, body=body)

    def st_try(self):
        tok = self.next()
        opener = ('try', tok)
        self.header_end()
        body = self.block(opener, ('catch', 'finally', 'end'))
        cname, cbody, fbody = None, None, None
        if self.at_word('catch'):
            self.next()
            if self.at('name') and self.peek().v not in KEYWORDS:
                cname = self.next().v
            self.header_end()
            cbody = self.block(opener, ('finally', 'end'))
        if self.at_word('finally'):
            self.next()
            self.header_end()
            fbody = self.block(opener, ('end',))
        if cbody is None and fbody is None:
            self.err("'try' 블록에는 'catch' 또는 'finally'가 있어야 합니다", tok)
        self.close_end(opener)
        return N('try', tok.line, tok.col, body=body, cname=cname, cbody=cbody, fbody=fbody)

    def dotted(self):
        parts = [self.expect_name('라이브러리 이름').v]
        while self.accept('op', '.'):
            parts.append(self.expect_name('라이브러리 이름').v)
        return '.'.join(parts)

    def st_use(self):
        # use math · use pandas as pd · use sqrt, pi from math · use * from math
        tok = self.next()
        items = []
        if self.at_op('*'):
            self.next()
            items.append(('*', None))
        else:
            while True:
                nm = self.dotted()
                alias = None
                if self.at_word('as'):
                    self.next()
                    alias = self.expect_name('별명').v
                items.append((nm, alias))
                if not self.accept('op', ','):
                    break
        if self.at_word('from'):
            self.next()
            mod = self.dotted()
            self.end_stmt()
            return N('from', tok.line, tok.col, mod=mod, items=items)
        if any(nm == '*' for nm, _ in items):
            self.err("'use * from 라이브러리' 처럼 from 이 있어야 합니다")
        self.end_stmt()
        return N('import', tok.line, tok.col, items=items)

    st_import = st_use

    def st_from(self):
        # 파이썬 버릇: from math import sqrt, pi
        tok = self.next()
        mod = self.dotted()
        if not (self.at_word('import') or self.at_word('use')):
            self.err("'from 라이브러리 import 이름' 또는 'use 이름 from 라이브러리' 처럼 씁니다")
        self.next()
        items = []
        if self.at_op('*'):
            self.next()
            items.append(('*', None))
        else:
            while True:
                nm = self.expect_name().v
                alias = None
                if self.at_word('as'):
                    self.next()
                    alias = self.expect_name('별명').v
                items.append((nm, alias))
                if not self.accept('op', ','):
                    break
        self.end_stmt()
        return N('from', tok.line, tok.col, mod=mod, items=items)

    # 문장이 될 수 없는 낱말로 시작
    def st_else(self):
        self.err("'else' 앞에 짝이 되는 'if'가 없습니다")

    st_elif = st_else

    def st_catch(self):
        self.err("'%s' 앞에 짝이 되는 'try'가 없습니다" % self.peek().v)

    st_finally = st_catch

    def st_then(self):
        self.err("'then'은 한 줄 if 에서 씁니다: if 조건 then 문장")

    # ── 식(expression)
    def cmd_call_ok(self, stmt):
        """문장 머리(또는 = 오른쪽)의 '이름 값' → 괄호 없는 함수 부르기 (show "안녕")."""
        t0, t1 = self.peek(), self.peek(1)
        if t0.k != 'name' or t0.v in KEYWORDS or not t1.sp:
            return False
        if t1.k in ('num', 'str'):
            return True
        if t1.k == 'name':
            if t1.v in ('and', 'or', 'in', 'is', 'if', 'else', 'to', 'step', 'contains', 'then', 'times', 'as', 'from'):
                return False
            if t1.v in ('not',):
                return not self.at('name', 'in', 2)
            return True
        if t1.k == 'op':
            if t1.v in ('(', '{') or (t1.v == '[' and stmt):
                return True
            if t1.v in ('-', '+') and stmt:
                t2 = self.peek(2)
                return not t2.sp and t2.k in ('num', 'name', 'op') and not (t2.k == 'op' and t2.v not in '([')
        return False

    def expr_top(self, stmt=False):
        """문장·대입 오른쪽·조건 자리의 식: 괄호 없는 부르기 허용, 흐름(|) 포함."""
        if self.cmd_call_ok(stmt):
            name = self.next()
            func = N('name', name.line, name.col, id=name.v)
            # show 는 오른쪽 전체를 보여 줌: show 표 | where … | top 5  ==  show (표 | where … | top 5)
            args, kwargs = self.cmd_args(pipes=(name.v == 'show'))
            e = N('call', name.line, name.col, func=func, args=args, kwargs=kwargs, cmd=True)
            return self.pipe_tail(e)
        return self.expr_pipe()

    def cmd_args(self, single=False, pipes=False):
        args, kwargs = [], []
        while True:
            if self.at('name') and self.at('op', ':', 1) and self.peek().v not in KEYWORDS:
                k = self.next().v
                self.next()
                kwargs.append((k, self.expr_lambda()))
            else:
                if kwargs:
                    self.err('이름 붙인 값(이름: 값) 뒤에 이름 없는 값이 올 수 없습니다')
                args.append(self.pipe_tail(self.expr_lambda()) if pipes else self.expr_lambda())
            if single or not self.accept('op', ','):
                break
        return args, kwargs

    def expr_pipe(self):
        e = self.expr_lambda()
        return self.pipe_tail(e)

    def expr_arg(self):
        """( ) · [ ] 안의 값 하나: 흐름(|)도 되지만 단계마다 값은 하나."""
        self.nest += 1
        try:
            return self.pipe_tail(self.expr_lambda())
        finally:
            self.nest -= 1

    def pipe_tail(self, e):
        while self.at_op('|'):
            bar = self.next()
            if e.kind == 'call' and e.cmd and e.func.kind == 'name' and e.func.id in ('save', 'write', 'append'):
                raise MalSyntaxError("'%s … | …' 는 %s 가 먼저 실행되어 흐름에 값이 넘어가지 않습니다" % (e.func.id, e.func.id),
                                     bar.line, bar.col, "%s(값 | sort, \"파일\") 처럼 괄호로 묶으세요" % e.func.id)
            e = self.pipe_stage(e, bar)
        return e

    def pipe_stage(self, left, bar):
        tok = self.peek()
        if tok.k == 'op' and tok.v == '(':
            fn = self.expr_postfix()
            return N('pipe', bar.line, bar.col, left=left, verb=None, func=fn, args=[], kwargs=[], raw=None)
        if tok.k != 'name' or tok.v in KEYWORDS:
            self.err("'|' 다음에는 할 일(함수 이름)이 와야 합니다", tok, '예: 표 | where 체중 > 500 | sort 체중')
        name = self.next()
        func = N('name', name.line, name.col, id=name.v)
        while self.at_op('.') and self.at('name', None, 1):
            self.next()
            a = self.next()
            func = N('attr', a.line, a.col, obj=func, name=a.v)
        verb = name.v if func.kind == 'name' and name.v in VERBS else None
        mode = VERBS.get(verb)
        one = self.nest > 0
        args, kwargs, extra = [], [], {}
        nxt = self.peek()
        if nxt.k == 'op' and nxt.v == '(' and not nxt.sp and mode is None:
            self.next()
            args, kwargs = self.call_args()
        elif nxt.k in ('nl', 'eof') or (nxt.k == 'op' and nxt.v in ('|', ')', ']', '}', ',')) or (nxt.k == 'name' and nxt.v in ('then', 'else')):
            pass
        elif mode == 'assign':
            while True:
                nm = self.expect_name('새 열 이름')
                if not self.at_op('=', ':'):
                    self.err("'%s 이름 = 식' 처럼 = 가 있어야 합니다" % verb, hint='예: | add 비율 = 승 / 출주')
                self.next()
                args.append((nm.v, self.expr_lambda()))
                if one or not self.accept('op', ','):
                    break
        elif mode == 'sort':
            while True:
                if self.at('name') and self.at('op', ':', 1) and self.peek().v in ('desc', 'asc'):
                    k = self.next()                       # sort desc: true
                    self.next()
                    flag = self.expr_lambda()
                    if flag.kind == 'const' and flag.v in ('True', 'False'):
                        args.append((N('name', k.line, k.col, id='it'), (k.v == 'desc') == (flag.v == 'True')))
                    else:
                        self.err("'%s:' 뒤에는 true 나 false 를 씁니다" % k.v, k, '보통은 | sort desc 처럼 씁니다')
                elif self.at_word('desc', 'asc') and self.peek(1).k in ('nl', 'eof') or \
                        (self.at_word('desc', 'asc') and self.peek(1).k == 'op' and self.peek(1).v in ('|', ')', ']', ',')):
                    k = self.next()                       # 목록 | sort desc (값 자체를 거꾸로)
                    args.append((N('name', k.line, k.col, id='it'), k.v == 'desc'))
                else:
                    e = self.expr_or()
                    desc = False
                    if self.at_word('desc', 'asc'):
                        desc = self.next().v == 'desc'
                    args.append((e, desc))
                if one or not self.accept('op', ','):
                    break
        elif mode == 'rename':
            while True:
                a = self.expr_add()
                if not self.at_word('to'):
                    self.err("'rename 옛이름 to 새이름' 처럼 to 가 있어야 합니다")
                self.next()
                b = self.expr_add()
                args.append((a, b))
                if one or not self.accept('op', ','):
                    break
        elif mode == 'join':
            other = self.expr_add()
            on = []
            if self.at_word('on', 'by'):
                self.next()
                while True:
                    on.append(self.expr_add())
                    if not self.accept('op', ','):
                        break
            args = [other]
            extra['on'] = on
            if self.at_op(',') or self.at('name'):
                self.accept('op', ',')
                a2, kwargs = self.cmd_args()
                if a2:
                    self.err("join 뒤의 값을 이해하지 못했습니다", hint='예: | join 혈통 on 마번')
        else:
            if mode == 'expr':
                self.cond += 1
            try:
                args, kwargs = self.cmd_args(single=one)
            finally:
                if mode == 'expr':
                    self.cond -= 1
        return N('pipe', bar.line, bar.col, left=left, verb=verb, func=func, args=args, kwargs=kwargs, raw=extra)

    def call_args(self):
        """'(' 다음부터 ')'까지."""
        args, kwargs = [], []
        star = []
        while not self.at_op(')'):
            if self.at_op('*', '**'):
                s = self.next().v
                star.append((s, self.expr_lambda()))
            elif self.at('name') and self.peek().v not in KEYWORDS and (self.at('op', '=', 1) or self.at('op', ':', 1)):
                k = self.next().v
                self.next()
                kwargs.append((k, self.expr_arg()))
            else:
                if kwargs:
                    self.err('이름 붙인 값(이름 = 값) 뒤에 이름 없는 값이 올 수 없습니다')
                e = self.expr_arg()
                if self.at_word('for'):
                    e = self.comprehension(e, '(')
                    args.append(e)
                    break
                args.append(e)
            if not self.accept('op', ','):
                break
        self.expect_op(')')
        if star:
            kwargs = kwargs + [('*' + s, e) for s, e in star]
        return args, kwargs

    def is_lambda_ahead(self):
        tok = self.peek()
        if tok.k == 'name' and tok.v not in KEYWORDS and self.at('op', '->', 1):
            return True
        if tok.k == 'op' and tok.v == '(':
            j, depth = 0, 0
            while True:
                tk = self.peek(j)
                if tk.k == 'eof':
                    return False
                if tk.k == 'op' and tk.v in '([{':
                    depth += 1
                elif tk.k == 'op' and tk.v in ')]}':
                    depth -= 1
                    if depth == 0:
                        return self.at('op', '->', j + 1)
                j += 1
        return False

    def expr_lambda(self):
        if self.is_lambda_ahead():
            tok = self.peek()
            names = []
            if self.at_op('('):
                self.next()
                while not self.at_op(')'):
                    names.append(self.expect_name('매개변수 이름').v)
                    if not self.accept('op', ','):
                        break
                self.expect_op(')')
            else:
                names.append(self.next().v)
            self.expect_op('->')
            body = self.expr_lambda()
            return N('lambda', tok.line, tok.col, params=names, body=body)
        return self.expr_ifexpr()

    def expr_ifexpr(self):
        e = self.expr_or()
        if self.at_word('if'):
            tok = self.peek()
            # 문장 머리의 if 가 아니라 '값 if 조건 else 값'
            save = self.i
            self.next()
            cond = self.expr_or()
            if not self.at_word('else'):
                self.i = save
                return e
            self.next()
            other = self.expr_lambda()
            return N('ifexpr', tok.line, tok.col, cond=cond, a=e, b=other)
        return e

    def expr_or(self):
        e = self.expr_and()
        while self.at_word('or'):
            tok = self.next()
            e = N('boolop', tok.line, tok.col, op='or', a=e, b=self.expr_and())
        return e

    def expr_and(self):
        e = self.expr_not()
        while self.at_word('and'):
            tok = self.next()
            e = N('boolop', tok.line, tok.col, op='and', a=e, b=self.expr_not())
        return e

    def expr_not(self):
        if self.at_word('not'):
            tok = self.next()
            return N('not', tok.line, tok.col, e=self.expr_not())
        return self.expr_cmp()

    def condition(self):
        self.cond += 1
        try:
            return self.expr_top()
        finally:
            self.cond -= 1

    def expr_cmp(self):
        first = self.expr_range()
        ops = []
        while True:
            tok = self.peek()
            if tok.k == 'op' and (tok.v in CMP_OPS or (tok.v == '=' and self.cond and not self.nest)):
                self.next()
                ops.append(('==' if tok.v == '=' else tok.v, self.expr_range()))
            elif tok.k == 'name' and tok.v == 'is':
                self.next()
                if self.at_word('not'):
                    self.next()
                    ops.append(('!=', self.expr_range()))
                else:
                    ops.append(('==', self.expr_range()))
            elif tok.k == 'name' and tok.v == 'in':
                self.next()
                ops.append(('in', self.expr_range()))
            elif tok.k == 'name' and tok.v == 'not' and self.at('name', 'in', 1):
                self.next()
                self.next()
                ops.append(('not in', self.expr_range()))
            elif tok.k == 'name' and tok.v == 'contains' and tok.sp:
                self.next()
                ops.append(('contains', self.expr_range()))
            else:
                break
        if not ops:
            return first
        return N('compare', first.line, first.col, first=first, ops=ops)

    def expr_range(self):
        a = self.expr_add()
        if self.at_word('to') and self.peek().sp:
            tok = self.next()
            b = self.expr_add()
            step = None
            if self.at_word('step'):
                self.next()
                step = self.expr_add()
            return N('range', tok.line, tok.col, a=a, b=b, step=step)
        return a

    def expr_add(self):
        e = self.expr_mul()
        while self.at_op('+', '-'):
            tok = self.next()
            e = N('bin', tok.line, tok.col, op=tok.v, a=e, b=self.expr_mul())
        return e

    def expr_mul(self):
        e = self.expr_unary()
        while self.at_op('*', '/', '//', '%'):
            tok = self.next()
            e = N('bin', tok.line, tok.col, op=tok.v, a=e, b=self.expr_unary())
        return e

    def expr_unary(self):
        if self.at_op('-', '+'):
            tok = self.next()
            return N('unary', tok.line, tok.col, op=tok.v, e=self.expr_unary())
        return self.expr_pow()

    def expr_pow(self):
        e = self.expr_postfix()
        if self.at_op('^', '**'):
            tok = self.next()
            return N('bin', tok.line, tok.col, op='**', a=e, b=self.expr_unary())
        return e

    def expr_postfix(self):
        e = self.atom()
        while True:
            tok = self.peek()
            if tok.k != 'op':
                break
            if tok.v == '(' and not tok.sp:
                self.next()
                args, kwargs = self.call_args()
                e = N('call', tok.line, tok.col, func=e, args=args, kwargs=kwargs, cmd=False)
            elif tok.v == '[' and not tok.sp:
                self.next()
                e = self.subscript(e, tok)
            elif tok.v == '.':
                self.next()
                nm = self.peek()
                if nm.k != 'name':
                    self.err("'.' 다음에는 이름이 와야 합니다", nm)
                self.next()
                e = N('attr', nm.line, nm.col, obj=e, name=nm.v)
            else:
                break
        return e

    def subscript(self, obj, tok):
        items = []
        while True:
            lo = hi = st = None
            is_slice = False
            if not self.at_op(':'):
                lo = self.expr_lambda()
            if self.at_op(':'):
                is_slice = True
                self.next()
                if not self.at_op(':', ']', ','):
                    hi = self.expr_lambda()
                if self.at_op(':'):
                    self.next()
                    if not self.at_op(']', ','):
                        st = self.expr_lambda()
            items.append(N('slice', tok.line, tok.col, lo=lo, hi=hi, step=st) if is_slice else lo)
            if not self.accept('op', ','):
                break
            if self.at_op(']'):
                break
        self.expect_op(']')
        idx = items[0] if len(items) == 1 else N('tuple', tok.line, tok.col, items=items)
        return N('index', tok.line, tok.col, obj=obj, idx=idx)

    def comprehension(self, elt, closer):
        # [식 for x in 목록 if 조건]
        tok = self.next()  # for
        names = [self.expect_name().v]
        while self.accept('op', ','):
            names.append(self.expect_name().v)
        if not self.at_word('in'):
            self.err("'for 이름 in 목록' 처럼 in 이 있어야 합니다")
        self.next()
        it = self.expr_or()
        conds = []
        while self.at_word('if'):
            self.next()
            conds.append(self.expr_or())
        return N('comp', tok.line, tok.col, elt=elt, names=names, iter=it, conds=conds, closer=closer)

    def atom(self):
        tok = self.peek()
        if tok.k == 'num':
            self.next()
            return N('num', tok.line, tok.col, v=tok.v)
        if tok.k == 'str':
            self.next()
            node = self.string_node(tok)
            # 붙어 있는 글자열 잇기: "가" "나"
            while self.at('str'):
                t2 = self.next()
                n2 = self.string_node(t2)
                node = N('str', tok.line, tok.col, parts=node.parts + n2.parts)
            return node
        if tok.k == 'name':
            v = tok.v
            if v in ('true', 'True'):
                self.next()
                return N('const', tok.line, tok.col, v='True')
            if v in ('false', 'False'):
                self.next()
                return N('const', tok.line, tok.col, v='False')
            if v in ('none', 'None'):
                self.next()
                return N('const', tok.line, tok.col, v='None')
            if v in KEYWORDS:
                prev = self.peek(-1)
                if prev.k == 'op' and prev.v in CONT_OPS and prev.line < tok.line:
                    # x = 1 +  (줄 끝 연산자 → 다음 줄로 이어짐) 다음 줄이 end 같은 낱말
                    self.err("'%s' 다음에 값이 와야 하는데 줄이 끝났습니다" % prev.v, prev,
                             "줄 끝에 '%s'를 쓰면 다음 줄로 이어집니다. 값을 쓰거나 '%s'를 지우세요" % (prev.v, prev.v))
                hint = None
                if v == 'end':
                    hint = '블록을 닫는 end 는 줄의 맨 앞에 혼자 씁니다'
                self.err("'%s'는 Mal 낱말이라 여기 올 수 없습니다" % v, tok, hint)
            self.next()
            return N('name', tok.line, tok.col, id=v)
        if tok.k == 'op':
            if tok.v == '(':
                self.next()
                if self.at_op(')'):
                    self.next()
                    return N('tuple', tok.line, tok.col, items=[])
                saved_nest, self.nest = self.nest, 0
                try:
                    e = self.expr_top()
                finally:
                    self.nest = saved_nest
                if self.at_word('for'):
                    e = self.comprehension(e, '(')
                    self.expect_op(')')
                    return e
                if self.at_op(','):
                    items = [e]
                    while self.accept('op', ','):
                        if self.at_op(')'):
                            break
                        items.append(self.expr_top())
                    self.expect_op(')')
                    return N('tuple', tok.line, tok.col, items=items)
                self.expect_op(')')
                return N('paren', tok.line, tok.col, e=e)
            if tok.v == '[':
                self.next()
                items = []
                while not self.at_op(']'):
                    e = self.expr_arg()
                    if not items and self.at_word('for'):
                        e = self.comprehension(e, '[')
                        self.expect_op(']')
                        return e
                    items.append(e)
                    if not self.accept('op', ','):
                        break
                self.expect_op(']')
                return N('list', tok.line, tok.col, items=items)
            if tok.v == '{':
                self.next()
                pairs = []
                while not self.at_op('}'):
                    kt = self.peek()
                    if kt.k == 'name' and kt.v not in KEYWORDS and self.at('op', ':', 1):
                        self.next()
                        key = N('str', kt.line, kt.col, parts=[kt.v])
                    else:
                        key = self.expr_lambda()
                        if key.kind == 'paren':
                            key = key.e
                    if not self.at_op(':'):
                        self.err("사전(묶음)은 {이름: 값, …} 처럼 씁니다", hint='예: {name: "번개", age: 3}')
                    self.next()
                    val = self.expr_arg()
                    pairs.append((key, val))
                    if not self.accept('op', ','):
                        break
                self.expect_op('}')
                return N('dict', tok.line, tok.col, pairs=pairs)
            if tok.v == '|':
                self.err("'|' 앞에 값이 있어야 합니다", tok)
        if tok.k == 'nl' or tok.k == 'eof':
            self.err('값이 있어야 하는데 줄이 끝났습니다', tok)
        self.err('여기에 %s이(가) 올 수 없습니다' % describe_tok(tok), tok)

    def string_node(self, tok):
        parts = []
        for p in tok.v:
            if isinstance(p, str):
                parts.append(p)
            else:
                _, src, l, c, spec = p
                try:
                    sub = lex(src, l, c)
                except MalSyntaxError as e:
                    raise MalSyntaxError('글자 안 {%s}: %s' % (src.strip(), e.msg), e.line, e.col, e.hint)
                sp = Parser(sub, self.lines)
                sp.fun, sp.loop, sp.cls = self.fun, self.loop, self.cls
                sp.skip_nl()
                e = sp.expr_top()
                sp.skip_nl()
                if not sp.at('eof'):
                    sp.err("글자 안 {%s}를 이해하지 못했습니다" % src.strip())
                parts.append(('expr', e, spec))
        return N('str', tok.line, tok.col, parts=parts)


def describe_tok(tok):
    if tok.k == 'nl':
        return '줄 끝'
    if tok.k == 'eof':
        return '프로그램 끝'
    if tok.k == 'str':
        return '글자'
    if tok.k == 'num':
        return "숫자 '%s'" % tok.v
    return "'%s'" % tok.v


# ═══════════════════════════════════════════════════════════════
# 4. 파이썬 코드 만들기 (code generator)
# ═══════════════════════════════════════════════════════════════

# 파이썬 낱말이지만 Mal 낱말이 아닌 이름 → 뒤에 _ 를 붙여 쓴다 (def → def_)
PY_ONLY_KW = (set(_pykw.kwlist) | {'match', 'case', 'type'}) - {'match', 'case', 'type'} - KEYWORDS
PY_ONLY_KW |= {'lambda', 'def', 'with', 'yield', 'assert', 'del', 'raise', 'except', 'async', 'await', 'nonlocal'}
PY_ONLY_KW -= KEYWORDS


def pyname(name):
    if name in PY_ONLY_KW:
        return name + '_'
    if name.startswith('_m_'):
        return '_u' + name
    return name


PKG_OF = {
    # 함수 이름 → 브라우저에서 미리 불러올 라이브러리. 표는 read·table 로만 생기므로 흐름 단계(where·sort…)는
    # 따로 적지 않는다(목록에도 쓰임). 빠진 것은 실행 중에 알아채고 불러온 뒤 다시 실행한다(MalNeedPackage).
    'read': 'pandas', 'save': 'pandas', 'table': 'pandas', 'read_all': 'pandas',
    'bar': 'matplotlib', 'line': 'matplotlib', 'scatter': 'matplotlib', 'hist': 'matplotlib',
    'pie': 'matplotlib', 'box': 'matplotlib', 'chart': 'matplotlib', 'save_chart': 'matplotlib',
    'learn': 'scikit-learn', 'predict': 'scikit-learn', 'cluster': 'scikit-learn',
}
MODULE_PKG = {'sklearn': 'scikit-learn', 'pandas': 'pandas', 'numpy': 'numpy', 'matplotlib': 'matplotlib',
              'scipy': 'scipy', 'statsmodels': 'statsmodels', 'openpyxl': 'openpyxl', 'PIL': 'pillow',
              'bs4': 'beautifulsoup4', 'yaml': 'pyyaml', 'sympy': 'sympy', 'networkx': 'networkx'}


QUIET_FUNS = {'show', 'save', 'write', 'append', 'copy', 'move', 'delete', 'rename_file', 'make_folder',
              'save_chart', 'wait', 'set_ai_key', 'set_ai_model', 'seed', 'help', 'print', 'bar', 'line',
              'scatter', 'hist', 'pie', 'box', 'chart', 'fail', 'ask', 'ask_text', 'shuffle'}


class Gen:
    def __init__(self, repl=False):
        self.out = []     # (들여쓰기, 코드, Mal 줄)
        self.tmp = 0
        self.repl = repl
        self.needs = set()
        self.uses = set()    # 쓴 이름(함수 부르기 등)

    def emit(self, ind, code, line):
        self.out.append((ind, code, line))

    def newtmp(self, base='_m_i'):
        self.tmp += 1
        return '%s%d' % (base, self.tmp)

    # ── 문장
    def block(self, stmts, ind, line):
        if not stmts:
            self.emit(ind, 'pass', line)
            return
        for s in stmts:
            self.stmt(s, ind)

    def stmt(self, s, ind):
        k = s.kind
        if k == 'expr':
            # 값만 있는 줄(예: 표 | where …)은 그 값을 보여 준다. 함수 부르기·show 로 끝나는 흐름은 그대로
            # 맨 바깥 줄의 함수 부르기도 돌려준 값을 보여 준다(show·save 같은 일하는 함수, 메서드 부르기는 빼고)
            e = s.e
            code = self.expr(e)
            if e.kind == 'call':
                f = e.func
                quiet = ind > 0 or (f.kind == 'name' and f.id in QUIET_FUNS)
            else:
                quiet = e.kind == 'pipe' and e.verb is None and e.func.kind == 'name' and e.func.id in QUIET_FUNS
            if self.repl or not quiet:
                code = '_m_echo(%s)' % code
            self.emit(ind, code, s.line)
        elif k == 'assign':
            value = self.expr(s.value)
            if s.op == '=':
                targets = ' = '.join(self.target(t) for t in s.targets)
                self.emit(ind, '%s = %s' % (targets, value), s.line)
            else:
                op = {'^=': '**='}.get(s.op, s.op)
                self.emit(ind, '%s %s %s' % (self.target(s.targets[0]), op, value), s.line)
        elif k == 'if':
            for n, (cond, body) in enumerate(s.branches):
                self.emit(ind, '%s %s:' % ('if' if n == 0 else 'elif', self.cond(cond)), cond.line if n else s.line)
                self.block(body, ind + 1, cond.line)
            if s.orelse:
                self.emit(ind, 'else:', s.orelse[0].line)
                self.block(s.orelse, ind + 1, s.line)
        elif k == 'times':
            v = self.newtmp()
            n = s.n
            ncode = n.v if n.kind == 'num' and re.fullmatch(r'\d[\d_]*', n.v) else '_m_times(%s)' % self.expr(n)
            self.emit(ind, 'for %s in range(%s):' % (v, ncode), s.line)
            self.block(s.body, ind + 1, s.line)
        elif k == 'range_loop':
            self.emit(ind, 'for %s in %s:' % (pyname(s.var), self.range_code(s.a, s.b, s.step)), s.line)
            self.block(s.body, ind + 1, s.line)
        elif k == 'for':
            names = ', '.join(pyname(x) for x in s.names)
            self.emit(ind, 'for %s in _m_iter(%s%s):' % (names, self.expr(s.iter), ', %d' % len(s.names) if len(s.names) > 1 else ''), s.line)
            self.block(s.body, ind + 1, s.line)
        elif k == 'while':
            if s.cond is None:
                self.emit(ind, 'while True:', s.line)
            elif s.until:
                self.emit(ind, 'while not (%s):' % self.cond(s.cond), s.line)
            else:
                self.emit(ind, 'while %s:' % self.cond(s.cond), s.line)
            self.block(s.body, ind + 1, s.line)
        elif k == 'fun':
            name = pyname(s.name)
            params = []
            for star, nm, default in s.params:
                p = star + pyname(nm)
                if default is not None:
                    p += '=' + self.expr(default)
                params.append(p)
            if s.method:
                name = {'init': '__init__', 'text': '__str__'}.get(s.name, name)
                if not params or params[0] != 'self':
                    params.insert(0, 'self')
            self.emit(ind, 'def %s(%s):' % (name, ', '.join(params)), s.line)
            self.block(s.body, ind + 1, s.line)
            if s.method and s.name == 'text':
                self.emit(ind, '__repr__ = __str__', s.line)
        elif k == 'return':
            self.emit(ind, 'return' + ((' ' + self.expr(s.value)) if s.value is not None else ''), s.line)
        elif k == 'break':
            self.emit(ind, 'break', s.line)
        elif k == 'continue':
            self.emit(ind, 'continue', s.line)
        elif k == 'pass':
            self.emit(ind, 'pass', s.line)
        elif k == 'global':
            self.emit(ind, 'global ' + ', '.join(pyname(x) for x in s.names), s.line)
        elif k == 'class':
            base = '(%s)' % self.expr(s.base) if s.base is not None else ''
            self.emit(ind, 'class %s%s:' % (pyname(s.name), base), s.line)
            self.block(s.body, ind + 1, s.line)
        elif k == 'try':
            self.emit(ind, 'try:', s.line)
            self.block(s.body, ind + 1, s.line)
            if s.cbody is not None:
                if s.cname:
                    self.emit(ind, 'except Exception as _m_e:', s.line)
                    self.emit(ind + 1, '%s = _m_error(_m_e)' % pyname(s.cname), s.line)
                    for st in s.cbody:
                        self.stmt(st, ind + 1)
                else:
                    self.emit(ind, 'except Exception:', s.line)
                    self.block(s.cbody, ind + 1, s.line)
            if s.fbody is not None:
                self.emit(ind, 'finally:', s.line)
                self.block(s.fbody, ind + 1, s.line)
        elif k == 'import':
            for nm, alias in s.items:
                self.need_module(nm)
                self.emit(ind, 'import %s%s' % (nm, (' as ' + pyname(alias)) if alias else ''), s.line)
        elif k == 'from':
            self.need_module(s.mod)
            items = ', '.join(nm if nm == '*' else (nm + ((' as ' + pyname(al)) if al else '')) for nm, al in s.items)
            self.emit(ind, 'from %s import %s' % (s.mod, items), s.line)
        else:
            raise MalSyntaxError('알 수 없는 문장(%s)' % k, s.line)


    def need_module(self, nm):
        top = nm.split('.')[0]
        if top in MODULE_PKG:
            self.needs.add(MODULE_PKG[top])

    def target(self, t):
        if t.kind == 'name':
            return pyname(t.id)
        if t.kind == 'attr':
            return '%s.%s' % (self.expr(t.obj), t.name)
        if t.kind == 'index':
            return '%s[%s]' % (self.expr(t.obj), self.subscript(t.idx))
        if t.kind == 'tuple':
            return ', '.join(self.target(x) for x in t.items)
        raise MalSyntaxError('여기에는 값을 넣을 수 없습니다', t.line, t.col)

    def cond(self, e):
        return self.expr(e)

    def range_code(self, a, b, step):
        def lit_int(x):
            if x.kind == 'num' and re.fullmatch(r'\d[\d_]*', x.v):
                return int(x.v.replace('_', ''))
            if x.kind == 'unary' and x.op == '-' and x.e.kind == 'num' and re.fullmatch(r'\d[\d_]*', x.e.v):
                return -int(x.e.v.replace('_', ''))
            return None
        la, lb = lit_int(a), lit_int(b)
        ls = lit_int(step) if step is not None else 1
        if step is None and la is not None and lb is not None and la > lb:
            ls = -1                     # 10 to 1 처럼 숫자로 쓴 거꾸로 세기 (변수는 그대로: 1 to n, n=0 → 0번)
        if la is not None and lb is not None and ls:
            stop = lb + (1 if ls > 0 else -1)
            if ls == 1:
                return 'range(%d, %d)' % (la, stop)
            return 'range(%d, %d, %d)' % (la, stop, ls)
        if step is None:
            return '_m_range(%s, %s)' % (self.expr(a), self.expr(b))
        return '_m_range(%s, %s, %s)' % (self.expr(a), self.expr(b), self.expr(step))

    # ── 식
    def expr(self, e, ctx=None):
        """ctx: None(보통) 또는 ('col', 표 변수 이름) — 표 단계 안(열 이름 → 열)."""
        k = e.kind
        if k == 'num':
            return e.v
        if k == 'const':
            return e.v
        if k == 'str':
            return self.string(e, ctx)
        if k == 'name':
            nm = e.id
            self.uses.add(nm)
            if ctx is not None and ctx[0] in ('col', 'cols'):
                if nm in ctx[2]:
                    return pyname(nm)
                fn = '_m_col' if ctx[0] == 'col' else '_m_colname'
                return '%s(%s, %s, lambda: %s)' % (fn, ctx[1], json.dumps(nm, ensure_ascii=False), pyname(nm))
            return pyname(nm)
        if k == 'paren':
            return '(%s)' % self.expr(e.e, ctx)
        if k == 'list':
            return '[%s]' % ', '.join(self.expr(x, ctx) for x in e.items)
        if k == 'tuple':
            items = [self.expr(x, ctx) for x in e.items]
            return '(%s)' % (items[0] + ',' if len(items) == 1 else ', '.join(items))
        if k == 'dict':
            return '_m_Rec({%s})' % ', '.join('%s: %s' % (self.expr(a, ctx), self.expr(b, ctx)) for a, b in e.pairs)
        if k == 'unary':
            inner = self.expr(e.e, ctx)
            return '%s%s' % (e.op, self.wrap(e.e, inner))
        if k == 'bin':
            a, b = self.expr(e.a, ctx), self.expr(e.b, ctx)
            if e.op == '+' and (e.a.kind == 'str' or e.b.kind == 'str') and not (e.a.kind == 'str' and e.b.kind == 'str'):
                return '_m_cat(%s, %s)' % (a, b)
            return '%s %s %s' % (self.wrap(e.a, a, e.op), e.op, self.wrap(e.b, b, e.op, right=True))
        if k == 'compare':
            parts = [self.wrap(e.first, self.expr(e.first, ctx), 'cmp')]
            simple = True
            for op, x in e.ops:
                if op in ('contains',) or (ctx and op in ('in', 'not in')):
                    simple = False
            if simple:
                for op, x in e.ops:
                    parts.append(op)
                    parts.append(self.wrap(x, self.expr(x, ctx), 'cmp'))
                return ' '.join(parts)
            # contains·표 안의 in: 짝마다 도우미, and 로 잇기
            out = []
            left = e.first
            for op, x in e.ops:
                a, b = self.expr(left, ctx), self.expr(x, ctx)
                if op == 'contains':
                    out.append('_m_contains(%s, %s)' % (a, b))
                elif op in ('in', 'not in') and ctx:
                    out.append(('_m_isin(%s, %s)' if op == 'in' else '_m_not(_m_isin(%s, %s))') % (a, b))
                else:
                    out.append('(%s %s %s)' % (a, op, b))
                left = x
            if len(out) == 1:
                return out[0]
            return ('_m_and(%s)' if ctx else '(%s)') % (', '.join(out) if ctx else ' and '.join(out))
        if k == 'boolop':
            a, b = self.expr(e.a, ctx), self.expr(e.b, ctx)
            if ctx:
                return '_m_%s(%s, %s)' % (e.op, a, b)
            return '%s %s %s' % (self.wrap(e.a, a, e.op), e.op, self.wrap(e.b, b, e.op, right=True))
        if k == 'not':
            inner = self.expr(e.e, ctx)
            if ctx:
                return '_m_not(%s)' % inner
            return 'not %s' % self.wrap(e.e, inner, 'not')
        if k == 'ifexpr':
            if ctx:
                return '_m_when(%s, %s, %s)' % (self.expr(e.cond, ctx), self.expr(e.a, ctx), self.expr(e.b, ctx))
            return '(%s if %s else %s)' % (self.expr(e.a, ctx), self.expr(e.cond, ctx), self.expr(e.b, ctx))
        if k == 'range':
            if e.step is None:
                return '_m_range(%s, %s)' % (self.expr(e.a, ctx), self.expr(e.b, ctx))
            return '_m_range(%s, %s, %s)' % (self.expr(e.a, ctx), self.expr(e.b, ctx), self.expr(e.step, ctx))
        if k == 'lambda':
            ps = ', '.join(pyname(x) for x in e.params)
            if ctx:
                ctx = (ctx[0], ctx[1], ctx[2] | set(e.params))
            return '(lambda %s: %s)' % (ps, self.expr(e.body, ctx))
        if k == 'call':
            return self.call(e, ctx)
        if k == 'attr':
            obj = e.obj
            name = e.name
            if name == 'init' and obj.kind == 'call' and obj.func.kind == 'name' and obj.func.id == 'super':
                name = '__init__'
            return '%s.%s' % (self.wrap(obj, self.expr(obj, ctx), '.'), name)
        if k == 'index':
            return '%s[%s]' % (self.wrap(e.obj, self.expr(e.obj, ctx), '.'), self.subscript(e.idx, ctx))
        if k == 'slice':
            return self.subscript(e, ctx)
        if k == 'pipe':
            return self.pipe(e, ctx)
        if k == 'comp':
            names = ', '.join(pyname(x) for x in e.names)
            conds = ''.join(' if %s' % self.expr(c) for c in e.conds)
            inner = '%s for %s in _m_iter(%s%s)%s' % (self.expr(e.elt), names, self.expr(e.iter), ', %d' % len(e.names) if len(e.names) > 1 else '', conds)
            return ('[%s]' if e.closer == '[' else '(%s)') % inner
        raise MalSyntaxError('알 수 없는 식(%s)' % k, e.line, e.col)

    BIN_PREC = {'+': 6, '-': 6, '*': 7, '/': 7, '//': 7, '%': 7, '**': 9}

    def prec(self, node):
        k = node.kind
        if k == 'bin':
            return self.BIN_PREC.get(node.op, 6)
        if k == 'unary':
            return 8
        if k == 'compare':
            return 4 if all(op not in ('contains',) for op, _ in node.ops) else 100
        if k == 'not':
            return 3
        if k == 'boolop':
            return 2 if node.op == 'and' else 1
        if k in ('ifexpr', 'lambda'):
            return 100   # 늘 괄호로 만든다
        return 100

    def wrap(self, node, code, parent=None, right=False):
        """parent 연산자 안에 들어갈 때 필요하면 괄호(파이썬 우선순위가 Mal 과 같게)."""
        if parent is None:
            return code
        if parent == '.':
            if node.kind == 'num' or self.prec(node) < 100:
                return '(%s)' % code
            return code
        pp = {'or': 1, 'and': 2, 'not': 3, 'cmp': 4}.get(parent, self.BIN_PREC.get(parent, 6))
        cp = self.prec(node)
        if cp > pp:
            return code
        if cp < pp:
            return '(%s)' % code
        if parent == '**':          # 오른쪽으로 묶임
            return '(%s)' % code if not right else code
        if parent == 'cmp':
            return '(%s)' % code
        return '(%s)' % code if right else code

    def subscript(self, idx, ctx=None):
        if idx.kind == 'slice':
            lo = self.expr(idx.lo, ctx) if idx.lo is not None else ''
            hi = self.expr(idx.hi, ctx) if idx.hi is not None else ''
            s = '%s:%s' % (lo, hi)
            if idx.step is not None:
                s += ':' + self.expr(idx.step, ctx)
            return s
        if idx.kind == 'tuple':
            return ', '.join(self.subscript(x, ctx) for x in idx.items)
        return self.expr(idx, ctx)

    def call(self, e, ctx=None):
        f = e.func
        if f.kind == 'name':
            self.uses.add(f.id)
            if f.id in PKG_OF and PKG_OF[f.id] and not self.plain_file_call(f.id, e):
                self.needs.add(PKG_OF[f.id])
            if ctx and f.id == 'count' and not e.args:
                return '_m_count_rows(%s)' % ctx[1]
            fcode = pyname(f.id)
        else:
            fcode = self.wrap(f, self.expr(f, ctx), '.')
        args = [self.expr(a, ctx) for a in e.args]
        for k, v in e.kwargs:
            if k.startswith('*'):
                args.append('%s%s' % (k[1:], self.expr(v, ctx)))
            else:
                args.append('%s=%s' % (pyname(k), self.expr(v, ctx)))
        return '%s(%s)' % (fcode, ', '.join(args))

    @staticmethod
    def plain_file_call(name, e):
        """read "메모.txt" · save(글, "a.txt") 처럼 표가 아닌 파일이 글자로 박혀 있으면 pandas 가 필요 없음"""
        if name not in ('read', 'save'):
            return False
        arg = e.args[0] if name == 'read' and e.args else (e.args[1] if name == 'save' and len(e.args) > 1 else None)
        if arg is None or arg.kind != 'str' or not all(isinstance(p, str) for p in arg.parts):
            return False
        ext = os.path.splitext(''.join(arg.parts).lower())[1]
        return ext not in ('.csv', '.tsv', '.xlsx', '.xls', '.xlsm', '.parquet', '')

    def string(self, e, ctx=None):
        lits, exprs = [], []
        pieces = []
        for p in e.parts:
            if isinstance(p, str):
                pieces.append(('lit', p))
            else:
                _, node, spec = p
                code = self.expr(node, ctx)
                if spec:
                    pieces.append(('fmt', code, spec))
                else:
                    pieces.append(('val', code))
        if all(p[0] == 'lit' for p in pieces):
            return pystr(''.join(p[1] for p in pieces))
        codes = [p[1] for p in pieces if p[0] != 'lit']
        for q in ('"', "'"):
            if all(q not in c and '\\' not in c and '\n' not in c for c in codes):
                out = ['f', q]
                for p in pieces:
                    if p[0] == 'lit':
                        out.append(fstr_lit(p[1], q))
                    elif p[0] == 'val':
                        out.append('{_m_s(%s)}' % p[1])
                    else:
                        out.append('{%s:%s}' % (p[1], p[2]))
                out.append(q)
                return ''.join(out)
        args = []
        for p in pieces:
            if p[0] == 'lit':
                args.append(pystr(p[1]))
            elif p[0] == 'val':
                args.append('_m_s(%s)' % p[1])
            else:
                args.append('format(%s, %s)' % (p[1], pystr(p[2])))
        return "''.join([%s])" % ', '.join(args)

    # ── 흐름(|)
    def pipe(self, e, ctx=None):
        left = self.expr(e.left, ctx)
        if e.verb is None:
            f = e.func
            if f.kind == 'name':
                self.uses.add(f.id)
                if f.id in PKG_OF and PKG_OF[f.id]:
                    self.needs.add(PKG_OF[f.id])
                fcode = pyname(f.id)
            else:
                fcode = self.wrap(f, self.expr(f, ctx), '.')
            args = [left] + [self.expr(a, ctx) for a in e.args] + \
                   ['%s=%s' % (pyname(k), self.expr(v, ctx)) for k, v in e.kwargs if not k.startswith('*')]
            if f.kind in ('paren', 'lambda'):
                return '_m_apply(%s, %s)' % (fcode, left)
            return '%s(%s)' % (fcode, ', '.join(args))
        verb = e.verb
        mode = VERBS[verb]
        self.uses.add(verb)
        if PKG_OF.get(verb):
            self.needs.add(PKG_OF[verb])
        T = '_t'
        cctx = ('col', T, set())
        nctx = ('cols', T, set())
        def kwcode(v):
            if mode == 'cols' and v.kind == 'name':     # method: linear 처럼 열도 변수도 아니면 글자로
                return '_m_kwname(%s, %s, lambda: %s)' % (T, json.dumps(v.id, ensure_ascii=False), pyname(v.id))
            return self.expr(v, nctx if mode == 'cols' else None)
        kw = ''.join(', %s=%s' % (pyname(k), kwcode(v)) for k, v in e.kwargs)
        if mode == 'expr':
            if not e.args:
                return '_m_%s(%s%s)' % (verb, left, kw)
            if len(e.args) > 1:
                raise MalSyntaxError("'%s' 뒤에는 조건(식) 하나만 씁니다" % verb, e.line, e.col)
            body = self.expr(e.args[0], cctx)
            return '_m_%s(%s, lambda %s: %s%s)' % (verb, left, T, body, kw)
        if mode == 'assign':
            specs = ', '.join('(%s, lambda %s: %s)' % (json.dumps(nm, ensure_ascii=False), T, self.expr(x, cctx)) for nm, x in e.args)
            return '_m_%s(%s, [%s]%s)' % (verb, left, specs, kw)
        if mode == 'sort':
            keys = ', '.join('(%s, %s)' % (self.expr(x, nctx), 'True' if d else 'False') for x, d in e.args)
            return '(lambda %s: _m_sort(%s, [%s]%s))(%s)' % (T, T, keys, kw, left)
        if mode == 'cols':
            cols = ', '.join(self.expr(x, nctx) for x in e.args)
            return '(lambda %s: _m_%s(%s, [%s]%s))(%s)' % (T, verb, T, cols, kw, left)
        if mode == 'rename':
            pairs = ', '.join('(%s, %s)' % (self.expr(a, nctx), json.dumps(b.id, ensure_ascii=False) if b.kind == 'name' else self.expr(b)) for a, b in e.args)
            return '(lambda %s: _m_rename(%s, [%s]))(%s)' % (T, T, pairs, left)
        if mode == 'join':
            other = self.expr(e.args[0])
            on = ', '.join(self.expr(x, nctx) for x in e.raw.get('on', []))
            return '(lambda %s: _m_join(%s, %s, [%s]%s))(%s)' % (T, T, other, on, kw, left)
        raise MalSyntaxError('알 수 없는 단계(%s)' % verb, e.line, e.col)


def pystr(s):
    out = ['"']
    for ch in s:
        if ch == '\\':
            out.append('\\\\')
        elif ch == '"':
            out.append('\\"')
        elif ch == '\n':
            out.append('\\n')
        elif ch == '\r':
            out.append('\\r')
        elif ch == '\t':
            out.append('\\t')
        elif ch == '\0':
            out.append('\\x00')
        elif ord(ch) < 32:
            out.append('\\x%02x' % ord(ch))
        else:
            out.append(ch)
    out.append('"')
    return ''.join(out)


def fstr_lit(s, q):
    out = []
    for ch in s:
        if ch == '{':
            out.append('{{')
        elif ch == '}':
            out.append('}}')
        elif ch == '\\':
            out.append('\\\\')
        elif ch == q:
            out.append('\\' + q)
        elif ch == '\n':
            out.append('\\n')
        elif ch == '\r':
            out.append('\\r')
        elif ch == '\t':
            out.append('\\t')
        elif ord(ch) < 32:
            out.append('\\x%02x' % ord(ch))
        else:
            out.append(ch)
    return ''.join(out)


class Compiled:
    """번역 결과: 파이썬 코드, 줄 짝(파이썬 줄 → Mal 줄), 필요한 라이브러리."""

    def __init__(self, py, linemap, needs, uses, src):
        self.py = py
        self.linemap = linemap
        self.needs = sorted(needs)
        self.uses = uses
        self.src = src


def compile_mal(src, repl=False):
    """Mal 소스 → Compiled. 문법 오류면 MalSyntaxError."""
    if src.startswith('﻿'):
        src = src[1:]
    toks = lex(src)
    p = Parser(toks, src.split('\n'))
    tree = p.program()
    g = Gen(repl=repl)
    for s in tree:
        g.stmt(s, 0)
    lines, linemap = [], []
    for ind, code, line in g.out:
        for k, piece in enumerate(code.split('\n')):
            lines.append('    ' * ind + piece)
            linemap.append(line)
    py = '\n'.join(lines) + '\n'
    # 마지막 확인: 파이썬 문법으로 맞는지(만든 코드의 잘못을 일찍 알기)
    try:
        compile(py, '<mal>', 'exec')
    except SyntaxError as e:
        ln = linemap[e.lineno - 1] if e.lineno and e.lineno - 1 < len(linemap) else None
        raise MalSyntaxError('이 줄을 파이썬으로 바꾸지 못했습니다(%s)' % (e.msg,), ln, None,
                             '쓰는 법을 확인해 보세요. 계속되면 이 줄을 알려 주세요')
    return Compiled(py, linemap, g.needs, g.uses, src)


def to_python(src, header=True):
    """보여 주기용 파이썬 코드(머리말 포함)."""
    c = compile_mal(src)
    if not header:
        return c.py
    head = '# Mal %s → 파이썬. _m_ 로 시작하는 이름은 Mal 실행 도구(mal.py 안)의 도우미입니다.\n' % MAL_VERSION
    return head + c.py


# ═══════════════════════════════════════════════════════════════
# 5. 실행 도구 (runtime) — Mal 프로그램 안에서 쓰는 함수들
# ═══════════════════════════════════════════════════════════════

_OUT = None      # 브라우저: _OUT(종류, 내용) — 'text'·'table'·'image'
_INPUT = None    # 브라우저: _INPUT(물음) → 글자(없으면 None)
_HTTP = None     # 브라우저: _HTTP(method, url, headers_json, body) → (상태, 글자)
_CFG = {'ai_key': None, 'ai_model': 'claude-sonnet-5-5', 'font_path': None, 'dpi': 110,
        'browser': False, 'fig_no': 0, 'show_rows': 20, 'tried_pkgs': set()}


class MalRunError(Exception):
    """Mal 이 직접 내는(이미 한국어로 된) 오류."""

    def __init__(self, msg, hint=None):
        super().__init__(msg)
        self.msg = msg
        self.hint = hint


def fail(message="문제가 생겼습니다"):
    """오류를 일으켜 멈춤(try … catch 로 받을 수 있음)."""
    raise MalRunError(_m_s(message))


def _mods():
    return sys.modules


def _is_df(x):
    pd = sys.modules.get('pandas')
    return pd is not None and isinstance(x, pd.DataFrame)


def _is_series(x):
    pd = sys.modules.get('pandas')
    return pd is not None and isinstance(x, pd.Series)


def _is_nd(x):
    np = sys.modules.get('numpy')
    return np is not None and isinstance(x, np.ndarray)


class MalNeedPackage(BaseException):
    """브라우저: 라이브러리를 불러온 뒤 처음부터 다시 실행하라는 신호(사용자 catch 에 잡히지 않게 BaseException)."""

    def __init__(self, pkg):
        super().__init__(pkg)
        self.pkg = pkg


def _need(mod, pip=None):
    try:
        return __import__(mod)
    except ImportError:
        pipname = pip or {'sklearn': 'scikit-learn'}.get(mod, mod)
        if _CFG['browser']:
            if pipname not in _CFG.get('tried_pkgs', ()):
                raise MalNeedPackage(pipname)
            raise MalRunError("'%s' 라이브러리를 불러오지 못했습니다" % pipname, '인터넷 연결을 확인하고 다시 실행해 보세요')
        raise MalRunError("'%s' 라이브러리가 없습니다" % pipname,
                          'PC: 명령 창에서 pip install %s · 브라우저 편집기는 저절로 불러옵니다' % pipname)


def _pd():
    return _need('pandas')


def _np():
    return _need('numpy')


class _m_Rec(dict):
    """{name: "번개", age: 3} — 이름으로 꺼내는 묶음(h.name 또는 h["name"])."""
    __slots__ = ()

    def __getattr__(self, k):
        if k.startswith('__'):
            raise AttributeError(k)
        try:
            return self[k]
        except KeyError:
            keys = ', '.join(str(x) for x in list(self.keys())[:12])
            raise MalRunError("묶음에 '%s' 항목이 없습니다" % k, '있는 항목: %s' % (keys or '없음'))

    def __setattr__(self, k, v):
        self[k] = v

    def __delattr__(self, k):
        del self[k]


Rec = _m_Rec


def record(**kw):
    return _m_Rec(kw)


def _rec(x):
    if isinstance(x, dict):
        return _m_Rec({k: _rec(v) for k, v in x.items()})
    if isinstance(x, list):
        return [_rec(v) for v in x]
    return x


# ── 글자로 바꾸기(보여 주기)
def _fnum(x):
    if x != x:
        return 'NaN'
    if x in (float('inf'), float('-inf')):
        return '무한대' if x > 0 else '-무한대'
    if x == int(x) and abs(x) < 1e15:
        return str(int(x))
    s = format(x, '.12g')
    return s


def _m_s(x):
    """글자로(show·글자 안 {x})."""
    if isinstance(x, str):
        return x
    if x is None:
        return 'none'
    if isinstance(x, bool):
        return 'true' if x else 'false'
    if isinstance(x, int):
        return str(x)
    if isinstance(x, float):
        return _fnum(x)
    np = sys.modules.get('numpy')
    if np is not None:
        if isinstance(x, np.bool_):
            return 'true' if x else 'false'
        if isinstance(x, np.integer):
            return str(int(x))
        if isinstance(x, np.floating):
            return _fnum(float(x))
    if _is_df(x):
        return _table_text(x)
    if _is_series(x):
        return _series_text(x)
    if isinstance(x, (list, tuple, range, set, frozenset)) or _is_nd(x):
        return _repr(x)
    if isinstance(x, dict):
        return _repr(x)
    import datetime as _dt
    if isinstance(x, _dt.datetime):
        return x.strftime('%Y-%m-%d %H:%M:%S') if x.second or x.microsecond else x.strftime('%Y-%m-%d %H:%M')
    if isinstance(x, _dt.date):
        return x.strftime('%Y-%m-%d')
    if isinstance(x, _dt.timedelta):
        return _td_text(x)
    if isinstance(x, (types.FunctionType, types.BuiltinFunctionType)):
        return '<함수 %s>' % getattr(x, '__name__', '?')
    if isinstance(x, type):
        return '<종류 %s>' % x.__name__
    return str(x)


def _td_text(td):
    s = int(td.total_seconds())
    sign = '-' if s < 0 else ''
    s = abs(s)
    d, r = divmod(s, 86400)
    h, r = divmod(r, 3600)
    m, s2 = divmod(r, 60)
    out = []
    if d:
        out.append('%d일' % d)
    if h:
        out.append('%d시간' % h)
    if m:
        out.append('%d분' % m)
    if s2 or not out:
        out.append('%d초' % s2)
    return sign + ' '.join(out)


_KEY_RE = re.compile(r'^[^\W\d]\w*$')


def _repr(x, depth=0):
    if depth > 4:
        return '…'
    if isinstance(x, str):
        return '"' + x.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n') + '"'
    if isinstance(x, range):
        if len(x) > 50:
            return '[%s, …, %s] (%d개)' % (', '.join(str(v) for v in x[:5]), x[-1], len(x))
        x = list(x)
    if _is_nd(x):
        x = x.tolist()
    if isinstance(x, (list, tuple, set, frozenset)):
        items = list(x)
        cut = len(items) > 100
        body = ', '.join(_repr(v, depth + 1) for v in items[:100])
        if cut:
            body += ', … (%d개)' % len(items)
        if isinstance(x, tuple):
            return '(' + body + (',' if len(items) == 1 else '') + ')'
        if isinstance(x, (set, frozenset)):
            return '{' + body + '}'
        return '[' + body + ']'
    if isinstance(x, dict):
        parts = []
        for k, v in list(x.items())[:100]:
            ks = k if isinstance(k, str) and _KEY_RE.match(k) else _repr(k, depth + 1)
            parts.append('%s: %s' % (ks, _repr(v, depth + 1)))
        return '{' + ', '.join(parts) + '}'
    if _is_df(x) or _is_series(x):
        return '<표 %d줄>' % len(x)
    return _m_s(x)


def _cw(s):
    """화면 너비(한글·한자 2칸)."""
    w = 0
    for ch in s:
        w += 2 if unicodedata.east_asian_width(ch) in ('W', 'F') else 1
    return w


def _pad(s, w, right=False):
    gap = w - _cw(s)
    return (' ' * gap + s) if right else (s + ' ' * gap)


def _cell(v):
    if v is None:
        return ''
    try:
        if v != v:  # NaN
            return ''
    except Exception:
        pass
    if isinstance(v, float) or type(v).__name__.startswith('float'):
        f = float(v)
        if f in (float('inf'), float('-inf')):
            return '∞' if f > 0 else '-∞'
        s = _fnum(f) if (f == int(f) or abs(f) >= 1e15) else (('%.4f' % f).rstrip('0').rstrip('.') if abs(f) >= 1e-4 else format(f, '.4g'))
    else:
        s = _m_s(v)
    s = s.replace('\n', ' ')
    if _cw(s) > 30:
        out, w = [], 0
        for ch in s:
            w += _cw(ch)
            if w > 29:
                break
            out.append(ch)
        s = ''.join(out) + '…'
    return s


def _table_rows(df, max_rows=None):
    n = len(df)
    max_rows = max_rows or _CFG['show_rows']
    if n > max_rows:
        head = df.head(max_rows - 5)
        tail = df.tail(5)
        return head, tail, n
    return df, None, n


def _is_num_dtype(s):
    pd = sys.modules.get('pandas')
    try:
        return pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
    except Exception:
        return False


def _table_text(df):
    cols = [str(c) for c in df.columns]
    if not cols:
        return '(빈 표: 열 없음, %d줄)' % len(df)
    head, tail, n = _table_rows(df)
    numcol = [_is_num_dtype(df[c]) for c in df.columns]
    rows = [[_cell(v) for v in r] for r in head.itertuples(index=False, name=None)]
    if tail is not None:
        rows.append(['…'] * len(cols))
        rows += [[_cell(v) for v in r] for r in tail.itertuples(index=False, name=None)]
    widths = [max([_cw(c)] + [_cw(r[i]) for r in rows]) for i, c in enumerate(cols)]
    lines = ['  '.join(_pad(c, widths[i], numcol[i]) for i, c in enumerate(cols)).rstrip()]
    lines.append('  '.join('─' * widths[i] for i in range(len(cols))))
    for r in rows:
        lines.append('  '.join(_pad(r[i], widths[i], numcol[i] and r[i] != '…') for i in range(len(cols))).rstrip())
    lines.append('(%d줄 × %d열)' % (n, len(cols)))
    return '\n'.join(lines)


def _series_text(s):
    pd = _pd()
    name = s.name if s.name is not None else '값'
    df = pd.DataFrame({'': [_m_s(i) for i in s.index], str(name): s.values})
    if isinstance(s.index, pd.RangeIndex):
        return _m_s(list(s.values)) if len(s) <= 100 else _table_text(df.drop(columns=['']))
    return _table_text(df)


def _table_payload(df, max_rows=200):
    """브라우저 표: 열 이름·줄(글자)·숫자 열 표시."""
    cols = [str(c) for c in df.columns]
    n = len(df)
    part = df.head(max_rows)
    rows = [[_cell(v) for v in r] for r in part.itertuples(index=False, name=None)]
    num = [bool(_is_num_dtype(df[c])) for c in df.columns]
    return json.dumps({'cols': cols, 'rows': rows, 'n': n, 'num': num}, ensure_ascii=False)


def _emit_text(s):
    if _OUT is not None:
        _OUT('text', s)
    else:
        try:
            print(s, flush=True)
        except UnicodeEncodeError:
            enc = getattr(sys.stdout, 'encoding', None) or 'utf-8'
            print(s.encode(enc, 'replace').decode(enc), flush=True)


def show(*items, sep=' ', end=None):
    """값을 보여 준다. 표는 표로, 그림은 그림으로."""
    if len(items) == 1:
        x = items[0]
        if _is_df(x):
            if _OUT is not None:
                _OUT('table', _table_payload(x))
            else:
                _emit_text(_table_text(x))
            return None
        if _is_series(x) and _OUT is not None:
            pd = _pd()
            if not isinstance(x.index, pd.RangeIndex):
                _OUT('table', _table_payload(x.reset_index()))
                return None
        if _is_fig(x):
            _show_fig(x)
            return None
        if isinstance(x, _Grouped):
            _emit_text(str(x))
            return None
    text = sep.join(_m_s(x) for x in items)
    if end is not None:
        text += _m_s(end)
    _emit_text(text)
    return None


def _m_echo(x):
    if x is None:
        return
    show(x)


def _m_cat(a, b):
    return _m_s(a) + _m_s(b)


def _m_apply(f, x):
    return f(x)


# ── 입력
_NUM_TEXT = re.compile(r'^[+-]?(0|[1-9]\d*)(\.\d+)?$|^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$|^[+-]?0?\.\d+$')


def _smart(s):
    t = s.strip()
    if _NUM_TEXT.match(t):
        t2 = t.replace(',', '')
        try:
            return int(t2)
        except ValueError:
            return float(t2)
    return s


def ask_text(prompt=''):
    """물어보고 받은 글자를 그대로."""
    prompt = _m_s(prompt)
    if _INPUT is not None:
        v = _INPUT(prompt)
        if v is None:
            raise MalRunError('입력을 받을 수 없습니다', '편집기의 ‘미리 넣을 값’ 칸에 한 줄에 하나씩 넣어 주세요')
        if prompt:
            _emit_text('%s %s' % (prompt, v))
        return str(v)
    try:
        return input(prompt + (' ' if prompt and not prompt.endswith(' ') else ''))
    except EOFError:
        raise MalRunError('입력이 끝났습니다(더 받을 값이 없음)')


def ask(prompt='', default=None):
    """물어보고 답을 받는다. 숫자로 보이면 숫자로(010… 처럼 0으로 시작하면 글자)."""
    s = ask_text(prompt)
    if s == '' and default is not None:
        return default
    return _smart(s)


def number(x, default=None):
    """숫자로: '1,234' → 1234, '3.5' → 3.5"""
    if isinstance(x, bool):
        return int(x)
    if isinstance(x, (int, float)):
        return x
    if _is_series(x):
        pd = _pd()
        return pd.to_numeric(x.astype(str).str.replace(',', '', regex=False).str.strip(), errors='coerce')
    t = _m_s(x).strip().replace(',', '')
    try:
        return int(t)
    except ValueError:
        try:
            return float(t)
        except ValueError:
            if default is not None:
                return default
            raise MalRunError("'%s'를 숫자로 바꿀 수 없습니다" % _m_s(x), "숫자가 아닐 때 쓸 값을 주려면 number(x, 0)")


def text(x):
    """글자로: text(3.5) → "3.5" """
    if _is_series(x):
        return x.astype(str)
    return _m_s(x)


def boolean(x):
    if isinstance(x, str):
        return x.strip().lower() in ('true', 'yes', 'y', '1', '네', '예', '참', 'o')
    return bool(x)


def type_of(x):
    """값의 종류(한국어)."""
    if x is None:
        return '없음(none)'
    if isinstance(x, bool):
        return '참거짓(boolean)'
    if isinstance(x, int):
        return '정수(int)'
    if isinstance(x, float):
        return '소수(float)'
    if isinstance(x, str):
        return '글자(text)'
    if isinstance(x, (list, tuple)):
        return '목록(list)'
    if isinstance(x, dict):
        return '묶음(record)'
    if _is_df(x):
        return '표(table)'
    if _is_series(x):
        return '열(column)'
    if callable(x):
        return '함수(fun)'
    return type(x).__name__


# ── 수
def _m_range(a, b, step=None):
    """a to b (b 포함). 정수면 range, 소수면 목록."""
    if step is None:
        step = 1
    if step == 0:
        raise MalRunError('step 은 0일 수 없습니다')
    ints = all(isinstance(v, int) and not isinstance(v, bool) for v in (a, b, step))
    if not ints:
        np = sys.modules.get('numpy')
        if np is not None and all(isinstance(v, (int, np.integer)) for v in (a, b, step)):
            a, b, step = int(a), int(b), int(step)
            ints = True
    if ints:
        return range(a, b + (1 if step > 0 else -1), step)
    for v in (a, b, step):
        if not isinstance(v, (int, float)) or isinstance(v, bool):
            raise MalRunError("'to' 의 양쪽은 숫자여야 합니다 (%s)" % _repr(v))
    count = int(math.floor((b - a) / step + 1e-9)) + 1
    return [round(a + i * step, 12) for i in range(max(0, count))]


def _m_times(n):
    if isinstance(n, float) and n == int(n):
        n = int(n)
    if not isinstance(n, int) or isinstance(n, bool):
        raise MalRunError("'repeat … times' 에는 정수가 와야 합니다 (%s)" % _repr(n))
    return n


def _round_scalar(x, n):
    from decimal import Decimal, ROUND_HALF_UP
    if isinstance(x, int):
        return x if n >= 0 else int(Decimal(x).quantize(Decimal('1E%d' % -n), rounding=ROUND_HALF_UP))
    if x != x or x in (float('inf'), float('-inf')):
        return x
    q = Decimal(1).scaleb(-n)
    d = Decimal(repr(float(x))).quantize(q, rounding=ROUND_HALF_UP)
    return int(d) if n <= 0 else float(d)


def round(x, n=0):  # noqa: A001 — 반올림(2.5 → 3, 파이썬의 짝수 반올림과 다름)
    np = sys.modules.get('numpy')
    if _is_series(x) or _is_nd(x):
        f = 10.0 ** n
        return np.sign(x) * np.floor(np.abs(x) * f + 0.5) / f
    if np is not None and isinstance(x, np.generic):
        x = x.item()
    if isinstance(x, (list, tuple)):
        return [round(v, n) for v in x]
    return _round_scalar(x, n)


sqrt = math.sqrt
floor = math.floor
ceil = math.ceil
log = math.log
log10 = math.log10
exp = math.exp
sin, cos, tan = math.sin, math.cos, math.tan
pi = math.pi
e = math.e


def _vals(x):
    """목록·열에서 빈 값을 뺀 숫자 목록."""
    if _is_series(x):
        return x.dropna().tolist()
    if _is_df(x):
        raise MalRunError('표 전체가 아니라 열 하나를 주세요', '예: mean(표.체중) 또는 표 | summarize 평균 = mean(체중)')
    if _is_nd(x):
        x = x.tolist()
    out = []
    for v in x:
        if v is None:
            continue
        if isinstance(v, float) and v != v:
            continue
        out.append(v)
    return out


_builtin_sum, _builtin_min, _builtin_max, _builtin_all = sum, min, max, all


def sum(x, *more, start=0):  # noqa: A001
    if more:
        return _builtin_sum([x] + list(more))
    if _is_series(x):
        return x.sum()
    if isinstance(x, (int, float)):
        return x
    return _builtin_sum(_vals(x), start)


def min(*args, **kw):  # noqa: A001
    if len(args) == 1 and not kw and _is_series(args[0]):
        return args[0].min()
    if len(args) == 1 and not kw and isinstance(args[0], (list, tuple)):
        return _builtin_min(_vals(args[0]))
    return _builtin_min(*args, **kw)


def max(*args, **kw):  # noqa: A001
    if len(args) == 1 and not kw and _is_series(args[0]):
        return args[0].max()
    if len(args) == 1 and not kw and isinstance(args[0], (list, tuple)):
        return _builtin_max(_vals(args[0]))
    return _builtin_max(*args, **kw)


def mean(x, *more):
    if more:
        x = [x] + list(more)
    if _is_series(x):
        return x.mean()
    v = _vals(x)
    if not v:
        raise MalRunError('빈 목록의 평균은 구할 수 없습니다')
    return _builtin_sum(v) / len(v)


average = mean


def median(x):
    if _is_series(x):
        return x.median()
    import statistics
    return statistics.median(_vals(x))


def mode(x):
    if _is_series(x):
        m = x.mode()
        return m.iloc[0] if len(m) else None
    import statistics
    return statistics.mode(_vals(x))


def sd(x):
    """표본 표준편차."""
    if _is_series(x):
        return x.std()
    import statistics
    return statistics.stdev(_vals(x))


def var(x):
    if _is_series(x):
        return x.var()
    import statistics
    return statistics.variance(_vals(x))


def corr(x, y):
    """상관계수(피어슨)."""
    if _is_series(x) and _is_series(y):
        return x.corr(y)
    import statistics
    return statistics.correlation(_vals(x), _vals(y))


def count(x, value=None):
    """개수(빈 값 빼고). count(목록, 값) → 그 값이 몇 개인지."""
    if value is not None:
        if _is_series(x):
            return int((x == value).sum())
        return list(x).count(value)
    if _is_series(x):
        return int(x.count())
    if _is_df(x):
        return len(x)
    return len(_vals(x)) if isinstance(x, (list, tuple)) else len(x)


def _m_count_rows(t):
    if isinstance(t, _m_Elem):
        return 1
    return len(t)


def size(x):
    return len(x)


length = size


def percent(part, whole, digits=1):
    return round(part / whole * 100, digits) if whole else 0


# ── 목록·글자
def first(x, n=None):
    if _is_df(x):
        return _m_Rec(x.iloc[0].to_dict()) if n is None else x.head(n).reset_index(drop=True)
    seq = list(x) if not isinstance(x, (list, tuple, str)) else x
    if n is None:
        if not len(seq):
            raise MalRunError('빈 목록에는 첫 값이 없습니다')
        return seq[0]
    return seq[:n]


def last(x, n=None):
    if _is_df(x):
        return _m_Rec(x.iloc[-1].to_dict()) if n is None else x.tail(n).reset_index(drop=True)
    seq = list(x) if not isinstance(x, (list, tuple, str)) else x
    if n is None:
        if not len(seq):
            raise MalRunError('빈 목록에는 마지막 값이 없습니다')
        return seq[-1]
    return seq[-n:]


def sort(x, *keys, desc=False):
    """정렬한 새 목록(또는 표). sort(목록, desc: true)"""
    if _is_df(x):
        ks = [(k, desc) for k in keys] if keys else []
        return _m_sort(x, ks)
    if isinstance(x, dict):
        return _m_Rec(sorted(x.items(), key=lambda kv: _sortkey(kv[0]), reverse=desc))
    if keys:
        return _m_sort(list(x), [(k, desc) for k in keys])
    return sorted(x, key=_sortkey, reverse=desc)


def reverse(x):
    if _is_df(x):
        return x.iloc[::-1].reset_index(drop=True)
    if isinstance(x, str):
        return x[::-1]
    return list(x)[::-1]


def unique(x):
    if _is_series(x):
        return x.dropna().unique().tolist()
    seen, out = set(), []
    for v in x:
        k = v if not isinstance(v, (list, dict)) else repr(v)
        if k not in seen:
            seen.add(k)
            out.append(v)
    return out


def flatten(x):
    out = []
    for v in x:
        if isinstance(v, (list, tuple)):
            out.extend(flatten(v))
        else:
            out.append(v)
    return out


def join(items, sep=''):
    """목록을 글자로 잇기: join(["a","b"], ", ") → "a, b" """
    return _m_s(sep).join(_m_s(v) for v in items)


def split(s, sep=None, maxsplit=-1):
    if _is_df(s):
        return _split_table(s, sep if sep is not None else 0.8)
    return _m_s(s).split(sep, maxsplit) if sep is not None else _m_s(s).split()


def _vec(x, f_series, f_str):
    if _is_series(x):
        return f_series(x.astype('string') if not (str(x.dtype) in ('string', 'object')) else x)
    if isinstance(x, (list, tuple)):
        return [_vec(v, f_series, f_str) for v in x]
    return f_str(_m_s(x))


def upper(s):
    return _vec(s, lambda c: c.str.upper(), lambda t: t.upper())


def lower(s):
    return _vec(s, lambda c: c.str.lower(), lambda t: t.lower())


def trim(s):
    return _vec(s, lambda c: c.str.strip(), lambda t: t.strip())


def replace(s, old, new):
    return _vec(s, lambda c: c.str.replace(_m_s(old), _m_s(new), regex=False), lambda t: t.replace(_m_s(old), _m_s(new)))


def left(s, n):
    return _vec(s, lambda c: c.str[:n], lambda t: t[:n])


def right(s, n):
    return _vec(s, lambda c: c.str[-n:] if n else c.str[:0], lambda t: t[-n:] if n else '')


def contains(s, part):
    return _m_contains(s, part)


def starts_with(s, part):
    return _vec(s, lambda c: c.str.startswith(_m_s(part)), lambda t: t.startswith(_m_s(part)))


def ends_with(s, part):
    return _vec(s, lambda c: c.str.endswith(_m_s(part)), lambda t: t.endswith(_m_s(part)))


def find(s, part):
    """처음 나오는 곳(0부터), 없으면 -1"""
    return _m_s(s).find(_m_s(part))


def pad(x, width, fill=' ', right_align=False):
    t = _m_s(x)
    gap = width - _cw(t)
    if gap <= 0:
        return t
    return (fill * gap + t) if right_align else (t + fill * gap)


def matches(s, pattern):
    """정규식이 맞는가"""
    if _is_series(s):
        return s.astype(str).str.contains(pattern, regex=True, na=False)
    return re.search(pattern, _m_s(s)) is not None


def find_all(s, pattern):
    """정규식에 맞는 부분 모두"""
    return re.findall(pattern, _m_s(s))


def _m_contains(a, b):
    if _is_series(a):
        return a.astype(str).str.contains(_m_s(b), regex=False, na=False)
    if a is None:
        return False
    if isinstance(a, str):
        return _m_s(b) in a
    if _is_df(a):
        return b in a.columns
    return b in a


def _m_isin(a, b):
    if _is_series(a):
        if _is_series(b):
            b = b.tolist()
        return a.isin(list(b) if not isinstance(b, str) else [b])
    return a in b


def _m_and(*xs):
    out = xs[0]
    for x in xs[1:]:
        if _is_series(out) or _is_series(x) or _is_nd(out) or _is_nd(x):
            out = out & x
        else:
            out = out and x
    return out


def _m_or(a, b):
    if _is_series(a) or _is_series(b) or _is_nd(a) or _is_nd(b):
        return a | b
    return a or b


def _m_not(a):
    if _is_series(a) or _is_nd(a):
        return ~a.astype(bool)
    return not a


def when(cond, yes, no):
    """조건이면 yes, 아니면 no — 표의 열에도(when(점수 >= 90, "A", "B"))"""
    if _is_series(cond) or _is_nd(cond):
        np = _np()
        pd = _pd()
        out = np.where(np.asarray(cond, dtype=bool), yes, no)
        if _is_series(cond):
            return pd.Series(out, index=cond.index)
        return out
    return yes if cond else no


_m_when = when


# ── 날짜
def today():
    import datetime as _dt
    return _dt.date.today()


def now():
    import datetime as _dt
    return _dt.datetime.now().replace(microsecond=0)


def date(y=None, m=None, d=None):
    """date("2026-12-03") · date(2026, 12, 3)"""
    import datetime as _dt
    if y is None:
        return today()
    if isinstance(y, _dt.datetime):
        return y.date()
    if isinstance(y, _dt.date):
        return y
    if m is not None:
        return _dt.date(int(y), int(m), int(d or 1))
    if _is_series(y):
        return _pd().to_datetime(y, errors='coerce').dt.date
    s = _m_s(y).strip()
    for fmt in ('%Y-%m-%d', '%Y.%m.%d', '%Y/%m/%d', '%Y%m%d', '%Y. %m. %d', '%Y년 %m월 %d일', '%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M'):
        try:
            return _dt.datetime.strptime(s.rstrip('.'), fmt).date()
        except ValueError:
            pass
    raise MalRunError("'%s'를 날짜로 읽을 수 없습니다" % s, '예: date("2026-12-03") 또는 date(2026, 12, 3)')


def days(n):
    import datetime as _dt
    return _dt.timedelta(days=n)


def hours(n):
    import datetime as _dt
    return _dt.timedelta(hours=n)


def minutes(n):
    import datetime as _dt
    return _dt.timedelta(minutes=n)


def days_between(a, b):
    a, b = date(a), date(b)
    return (b - a).days


def weekday(d):
    """요일: '월' … '일'"""
    return '월화수목금토일'[date(d).weekday()]


def year(d):
    return date(d).year


def month(d):
    return date(d).month


def day(d):
    return date(d).day


def date_text(d, fmt='%Y-%m-%d'):
    return date(d).strftime(fmt)


def wait(seconds):
    """잠깐 멈춤(초): wait(1.5)"""
    import time
    f = _CFG.get('sleep')      # 브라우저: 작업자를 막지 않고 기다림
    (f or time.sleep)(_builtin_max(0, float(seconds)))


# ── 무작위
def random(a=None, b=None):  # noqa: A001
    import random as _r
    if a is None:
        return _r.random()
    if b is None:
        a, b = 1, a
    if isinstance(a, int) and isinstance(b, int):
        return _r.randint(a, b)
    return _r.uniform(a, b)


def choice(xs):
    import random as _r
    return _r.choice(list(xs))


def shuffle(xs):
    import random as _r
    out = list(xs)
    _r.shuffle(out)
    return out


def sample(xs, n):
    import random as _r
    if _is_df(xs):
        return xs.sample(n=n).reset_index(drop=True)
    return _r.sample(list(xs), n)


def seed(n):
    import random as _r
    _r.seed(n)
    np = sys.modules.get('numpy')
    if np is not None:
        np.random.seed(n)


# ── 파일 (업무 자동화)
def _enc_read(path):
    for enc in ('utf-8-sig', 'cp949', 'utf-16', 'latin-1'):
        try:
            with open(path, encoding=enc) as f:
                return f.read(), enc
        except UnicodeDecodeError:
            continue
        except UnicodeError:
            continue
    with open(path, encoding='utf-8', errors='replace') as f:
        return f.read(), 'utf-8'


def _check_file(path):
    path = _m_s(path)
    if not os.path.exists(path):
        near = difflib.get_close_matches(os.path.basename(path), os.listdir(os.path.dirname(path) or '.'), 3, 0.5) \
            if os.path.isdir(os.path.dirname(path) or '.') else []
        hint = ('혹시 %s?' % ', '.join(near)) if near else ('지금 폴더: %s' % os.getcwd())
        raise MalRunError("파일이 없습니다: %s" % path, hint)
    return path


TEXT_EXT = {'.txt', '.md', '.sql', '.r', '.rmd', '.py', '.mal', '.html', '.htm', '.xml', '.log', '.ini',
            '.cfg', '.yaml', '.yml', '.js', '.css', '.csv_', '.sas', '.do', '.tex', '.bat', '.ps1', '.sh'}


def read(path, sheet=None, sep=None, header=True, encoding=None):
    """파일 읽기: .csv·.tsv·.xlsx → 표, .json → 묶음·목록, 그 밖(.txt 등) → 글자"""
    p = _m_s(path)
    if p.startswith('http://') or p.startswith('https://'):
        return _read_url(p, sheet=sheet, sep=sep)
    p = _check_file(p)
    ext = os.path.splitext(p)[1].lower()
    if ext in ('.csv', '.tsv', '.tab') or sep is not None and ext not in ('.xlsx', '.xls', '.xlsm', '.json'):
        pd = _pd()
        sep = sep or ('\t' if ext in ('.tsv', '.tab') else ',')
        encs = [encoding] if encoding else ['utf-8-sig', 'cp949', 'utf-16', 'latin-1']
        last = None
        for enc in encs:
            try:
                return pd.read_csv(p, sep=sep, encoding=enc, header=0 if header else None)
            except UnicodeError as e:
                last = e
                continue
        raise MalRunError('글자 인코딩을 알 수 없어 읽지 못했습니다: %s' % p, str(last))
    if ext in ('.xlsx', '.xlsm', '.xls'):
        pd = _pd()
        if ext != '.xls':
            _need('openpyxl')
        if sheet is None:
            sheet = 0
        try:
            return pd.read_excel(p, sheet_name=sheet, header=0 if header else None)
        except ValueError as e:
            if 'Worksheet' in str(e) or 'not found' in str(e):
                raise MalRunError("엑셀에 '%s' 시트가 없습니다" % sheet, '시트 이름 목록: sheets("%s")' % p)
            raise
    if ext == '.json':
        txt, _ = _enc_read(p)
        return _rec(json.loads(txt))
    txt, _ = _enc_read(p)
    return txt


def sheets(path):
    """엑셀 파일의 시트 이름들"""
    p = _check_file(path)
    _need('openpyxl')
    import openpyxl
    wb = openpyxl.load_workbook(p, read_only=True)
    try:
        return list(wb.sheetnames)
    finally:
        wb.close()


def _read_url(url, sheet=None, sep=None):
    status, body = _http('GET', url, {}, None)
    if status >= 400:
        raise MalRunError('인터넷 주소를 읽지 못했습니다(%d): %s' % (status, url))
    low = url.lower().split('?')[0]
    if low.endswith('.csv') or low.endswith('.tsv'):
        pd = _pd()
        return pd.read_csv(io.StringIO(body), sep=sep or ('\t' if low.endswith('.tsv') else ','))
    if low.endswith('.json'):
        return _rec(json.loads(body))
    try:
        if body.lstrip()[:1] in ('{', '['):
            return _rec(json.loads(body))
    except ValueError:
        pass
    return body


def read_lines(path):
    """파일을 줄 목록으로(줄바꿈 뺌)"""
    txt = read(path) if not str(path).lower().endswith(('.csv', '.xlsx', '.json')) else _enc_read(_check_file(path))[0]
    return txt.splitlines()


def _ensure_dir(p):
    d = os.path.dirname(p)
    if d and not os.path.isdir(d):
        os.makedirs(d, exist_ok=True)


def save(data, path, sheet='Sheet1'):
    """저장: 표 → .csv(엑셀에서 한글이 안 깨지게)·.xlsx·.json, 글자 → .txt, 목록 → 줄마다"""
    p = _m_s(path)
    _ensure_dir(p)
    ext = os.path.splitext(p)[1].lower()
    if _is_series(data):
        data = data.to_frame()
    if isinstance(data, _Grouped):
        raise MalRunError('묶음(group)은 저장할 수 없습니다', '| summarize … 로 표를 만든 뒤 저장하세요')
    if _is_df(data):
        if ext in ('.xlsx', '.xlsm'):
            _need('openpyxl')
            data.to_excel(p, index=False, sheet_name=str(sheet)[:31])
        elif ext == '.json':
            data.to_json(p, orient='records', force_ascii=False, indent=1, date_format='iso')
        elif ext in ('.tsv', '.tab'):
            data.to_csv(p, sep='\t', index=False, encoding='utf-8-sig')
        else:
            data.to_csv(p, index=False, encoding='utf-8-sig')
        _saved(p)
        return data
    if ext == '.json':
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(_plain(data), f, ensure_ascii=False, indent=1, default=str)
    elif ext == '.csv' and isinstance(data, list) and data and isinstance(data[0], dict):
        pd = _pd()
        pd.DataFrame(data).to_csv(p, index=False, encoding='utf-8-sig')
    elif isinstance(data, (list, tuple)):
        with open(p, 'w', encoding='utf-8') as f:
            f.write('\n'.join(_m_s(v) for v in data) + '\n')
    else:
        with open(p, 'w', encoding='utf-8') as f:
            f.write(_m_s(data))
    _saved(p)
    return data


def _plain(x):
    if isinstance(x, dict):
        return {str(k): _plain(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_plain(v) for v in x]
    return x


def _saved(p):
    if _OUT is not None:
        _OUT('file', os.path.abspath(p))


def write(path, content):
    """글자를 파일에 쓰기(덮어씀)"""
    return save(_m_s(content) if not isinstance(content, (list, tuple)) else content, path)


def append(path, line):
    """파일 끝에 한 줄 더하기"""
    p = _m_s(path)
    _ensure_dir(p)
    lead = ''
    if os.path.exists(p) and os.path.getsize(p) > 0:
        with open(p, 'rb') as f:
            f.seek(-1, 2)
            if f.read(1) not in (b'\n', b'\r'):
                lead = '\n'           # 앞 내용이 줄바꿈 없이 끝났으면 새 줄에서 시작
    with open(p, 'a', encoding='utf-8') as f:
        f.write(lead + _m_s(line) + '\n')
    _saved(p)


def files(pattern='*', folder=None):
    """파일 목록: files("*.csv") · files("**/*.txt")(하위 폴더까지) · files("*.xlsx", "자료")"""
    import glob
    pat = _m_s(pattern)
    if folder is not None:
        pat = os.path.join(_m_s(folder), pat)
    out = [p for p in glob.glob(pat, recursive=True) if os.path.isfile(p)]
    return sorted(out, key=_sortkey)


def folders(path='.'):
    p = _m_s(path)
    return sorted([os.path.join(p, d) if p != '.' else d for d in os.listdir(p) if os.path.isdir(os.path.join(p, d))], key=_sortkey)


def exists(path):
    return os.path.exists(_m_s(path))


def is_folder(path):
    return os.path.isdir(_m_s(path))


def make_folder(path):
    os.makedirs(_m_s(path), exist_ok=True)
    return _m_s(path)


def copy(src, dst):
    import shutil
    s = _check_file(src)
    d = _m_s(dst)
    if os.path.isdir(d):
        d = os.path.join(d, os.path.basename(s))
    _ensure_dir(d)
    shutil.copy2(s, d)
    _saved(d)
    return d


def move(src, dst):
    import shutil
    s = _check_file(src)
    d = _m_s(dst)
    if os.path.isdir(d):
        d = os.path.join(d, os.path.basename(s))
    _ensure_dir(d)
    shutil.move(s, d)
    _saved(d)
    return d


def rename_file(path, new_name):
    """파일 이름만 바꾸기(같은 폴더): rename_file("a.txt", "b.txt")"""
    s = _check_file(path)
    d = os.path.join(os.path.dirname(s), _m_s(new_name))
    if os.path.exists(d):
        raise MalRunError('같은 이름의 파일이 이미 있습니다: %s' % d)
    os.rename(s, d)
    _saved(d)
    return d


def delete(path):
    """파일 지우기(폴더는 지우지 않음)"""
    p = _check_file(path)
    if os.path.isdir(p):
        raise MalRunError('폴더는 지우지 않습니다(파일만): %s' % p)
    os.remove(p)
    if _OUT is not None:
        _OUT('deleted', os.path.abspath(p))


def name_of(path):
    return os.path.basename(_m_s(path))


def stem_of(path):
    return os.path.splitext(os.path.basename(_m_s(path)))[0]


def ext_of(path):
    return os.path.splitext(_m_s(path))[1].lower()


def folder_of(path):
    return os.path.dirname(_m_s(path))


def size_of(path):
    return os.path.getsize(_check_file(path))


def modified(path):
    import datetime as _dt
    return _dt.datetime.fromtimestamp(os.path.getmtime(_check_file(path))).replace(microsecond=0)


def here():
    """지금 폴더"""
    return os.getcwd()


def path(*parts):
    return os.path.join(*[_m_s(p) for p in parts])


# ── 표(table)
def table(data=None, **cols):
    """표 만들기: table(name: ["a", "b"], age: [3, 4]) · table(묶음 목록)"""
    pd = _pd()
    if data is None:
        return pd.DataFrame(cols)
    if _is_df(data):
        return data.copy()
    if isinstance(data, dict):
        d = dict(data)
        d.update(cols)
        return pd.DataFrame(d)
    if isinstance(data, (list, tuple)):
        if data and _builtin_all(_is_df(d) for d in data):
            return pd.concat(list(data), ignore_index=True)     # 표 여러 개 → 위아래로 이어 붙이기
        if data and isinstance(data[0], dict):
            return pd.DataFrame(list(data))
        if data and isinstance(data[0], (list, tuple)):
            return pd.DataFrame(list(data), columns=cols.get('columns'))
        return pd.DataFrame({'값': list(data)})
    if _is_series(data):
        return data.to_frame()
    raise MalRunError('표로 만들 수 없는 값입니다 (%s)' % type_of(data))


def read_all(pattern, name_col='파일', **kw):
    """여러 파일을 한 표로: read_all("판매_*.xlsx") — '파일' 열에 원래 파일 이름"""
    pd = _pd()
    found = files(pattern)
    if not found:
        raise MalRunError("'%s'에 맞는 파일이 없습니다" % _m_s(pattern), 'files("%s") 로 먼저 확인해 보세요' % _m_s(pattern))
    parts = []
    for f in found:
        t = read(f, **kw)
        if not _is_df(t):
            raise MalRunError("'%s'는 표 파일이 아닙니다" % f, 'read_all 은 .csv·.xlsx 같은 표 파일만 합칩니다')
        if name_col:
            t = t.copy()
            t.insert(0, name_col, stem_of(f))
        parts.append(t)
    return pd.concat(parts, ignore_index=True)


def columns(t):
    _want_df(t, 'columns')
    return [str(c) for c in t.columns]


def rows(t):
    """표의 줄 수 (= nrow)"""
    return len(t)


def records(t):
    """표의 줄들을 묶음 목록으로: records(표)[0].마명"""
    _want_df(t, 'records')
    return [_m_Rec(r) for r in t.to_dict('records')]


def nrow(t):
    return len(t)


def ncol(t):
    _want_df(t, 'ncol')
    return len(t.columns)


def describe(t):
    """열마다 개수·평균·표준편차·최소·최대"""
    pd = _pd()
    _want_df(t, 'describe')
    num = t.select_dtypes(include='number')
    if num.empty:
        raise MalRunError('숫자 열이 없어 요약할 수 없습니다')
    d = num.describe().T
    out = pd.DataFrame({'열': [str(c) for c in d.index], '개수': d['count'].astype(int).values,
                        '평균': d['mean'].values, '표준편차': d['std'].values, '최소': d['min'].values,
                        '중앙값': d['50%'].values, '최대': d['max'].values})
    for c in ('평균', '표준편차', '최소', '중앙값', '최대'):
        out[c] = out[c].map(lambda v: _round_scalar(float(v), 2) if v == v else v)
    return out


def _want_df(t, what):
    if not _is_df(t):
        raise MalRunError("'%s'에는 표가 와야 합니다(지금: %s)" % (what, type_of(t)))


class _m_Elem:
    """목록 흐름(| where it > 3)에서 한 항목."""
    __slots__ = ('v',)

    def __init__(self, v):
        self.v = v


_IT = object()


def _cols_of(t):
    if _is_df(t):
        return [str(c) for c in t.columns]
    if isinstance(t, _Grouped):
        return [str(c) for c in t.df.columns]
    if isinstance(t, (list, tuple)) and t and isinstance(t[0], dict):
        return list(t[0].keys())
    return []


def _nocol(name, t, kind='열'):
    cols = _cols_of(t)
    near = difflib.get_close_matches(name, cols, 3, 0.5)
    hint = ('혹시 %s?' % ', '.join(near)) if near else (('있는 열: %s' % ', '.join(cols[:20])) if cols else None)
    return MalRunError("'%s' %s(또는 변수)이 없습니다" % (name, kind), hint)


def _m_col(t, name, fb):
    if _is_df(t):
        if name in t.columns:
            return t[name]
        try:
            return fb()
        except NameError:
            raise _nocol(name, t)
    if isinstance(t, _m_Elem):
        v = t.v
        if name == 'it':
            return v
        if isinstance(v, dict) and name in v:
            return v[name]
        if not isinstance(v, (str, int, float, list, tuple, dict)) and hasattr(v, name):
            return getattr(v, name)
        try:
            return fb()
        except NameError:
            if isinstance(v, dict):
                raise MalRunError("항목에 '%s'가 없습니다" % name, '있는 항목: %s' % ', '.join(map(str, v.keys())))
            raise MalRunError("'%s'라는 이름이 없습니다" % name, "목록 흐름에서 각 항목은 it 로 씁니다(예: | where it > 3)")
    try:
        return fb()
    except NameError:
        raise MalRunError("'%s'라는 이름이 없습니다" % name)


def _m_it(t):
    if isinstance(t, _m_Elem):
        return t.v
    raise MalRunError("표에서는 it 대신 열 이름을 씁니다")


def _m_colname(t, name, fb):
    if name == 'it':
        return _IT
    if name in _cols_of(t):
        return name
    try:
        return fb()
    except NameError:
        if _is_df(t) or isinstance(t, _Grouped) or _cols_of(t):
            raise _nocol(name, t)
        raise MalRunError("'%s'라는 이름이 없습니다" % name)


def _m_kwname(t, name, fb):
    if name in _cols_of(t):
        return name
    try:
        return fb()
    except NameError:
        return name


def _flat_cols(cols):
    out = []
    for c in cols:
        if isinstance(c, (list, tuple)):
            out.extend(_flat_cols(c))
        else:
            out.append(c)
    return out


def _seq(x, what):
    if isinstance(x, (str, bytes)):
        raise MalRunError("'%s'에는 표나 목록이 와야 합니다(지금: 글자)" % what)
    if isinstance(x, dict):
        return list(x.items())
    try:
        return list(x)
    except TypeError:
        raise MalRunError("'%s'에는 표나 목록이 와야 합니다(지금: %s)" % (what, type_of(x)))


def _truthy(v):
    try:
        return bool(v)
    except ValueError:
        raise MalRunError('조건이 참·거짓 하나가 아니라 여러 값입니다', '표에서는 | where 조건 으로 씁니다')


def _m_where(x, f):
    if _is_df(x):
        m = f(x)
        if isinstance(m, (bool,)) or (sys.modules.get('numpy') is not None and isinstance(m, sys.modules['numpy'].bool_)):
            return x.reset_index(drop=True) if m else x.iloc[0:0].reset_index(drop=True)
        if _is_series(m):
            m = m.fillna(False).astype(bool)
        return x[m].reset_index(drop=True)
    if isinstance(x, _Grouped):
        raise MalRunError('묶음(group) 다음에는 summarize 나 count 를 씁니다')
    return [v for v in _seq(x, 'where') if _truthy(f(_m_Elem(v)))]


_m_keep = _m_where


def _m_map(x, f):
    if _is_df(x):
        r = f(x)
        return r.tolist() if _is_series(r) else r
    return [f(_m_Elem(v)) for v in _seq(x, 'map')]


def _m_each(x, f):
    seq = records(x) if _is_df(x) else _seq(x, 'each')
    for v in seq:
        f(_m_Elem(v))
    return None


def _m_any(x, f=None):
    if f is None:
        return any(_seq(x, 'any'))
    if _is_df(x):
        return bool(f(x).any())
    return any(_truthy(f(_m_Elem(v))) for v in _seq(x, 'any'))


def _m_all(x, f=None):
    if f is None:
        return all(_seq(x, 'all'))
    if _is_df(x):
        return bool(f(x).all())
    return all(_truthy(f(_m_Elem(v))) for v in _seq(x, 'all'))


def _m_add(x, specs):
    if _is_df(x):
        t = x.copy()
        for name, f in specs:
            v = f(t)
            if isinstance(v, (list, tuple)) and len(v) != len(t):
                raise MalRunError("'%s' 열의 값 개수(%d)가 줄 수(%d)와 다릅니다" % (name, len(v), len(t)))
            t[name] = v
        return t
    out = []
    for v in _seq(x, 'add'):
        r = _m_Rec(v) if isinstance(v, dict) else _m_Rec({'it': v})
        for name, f in specs:
            r[name] = f(_m_Elem(r))
        out.append(r)
    return out


class _Grouped:
    def __init__(self, df, keys):
        self.df = df
        self.keys = keys

    def groups(self):
        pd = _pd()
        keys = self.keys if len(self.keys) > 1 else self.keys[0]
        for k, g in self.df.groupby(keys, sort=True, dropna=False):
            if not isinstance(k, tuple):
                k = (k,)
            yield k, g

    def __str__(self):
        n = self.df.groupby(self.keys, dropna=False).ngroups
        return '묶음(%s 기준 %d개) — | summarize 이름 = mean(열) 이나 | count 를 이어 쓰세요' % (', '.join(self.keys), n)

    __repr__ = __str__

    def __len__(self):
        return self.df.groupby(self.keys, dropna=False).ngroups


def _m_group(x, cols):
    cols = [c for c in _flat_cols(cols)]
    _want_df(x, 'group')
    for c in cols:
        if c is _IT or c not in x.columns:
            raise _nocol(str(c), x)
    return _Grouped(x, cols)


def _scalar(v, name):
    if _is_series(v) or _is_df(v) or _is_nd(v):
        if len(v) == 1:
            return v.iloc[0] if not _is_nd(v) else v[0]
        raise MalRunError("summarize 의 '%s'가 값 하나가 아니라 열 전체입니다" % name,
                          'mean(열)·sum(열)·count() 처럼 하나로 묶는 함수를 쓰세요')
    return v


def _m_summarize(x, specs):
    pd = _pd()
    if isinstance(x, _Grouped):
        out = []
        for k, g in x.groups():
            row = dict(zip(x.keys, k))
            g = g.reset_index(drop=True)
            for name, f in specs:
                row[name] = _scalar(f(g), name)
            out.append(row)
        return pd.DataFrame(out, columns=list(x.keys) + [n for n, _ in specs])
    if _is_df(x):
        row = {}
        for name, f in specs:
            row[name] = _scalar(f(x), name)
        return pd.DataFrame([row])
    seq = _seq(x, 'summarize')
    t = pd.DataFrame(seq if seq and isinstance(seq[0], dict) else {'it': seq})
    return _m_summarize(t, specs)


_m_summary = _m_summarize


def _sortkey(v):
    """섞인 값도 정렬: 빈 값은 뒤로, 숫자·글자 따로."""
    if v is None or (isinstance(v, float) and v != v):
        return (2, 0, '')
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return (0, v, '')
    return (1, 0, _m_s(v))


def _m_sort(x, keys):
    if _is_df(x):
        if not keys:
            return x.sort_values(by=list(x.columns), kind='stable').reset_index(drop=True)
        by, asc = [], []
        for k, desc in keys:
            for c in (k if isinstance(k, (list, tuple)) else [k]):
                if c is _IT or c not in x.columns:
                    raise _nocol(str(c) if c is not _IT else 'it', x)
                by.append(c)
                asc.append(not desc)
        return x.sort_values(by=by, ascending=asc, kind='stable', na_position='last').reset_index(drop=True)
    seq = _seq(x, 'sort')
    if not keys:
        return sorted(seq, key=_sortkey)
    out = seq
    for k, desc in reversed(keys):
        if k is _IT:
            out = sorted(out, key=_sortkey, reverse=desc)
        elif callable(k):
            out = sorted(out, key=lambda v: _sortkey(k(v)), reverse=desc)
        else:
            out = sorted(out, key=lambda v: _sortkey(v.get(k) if isinstance(v, dict) else getattr(v, k, None)), reverse=desc)
    return out


def _m_select(x, cols):
    cols = _flat_cols(cols)
    if _is_df(x):
        for c in cols:
            if c is _IT or c not in x.columns:
                raise _nocol(str(c), x)
        return x[cols].copy()
    return [_m_Rec({c: v[c] for c in cols}) for v in _seq(x, 'select')]


def _m_drop(x, cols):
    cols = _flat_cols(cols)
    if _is_df(x):
        for c in cols:
            if c not in x.columns:
                raise _nocol(str(c), x)
        return x.drop(columns=cols)
    return [_m_Rec({k: w for k, w in v.items() if k not in cols}) for v in _seq(x, 'drop')]


def _m_unique(x, cols):
    cols = _flat_cols(cols)
    if _is_df(x):
        if not cols:
            return x.drop_duplicates().reset_index(drop=True)
        if len(cols) == 1:
            c = cols[0]
            if c not in x.columns:
                raise _nocol(str(c), x)
            return x[c].dropna().unique().tolist()
        return x[cols].drop_duplicates().reset_index(drop=True)
    return unique(_seq(x, 'unique'))


def _m_count(x, cols):
    cols = _flat_cols(cols)
    if isinstance(x, _Grouped):
        pd = _pd()
        out = [dict(zip(x.keys, k), **{'개수': len(g)}) for k, g in x.groups()]
        return pd.DataFrame(out)
    if not cols:
        return len(x) if not _is_df(x) else len(x)
    if _is_df(x):
        for c in cols:
            if c not in x.columns:
                raise _nocol(str(c), x)
        r = x.groupby(cols, dropna=False).size().reset_index(name='개수')
        return r.sort_values('개수', ascending=False, kind='stable').reset_index(drop=True)
    seq = _seq(x, 'count')
    counts = {}
    for v in seq:
        k = v if cols[0] is _IT else (v.get(cols[0]) if isinstance(v, dict) else v)
        counts[k] = counts.get(k, 0) + 1
    return _m_Rec(sorted(counts.items(), key=lambda kv: -kv[1]))


def top(x, n=5):
    """앞의 n개(줄)"""
    if _is_df(x):
        return x.head(n).reset_index(drop=True)
    if isinstance(x, dict):
        return _m_Rec(list(x.items())[:n])
    return list(x)[:n]


def bottom(x, n=5):
    """뒤의 n개(줄)"""
    if _is_df(x):
        return x.tail(n).reset_index(drop=True)
    if isinstance(x, dict):
        return _m_Rec(list(x.items())[-n:])
    return list(x)[-n:]


def _m_rename(x, pairs):
    _want_df(x, 'rename')
    m = {}
    for a, b in pairs:
        if a not in x.columns:
            raise _nocol(str(a), x)
        m[a] = _m_s(b)
    return x.rename(columns=m)


def _m_join(x, other, on, how='left'):
    pd = _pd()
    _want_df(x, 'join')
    if not _is_df(other):
        raise MalRunError("join 할 것은 표여야 합니다(지금: %s)" % type_of(other))
    on = _flat_cols(on)
    if not on:
        on = [c for c in x.columns if c in other.columns]
        if not on:
            raise MalRunError('두 표에 같은 이름의 열이 없습니다', '| join 다른표 on 열이름')
    for c in on:
        if c not in x.columns or c not in other.columns:
            raise MalRunError("'%s' 열이 두 표 모두에 있어야 합니다" % c)
    return pd.merge(x, other, on=on, how=how, suffixes=('', '_2'))


def _split_table(t, ratio=0.8, seed=42):
    n = len(t)
    k = int(_builtin_max(1, _builtin_min(n - 1, _round_scalar(n * ratio, 0))))
    sh = t.sample(frac=1, random_state=seed).reset_index(drop=True)
    return sh.iloc[:k].reset_index(drop=True), sh.iloc[k:].reset_index(drop=True)


def _m_iter(x, n=1):
    if _is_df(x):
        return (_m_Rec(r) for r in x.to_dict('records'))
    if isinstance(x, dict) and n == 2:
        return x.items()
    if _is_series(x):
        return iter(x.tolist())
    if isinstance(x, _Grouped):
        return ((k[0] if len(k) == 1 else k, g.reset_index(drop=True)) for k, g in x.groups())
    if isinstance(x, (int, float)) and not isinstance(x, bool):
        raise MalRunError('숫자 하나는 반복할 수 없습니다(%s)' % _m_s(x), '횟수만큼은 repeat %s times, 범위는 repeat i = 1 to %s' % (_m_s(x), _m_s(x)))
    return x


# ── 그림(차트)
_FIGS = {'last': None}


def _is_fig(x):
    mpl = sys.modules.get('matplotlib.figure')
    return mpl is not None and isinstance(x, mpl.Figure)


def _plt():
    mpl = _need('matplotlib')
    if _CFG['browser'] or not _has_display():
        try:
            mpl.use('Agg')
        except Exception:
            pass
    import matplotlib.pyplot as plt
    _korean_font()
    return plt


def _has_display():
    if sys.platform.startswith('win') or sys.platform == 'darwin':
        return True
    return bool(os.environ.get('DISPLAY') or os.environ.get('WAYLAND_DISPLAY'))


_FONT_DONE = [False]


def _korean_font():
    if _FONT_DONE[0]:
        return
    _FONT_DONE[0] = True
    from matplotlib import font_manager, rcParams
    if _CFG.get('font_path') and os.path.exists(_CFG['font_path']):
        try:
            font_manager.fontManager.addfont(_CFG['font_path'])
        except Exception:
            pass
    names = {f.name for f in font_manager.fontManager.ttflist}
    for cand in ('Malgun Gothic', 'AppleGothic', 'Apple SD Gothic Neo', 'NanumGothic', 'Noto Sans KR',
                 'Noto Sans CJK KR', 'MalKR', 'Noto Sans CJK JP', 'Noto Sans CJK SC'):
        if cand in names:
            rcParams['font.family'] = [cand, 'DejaVu Sans']
            break
    rcParams['axes.unicode_minus'] = False


def _new_fig(title=None, w=7, h=4.2):
    plt = _plt()
    fig, ax = plt.subplots(figsize=(w, h), dpi=_CFG['dpi'])
    if title:
        ax.set_title(_m_s(title))
    ax.grid(True, axis='y', alpha=0.25)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    return plt, fig, ax


def _show_fig(fig):
    _FIGS['last'] = fig
    fig.tight_layout()
    if _CFG['browser'] or _OUT is not None:
        buf = io.BytesIO()
        fig.savefig(buf, format='png', dpi=_CFG['dpi'])
        import base64
        if _OUT is not None:
            _OUT('image', base64.b64encode(buf.getvalue()).decode('ascii'))
        sys.modules['matplotlib.pyplot'].close(fig)
        return
    plt = sys.modules['matplotlib.pyplot']
    if _has_display() and plt.get_backend().lower() != 'agg':
        plt.show(block=False)      # 프로그램은 계속, 끝나면 창을 닫을 때까지 기다림(_wait_figs)
        plt.pause(0.05)
    else:
        _CFG['fig_no'] += 1
        p = 'mal_그림_%d.png' % _CFG['fig_no']
        fig.savefig(p, dpi=_CFG['dpi'])
        _emit_text('그림을 저장했습니다: %s' % os.path.abspath(p))
        plt.close(fig)


def save_chart(path):
    """마지막 그림을 파일로(.png·.pdf·.svg)"""
    fig = _FIGS['last']
    if fig is None:
        raise MalRunError('저장할 그림이 없습니다', '먼저 bar·line·scatter·hist·pie 로 그림을 그리세요')
    fig.savefig(_m_s(path), dpi=150, bbox_inches='tight')
    _saved(_m_s(path))
    return _m_s(path)


def _xy(data, cols, need_y=True, what='그림'):
    """(x값 목록, y값 목록, x이름, y이름)"""
    pd = sys.modules.get('pandas')
    cols = list(cols)
    if _is_df(data):
        if not cols:
            raise MalRunError("'%s'에 열 이름을 주세요" % what, '예: 표 | bar 성별 · 표 | scatter 체중, 레이팅')
        for c in cols:
            if c not in data.columns:
                raise _nocol(str(c), data)
        x = data[cols[0]]
        y = data[cols[1]] if len(cols) > 1 else None
        return x, y, str(cols[0]), (str(cols[1]) if len(cols) > 1 else None)
    if isinstance(data, dict):
        return list(data.keys()), list(data.values()), None, None
    if _is_series(data):
        if cols:
            return data, cols[0], None, None
        return data.index.tolist(), data.tolist(), None, data.name
    seq = list(data)
    if cols and isinstance(cols[0], (list, tuple, range)) or (cols and _is_series(cols[0])):
        return seq, list(cols[0]), None, None
    return list(range(1, len(seq) + 1)), seq, None, None


def bar(data, *cols, title=None, color=None, horizontal=False, xlabel=None, ylabel=None):
    """막대그림: 표 | bar 성별(개수) · 표 | bar 이름, 승수 · bar(["가","나"], [3, 5])"""
    x, y, xn, yn = _xy(data, cols, what='bar')
    pd = sys.modules.get('pandas')
    note = ''
    if _is_df(data) and y is None:
        vc = x.value_counts(dropna=False).sort_index()
        labels, vals = [_m_s(v) for v in vc.index], vc.values.tolist()
        yn = '개수'
    elif _is_df(data):
        if x.duplicated().any():
            g = data.groupby(xn, dropna=False)[yn].mean()
            labels, vals = [_m_s(v) for v in g.index], g.values.tolist()
            note = ' (평균)'
        else:
            labels, vals = [_m_s(v) for v in x.tolist()], list(y)
    else:
        labels, vals = [_m_s(v) for v in x], list(y)
    plt, fig, ax = _new_fig(title or ((yn or '') + note if yn else None))
    c = color or '#3D6FB6'
    if horizontal:
        ax.barh(labels, vals, color=c)
        ax.invert_yaxis()
    else:
        ax.bar(labels, vals, color=c)
        if _builtin_max([len(l) for l in labels] or [0]) > 6 or len(labels) > 8:
            plt.setp(ax.get_xticklabels(), rotation=35, ha='right')
    ax.set_xlabel(_m_s(xlabel) if xlabel else (xn or ''))
    ax.set_ylabel(_m_s(ylabel) if ylabel else (yn or ''))
    _show_fig(fig)


def line(data, *cols, title=None, color=None, xlabel=None, ylabel=None, marker='o'):
    """꺾은선: 표 | line 날짜, 값 · line([3, 5, 4])"""
    x, y, xn, yn = _xy(data, cols, what='line')
    if _is_df(data):
        if y is None:
            y = x
            x = list(range(1, len(y) + 1))
        else:
            order = sorted(range(len(x)), key=lambda i: _sortkey(x.iloc[i]))
            x = [x.iloc[i] for i in order]
            y = [y.iloc[i] for i in order]
    plt, fig, ax = _new_fig(title)
    ax.plot(list(x), list(y), marker=marker, color=color or '#3D6FB6', linewidth=2, markersize=4)
    ax.set_xlabel(_m_s(xlabel) if xlabel else (xn or ''))
    ax.set_ylabel(_m_s(ylabel) if ylabel else (yn or ''))
    _show_fig(fig)


def scatter(data, *cols, title=None, color=None, xlabel=None, ylabel=None, trend=False):
    """흩어진 점: 표 | scatter 체중, 레이팅 (trend: true 면 추세선)"""
    x, y, xn, yn = _xy(data, cols, what='scatter')
    if y is None:
        raise MalRunError('scatter 에는 열 두 개(가로, 세로)가 필요합니다', '예: 표 | scatter 체중, 레이팅')
    plt, fig, ax = _new_fig(title)
    xs, ys = list(x), list(y)
    ax.grid(True, alpha=0.25)
    ax.scatter(xs, ys, s=26, alpha=0.75, color=color or '#3D6FB6')
    if trend and len(xs) > 1:
        np = _np()
        xa, ya = np.asarray(xs, float), np.asarray(ys, float)
        ok = ~(np.isnan(xa) | np.isnan(ya))
        if ok.sum() > 1:
            k, b = np.polyfit(xa[ok], ya[ok], 1)
            xx = np.linspace(xa[ok].min(), xa[ok].max(), 50)
            ax.plot(xx, k * xx + b, color='#D0583A', linewidth=1.6)
    ax.set_xlabel(_m_s(xlabel) if xlabel else (xn or ''))
    ax.set_ylabel(_m_s(ylabel) if ylabel else (yn or ''))
    _show_fig(fig)


def hist(data, *cols, bins=None, title=None, color=None, xlabel=None):
    """도수분포(히스토그램): 표 | hist 체중 · hist([…])"""
    if _is_df(data):
        if not cols:
            raise MalRunError('hist 에 열 이름을 주세요', '예: 표 | hist 체중')
        c = cols[0]
        if c not in data.columns:
            raise _nocol(str(c), data)
        vals, xn = data[c].dropna().tolist(), str(c)
    else:
        vals, xn = _vals(data), None
    plt, fig, ax = _new_fig(title)
    ax.hist(vals, bins=bins or 'auto', color=color or '#3D6FB6', edgecolor='white')
    ax.set_xlabel(_m_s(xlabel) if xlabel else (xn or ''))
    ax.set_ylabel('개수')
    _show_fig(fig)


def pie(data, *cols, title=None):
    """원그림: 표 | pie 성별(개수) · pie({가: 3, 나: 5})"""
    if _is_df(data):
        if not cols:
            raise MalRunError('pie 에 열 이름을 주세요', '예: 표 | pie 성별')
        c = cols[0]
        if c not in data.columns:
            raise _nocol(str(c), data)
        if len(cols) > 1:
            g = data.groupby(c)[cols[1]].sum()
        else:
            g = data[c].value_counts(dropna=False)
        labels, vals = [_m_s(v) for v in g.index], g.values.tolist()
    elif isinstance(data, dict):
        labels, vals = [_m_s(k) for k in data], list(data.values())
    else:
        counts = {}
        for v in data:
            counts[_m_s(v)] = counts.get(_m_s(v), 0) + 1
        labels, vals = list(counts), list(counts.values())
    plt, fig, ax = _new_fig(title, 6, 4.4)
    ax.grid(False)
    ax.pie(vals, labels=labels, autopct='%1.0f%%', startangle=90, counterclock=False,
           colors=['#3D6FB6', '#E0A030', '#5BA37A', '#D0583A', '#8A6FC0', '#4BA6B8', '#B5835A', '#9AA3AE'][:len(vals)] * 3)
    ax.axis('equal')
    _show_fig(fig)


def box(data, *cols, title=None):
    """상자그림: 표 | box 체중 · 표 | box 체중, 성별(묶음별)"""
    _want_df(data, 'box')
    if not cols:
        raise MalRunError('box 에 열 이름을 주세요', '예: 표 | box 체중, 성별')
    y = cols[0]
    plt, fig, ax = _new_fig(title)
    if len(cols) > 1:
        g = [(k, v[y].dropna().tolist()) for k, v in data.groupby(cols[1])]
        ax.boxplot([v for _, v in g], labels=[_m_s(k) for k, _ in g])
        ax.set_xlabel(str(cols[1]))
    else:
        ax.boxplot([data[y].dropna().tolist()], labels=[str(y)])
    ax.set_ylabel(str(y))
    _show_fig(fig)


def chart(kind, data, *cols, **kw):
    f = {'bar': bar, 'line': line, 'scatter': scatter, 'hist': hist, 'pie': pie, 'box': box}.get(kind)
    if f is None:
        raise MalRunError("그림 종류 '%s'는 없습니다" % kind, 'bar·line·scatter·hist·pie·box')
    return f(data, *cols, **kw)


def _m_bar(t, cols, **kw):
    return bar(t, *_flat_cols(cols), **kw)


def _m_line(t, cols, **kw):
    return line(t, *_flat_cols(cols), **kw)


def _m_scatter(t, cols, **kw):
    return scatter(t, *_flat_cols(cols), **kw)


def _m_hist(t, cols, **kw):
    return hist(t, *_flat_cols(cols), **kw)


def _m_pie(t, cols, **kw):
    return pie(t, *_flat_cols(cols), **kw)


def _m_box(t, cols, **kw):
    return box(t, *_flat_cols(cols), **kw)


# ── AI: 머신러닝(scikit-learn)
class Model:
    """learn(…) 이 만든 예측 모형."""

    def __init__(self, est, task, target, features, method, cols, fills, classes, score, score_name, n, extra):
        self.est, self.task, self.target, self.features = est, task, target, features
        self.method, self.cols, self.fills, self.classes = method, cols, fills, classes
        self.score, self.score_name, self.n, self.extra = score, score_name, n, extra

    def _X(self, data):
        pd = _pd()
        if isinstance(data, dict):
            data = pd.DataFrame([dict(data)])
        elif isinstance(data, (list, tuple)):
            data = pd.DataFrame(list(data))
        missing = [f for f in self.features if f not in data.columns]
        if missing:
            raise MalRunError('예측할 자료에 열이 빠졌습니다: %s' % ', '.join(map(str, missing)))
        return _prep_X(data[self.features], self.fills, self.cols)[0]

    def predict(self, data):
        return predict(data, self)

    def importance(self):
        """특징(열)마다 중요도"""
        pd = _pd()
        est = self.est
        if hasattr(est, 'feature_importances_'):
            w = list(est.feature_importances_)
        elif hasattr(est, 'coef_'):
            np = _np()
            c = np.abs(np.asarray(est.coef_))
            w = list(c.mean(axis=0) if c.ndim > 1 else c)
        else:
            raise MalRunError('이 모형은 중요도를 알려 주지 않습니다')
        agg = {}
        for col, v in zip(self.cols, w):
            base = col
            for f in self.features:
                if col == f or col.startswith(str(f) + '='):
                    base = f
                    break
            agg[base] = agg.get(base, 0) + float(v)
        tot = _builtin_sum(agg.values()) or 1
        items = sorted(agg.items(), key=lambda kv: -kv[1])
        return pd.DataFrame({'특징': [str(k) for k, _ in items], '중요도': [_round_scalar(v / tot, 3) for _, v in items]})

    def __str__(self):
        kind = '분류' if self.task == 'class' else '회귀(수치 예측)'
        s = '%s %s 모형 — 목표: %s, 특징 %d개(%s), 자료 %d줄' % (
            METHOD_NAMES.get(self.method, self.method), kind, self.target, len(self.features),
            ', '.join(map(str, self.features[:8])) + (' …' if len(self.features) > 8 else ''), self.n)
        if self.score is not None:
            s += '\n%s %s: %s' % (getattr(self, 'how', '') or '시험 자료로 잰', self.score_name,
                                 _m_s(_round_scalar(self.score, 3)))
            if self.extra:
                s += ' · ' + self.extra
        return s

    __repr__ = __str__


METHOD_NAMES = {'forest': '랜덤 포레스트', 'linear': '선형', 'tree': '결정 나무', 'boost': '그레이디언트 부스팅',
                'knn': '가까운 이웃(k-NN)', 'logistic': '로지스틱'}


def _prep_X(X, fills=None, cols=None):
    pd = _pd()
    X = X.copy()
    fit = fills is None
    if fit:
        fills = {}
    for c in X.columns:
        s = X[c]
        if pd.api.types.is_bool_dtype(s):
            X[c] = s.astype(int)
        elif pd.api.types.is_numeric_dtype(s):
            if fit:
                fills[c] = float(s.median()) if s.notna().any() else 0.0
            X[c] = s.fillna(fills.get(c, 0.0))
        else:
            X[c] = s.astype(str).where(s.notna(), '(빈값)')
    cat = [c for c in X.columns if not pd.api.types.is_numeric_dtype(X[c])]
    if cat:
        X = pd.get_dummies(X, columns=cat, prefix_sep='=', dtype=float)
    if cols is None:
        cols = [str(c) for c in X.columns]
    X.columns = [str(c) for c in X.columns]
    X = X.reindex(columns=cols, fill_value=0.0)
    return X, fills, cols


def learn(data, target, using=None, method='auto', test=0.2, seed=42):
    """예측 모형 배우기: model = learn(표, "승", using: ["체중", "나이"])  (method: forest·linear·tree·boost·knn)"""
    _want_df(data, 'learn')
    _need('sklearn', 'scikit-learn')
    pd = _pd()
    np = _np()
    if isinstance(target, (list, tuple)):
        target = target[0]
    if target not in data.columns:
        raise _nocol(str(target), data)
    if using is None:
        features = [c for c in data.columns if c != target]
    else:
        features = _flat_cols(using if isinstance(using, (list, tuple)) else [using])
    for f in features:
        if f not in data.columns:
            raise _nocol(str(f), data)
    d = data[features + [target]]
    d = d[d[target].notna()].reset_index(drop=True)
    if len(d) < 5:
        raise MalRunError('배울 자료가 너무 적습니다(%d줄)' % len(d), '적어도 수십 줄은 있어야 합니다')
    y = d[target]
    is_class = (not pd.api.types.is_numeric_dtype(y)) or pd.api.types.is_bool_dtype(y) or \
               (pd.api.types.is_integer_dtype(y) and y.nunique() <= 10)
    task = 'class' if is_class else 'reg'
    m = (method or 'auto').lower()
    if m == 'auto':
        m = 'forest'
    from sklearn import ensemble, linear_model, tree, neighbors
    makers = {
        ('forest', 'class'): lambda: ensemble.RandomForestClassifier(n_estimators=200, random_state=seed),
        ('forest', 'reg'): lambda: ensemble.RandomForestRegressor(n_estimators=200, random_state=seed),
        ('linear', 'class'): lambda: linear_model.LogisticRegression(max_iter=2000),
        ('logistic', 'class'): lambda: linear_model.LogisticRegression(max_iter=2000),
        ('linear', 'reg'): lambda: linear_model.LinearRegression(),
        ('tree', 'class'): lambda: tree.DecisionTreeClassifier(max_depth=5, random_state=seed),
        ('tree', 'reg'): lambda: tree.DecisionTreeRegressor(max_depth=5, random_state=seed),
        ('boost', 'class'): lambda: ensemble.GradientBoostingClassifier(random_state=seed),
        ('boost', 'reg'): lambda: ensemble.GradientBoostingRegressor(random_state=seed),
        ('knn', 'class'): lambda: neighbors.KNeighborsClassifier(),
        ('knn', 'reg'): lambda: neighbors.KNeighborsRegressor(),
    }
    if (m, task) not in makers:
        raise MalRunError("method '%s'는 없습니다" % method, 'forest·linear·tree·boost·knn 중에서')
    X, fills, cols = _prep_X(d[features])
    yv = y.astype(str) if (task == 'class' and not pd.api.types.is_numeric_dtype(y)) else y
    score, score_name, extra, how = None, None, '', ''
    if test and len(d) >= 20:
        from sklearn import model_selection
        if len(d) < 500:
            # 자료가 적으면 한 번 나눠 재는 값이 들쭉날쭉 → 5겹 교차검증(모든 줄이 한 번씩 시험 자료)
            mincls = int(yv.value_counts().min()) if task == 'class' else 0
            if task == 'class' and mincls >= 5:
                cv = model_selection.StratifiedKFold(5, shuffle=True, random_state=seed)
            else:
                cv = model_selection.KFold(5, shuffle=True, random_state=seed)
            yt = np.asarray(yv)
            pr = model_selection.cross_val_predict(makers[(m, task)](), X, yv, cv=cv)
            how = '5겹 교차검증으로 잰'
        else:
            strat = yv if task == 'class' and yv.value_counts().min() >= 2 else None
            Xtr, Xte, ytr, yte = model_selection.train_test_split(X, yv, test_size=test, random_state=seed,
                                                                  stratify=strat)
            est = makers[(m, task)]()
            est.fit(Xtr, ytr)
            yt, pr = np.asarray(yte), est.predict(Xte)
            how = '시험 자료(%d%%)로 잰' % int(test * 100)
        if task == 'class':
            score = float((pr == yt).mean())
            score_name = '정확도'
        else:
            from sklearn.metrics import r2_score, mean_absolute_error
            score = float(r2_score(yt, pr))
            score_name = '설명력(R²)'
            extra = '평균 오차 %s' % _m_s(_round_scalar(float(mean_absolute_error(yt, pr)), 3))
    est = makers[(m, task)]()
    est.fit(X, yv)
    classes = list(getattr(est, 'classes_', [])) if task == 'class' else None
    mdl = Model(est, task, target, features, m, cols, fills, classes, score, score_name, len(d), extra)
    mdl.how = how
    return mdl


def predict(data, model=None):
    """예측: 표 | predict 모형 → '예측' 열이 붙은 표 · predict(모형, 묶음) → 값 하나"""
    if isinstance(data, Model) and model is not None:
        data, model = model, data
    if not isinstance(model, Model):
        raise MalRunError('predict 에는 learn 으로 만든 모형이 필요합니다', '예: 새말 | predict 모형')
    pd = _pd()
    if isinstance(data, dict):
        X = model._X(data)
        v = model.est.predict(X)[0]
        return v.item() if hasattr(v, 'item') else v
    if isinstance(data, (list, tuple)) and data and isinstance(data[0], dict):
        X = model._X(data)
        return [v.item() if hasattr(v, 'item') else v for v in model.est.predict(X)]
    _want_df(data, 'predict')
    X = model._X(data)
    out = data.copy()
    out['예측'] = model.est.predict(X)
    if model.task == 'class' and hasattr(model.est, 'predict_proba'):
        out['확률'] = [_round_scalar(float(p), 3) for p in model.est.predict_proba(X).max(axis=1)]
    return out


def accuracy(data, target, predicted='예측'):
    """맞힌 비율: 시험표 | predict 모형 | accuracy "승" """
    _want_df(data, 'accuracy')
    return float((data[target] == data[predicted]).mean())


def cluster(data, k=3, using=None, seed=42):
    """비슷한 것끼리 k개 무리로(k-평균): 표 | cluster 3 → '무리' 열"""
    _want_df(data, 'cluster')
    _need('sklearn', 'scikit-learn')
    from sklearn.cluster import KMeans
    from sklearn.preprocessing import StandardScaler
    if isinstance(k, (list, tuple)):
        k = k[0]
    feats = _flat_cols(using if isinstance(using, (list, tuple)) else [using]) if using is not None else \
        [c for c in data.columns if _is_num_dtype(data[c])]
    if not feats:
        raise MalRunError('무리 짓기에 쓸 숫자 열이 없습니다', 'using: [열1, 열2] 로 고르세요')
    X, _, _ = _prep_X(data[feats])
    Xs = StandardScaler().fit_transform(X)
    lab = KMeans(n_clusters=int(k), n_init=10, random_state=seed).fit_predict(Xs)
    out = data.copy()
    out['무리'] = [int(v) + 1 for v in lab]
    return out


def _m_learn(t, cols, **kw):
    cols = _flat_cols(cols)
    if not cols:
        raise MalRunError('learn 에 맞힐 열(목표)을 주세요', '예: 표 | learn 승, using: [체중, 나이]')
    return learn(t, cols[0], **kw)


def _m_cluster(t, cols, **kw):
    cols = _flat_cols(cols)
    return cluster(t, cols[0] if cols else kw.pop('k', 3), **kw)


# ── AI: Claude
AI_URL = 'https://api.anthropic.com/v1/messages'
AI_VERSION = '2026-10-21'


def set_ai_key(key):
    """Claude API 열쇠 정하기(코드에 열쇠를 적어 두지 않는 것이 안전합니다)"""
    _CFG['ai_key'] = _m_s(key).strip() or None


def set_ai_model(name):
    _CFG['ai_model'] = _m_s(name)


def _http(method, url, headers, body):
    if _HTTP is not None:
        r = _HTTP(method, url, json.dumps(headers), body if body is not None else '')
        try:
            status, txt = r[0], r[1]
        except Exception:
            status, txt = r.get('status'), r.get('text')
        return int(status), str(txt)
    import urllib.request
    import urllib.error
    data = body.encode('utf-8') if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=180) as res:
            raw = res.read()
            cs = res.headers.get_content_charset() or 'utf-8'
            return res.status, raw.decode(cs, 'replace')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')
    except urllib.error.URLError as e:
        raise MalRunError('인터넷에 연결하지 못했습니다: %s' % e.reason)


def _data_text(x):
    if _is_df(x):
        part = x.head(300)
        s = part.to_csv(index=False)
        if len(x) > 300:
            s += '\n(… 모두 %d줄 중 처음 300줄)' % len(x)
        return s
    if isinstance(x, (list, tuple, dict)):
        return json.dumps(_plain(x), ensure_ascii=False, default=str)[:60000]
    return _m_s(x)


def ai(*args, system=None, model=None, max_tokens=4096):
    """Claude 에게 묻기: answer = ai("요약해 줘", 글) · 표 | ai "어떤 말이 단거리에 맞을까?" """
    key = _CFG.get('ai_key') or os.environ.get('ANTHROPIC_API_KEY')
    if not key:
        raise MalRunError('AI 를 쓰려면 Claude API 열쇠가 필요합니다',
                          '브라우저: 편집기 ⚙ 설정에 열쇠 넣기 · PC: 환경 변수 ANTHROPIC_API_KEY 또는 set_ai_key("…")')
    texts, datas = [], []
    for a in args:
        (texts if isinstance(a, str) else datas).append(a)
    if not texts and not datas:
        raise MalRunError('물어볼 글을 주세요', '예: ai("한 줄로 요약해 줘", 글)')
    prompt = '\n\n'.join(texts)
    for dpart in datas:
        prompt += '\n\n<data>\n' + _data_text(dpart) + '\n</data>'
    body = {'model': model or _CFG['ai_model'], 'max_tokens': int(max_tokens),
            'messages': [{'role': 'user', 'content': prompt}]}
    if system:
        body['system'] = _m_s(system)
    headers = {'x-api-key': key, 'anthropic-version': AI_VERSION, 'content-type': 'application/json'}
    if _CFG['browser']:
        headers['anthropic-dangerous-direct-browser-access'] = 'true'
    status, txt = _http('POST', AI_URL, headers, json.dumps(body, ensure_ascii=False))
    try:
        res = json.loads(txt)
    except ValueError:
        raise MalRunError('AI 응답을 읽지 못했습니다(%d)' % status, txt[:200])
    if status >= 400 or res.get('type') == 'error':
        err = (res.get('error') or {})
        msg = err.get('message') or txt[:200]
        kind = err.get('type', '')
        hint = {'authentication_error': 'API 열쇠가 맞는지 확인하세요', 'permission_error': '이 열쇠로는 쓸 수 없는 모델입니다',
                'rate_limit_error': '너무 자주 불렀습니다. 잠시 뒤 다시', 'overloaded_error': 'AI 가 바쁩니다. 잠시 뒤 다시',
                'not_found_error': 'model 이름을 확인하세요(예: claude-sonnet-5-5)'}.get(kind)
        raise MalRunError('AI 오류(%d): %s' % (status, msg), hint)
    out = ''.join(b.get('text', '') for b in res.get('content', []) if b.get('type') == 'text')
    if res.get('stop_reason') == 'max_tokens':
        out += '\n(… 길이 한도에서 끊겼습니다: max_tokens 를 늘리세요)'
    return out


def _m_error(e):
    """catch err 의 err: 한국어 설명(show err)과 .kind(종류)."""
    msg, hint = explain(e)
    return MalCaught(msg, hint, type(e).__name__, e)


class MalCaught:
    def __init__(self, message, hint, kind, original):
        self.message, self.hint, self.kind, self.original = message, hint, kind, original

    def __str__(self):
        return self.message

    __repr__ = __str__

    def __contains__(self, part):
        return part in self.message


# 프로그램에서 보이는 이름들(밑줄로 시작하지 않는 것 + _m_ 도우미)
_RUNTIME_NAMES = None


def runtime_env():
    """새 실행 환경(전역 이름 사전)."""
    global _RUNTIME_NAMES
    g = globals()
    if _RUNTIME_NAMES is None:
        skip = {'sys', 'os', 're', 'io', 'math', 'json', 'types', 'difflib', 'traceback', 'unicodedata',
                'MalSyntaxError', 'MalNeedPackage', 'Tok', 'N', 'Parser', 'Gen', 'Compiled', 'lex', 'describe_tok', 'main',
                'compile_mal', 'to_python', 'runtime_env', 'run', 'explain', 'pystr', 'fstr_lit', 'pyname',
                'KEYWORDS', 'CONT_OPS', 'CONT_WORDS', 'OPS', 'CLOSE', 'NUM_RE', 'NAME_RE', 'VERBS', 'BLOCK_WORDS',
                'CMP_OPS', 'PY_ONLY_KW', 'PKG_OF', 'MODULE_PKG', 'TEXT_EXT', 'METHOD_NAMES', 'AI_URL', 'AI_VERSION',
                'repl', 'run_file', 'format_error', 'check', 'compile_checked', 'read_source', 'CHEAT', 'USAGE',
                'RunError'}
        _RUNTIME_NAMES = [k for k in g if (not k.startswith('_') or k.startswith('_m_')) and k not in skip
                          and not isinstance(g[k], types.ModuleType)]
    env = {'__name__': '__mal__', '__builtins__': __builtins__}
    for k in _RUNTIME_NAMES:
        env[k] = g[k]
    return env


# ═══════════════════════════════════════════════════════════════
# 6. 실행·오류 설명
# ═══════════════════════════════════════════════════════════════

def _tname(t):
    return {'str': '글자', 'int': '정수', 'float': '소수', 'list': '목록', 'dict': '묶음', '_m_Rec': '묶음',
            'NoneType': 'none', 'bool': '참거짓', 'tuple': '목록(튜플)', 'DataFrame': '표', 'Series': '열',
            'function': '함수', 'range': '범위'}.get(t, t)


def explain(exc, env=None):
    """예외 → (한국어 설명, 도움말)."""
    if isinstance(exc, (MalRunError, MalSyntaxError)):
        return exc.msg, exc.hint
    t = type(exc).__name__
    s = str(exc)
    if isinstance(exc, UnboundLocalError):
        m = re.search(r"'(.+?)'", s)
        nm = m.group(1) if m else '?'
        return ("함수 안에서 '%s'에 값을 넣기 전에 썼습니다" % nm,
                "바깥(프로그램 위쪽)의 '%s'를 함수 안에서 바꾸려면 함수 첫 줄에 global %s 를 쓰세요" % (nm, nm))
    if isinstance(exc, NameError):
        m = re.search(r"name '(.+?)' is not defined", s)
        nm = m.group(1) if m else s
        hint = None
        if env is not None:
            cands = [k for k in env if not k.startswith('_')]
            near = difflib.get_close_matches(nm, cands, 3, 0.6)
            if near:
                hint = '혹시 %s?' % ', '.join("'%s'" % x for x in near)
        if hint is None:
            hint = '철자를 확인하거나, 먼저 값을 넣으세요(%s = …)' % nm
            if nm in ('print',):
                hint = 'Mal 에서는 show 를 씁니다'
            elif nm in ('elif', 'elseif'):
                hint = "Mal 에서는 'else if' 를 씁니다"
            elif nm in ('it',):
                hint = "it 는 목록 흐름(| where it > 3) 안에서만 씁니다"
        return "'%s'라는 이름이 없습니다" % nm, hint
    if isinstance(exc, ZeroDivisionError):
        return '0으로 나눌 수 없습니다', '나누는 수가 0이 아닌지 if 로 먼저 확인하세요'
    if isinstance(exc, RecursionError):
        return '함수가 자기 자신을 너무 많이 불렀습니다', '끝나는 조건(return)을 확인하세요'
    if isinstance(exc, KeyboardInterrupt):
        return '멈췄습니다', None
    if isinstance(exc, MemoryError):
        return '메모리가 모자랍니다', '자료를 나눠서 처리해 보세요'
    if isinstance(exc, ModuleNotFoundError):
        m = re.search(r"No module named '(.+?)'", s)
        nm = (m.group(1) if m else s).split('.')[0]
        pipn = MODULE_PKG.get(nm, nm)
        return "'%s' 라이브러리가 없습니다" % nm, 'PC: 명령 창에서 pip install %s' % pipn
    if isinstance(exc, FileNotFoundError):
        return '파일이 없습니다: %s' % (exc.filename or s), '지금 폴더: %s' % os.getcwd()
    if isinstance(exc, PermissionError):
        return '파일을 읽거나 쓸 수 없습니다: %s' % (exc.filename or s), '엑셀에서 열려 있는 파일이면 닫고 다시 해 보세요'
    if isinstance(exc, IsADirectoryError):
        return '파일이 아니라 폴더입니다: %s' % (exc.filename or s), None
    if isinstance(exc, IndexError):
        return '목록의 범위를 벗어난 번호입니다', '번호는 0부터 셉니다(첫째 [0], 마지막 [-1]). 개수는 size(목록)'
    if isinstance(exc, KeyError):
        k = s.strip("'\"")
        return "'%s' 항목이 없습니다" % k, '묶음의 이름(열 이름)을 확인하세요'
    if isinstance(exc, AttributeError):
        m = re.search(r"'(.+?)' object has no attribute '(.+?)'", s)
        if m:
            tn, at = m.group(1), m.group(2)
            if tn == 'DataFrame':
                return "표에 '%s' 열이 없습니다" % at, '열 이름은 columns(표) 로 볼 수 있습니다'
            if tn == 'NoneType':
                return "none 값에는 '%s'가 없습니다" % at, '함수가 값을 돌려주는지(return) 확인하세요'
            return "%s에는 '%s'가 없습니다" % (_tname(tn), at), '철자를 확인하세요'
        return '없는 이름을 썼습니다: %s' % s, None
    if isinstance(exc, ValueError):
        if 'truth value' in s and ('Series' in s or 'array' in s):
            return '조건이 참·거짓 하나가 아니라 열 전체(여러 값)입니다', '표에서는 | where 조건, 열마다 고를 때는 when(조건, 값1, 값2)'
        m = re.search(r"invalid literal for int\(\) with base 10: (.+)", s)
        if m:
            return '%s를 정수로 바꿀 수 없습니다' % m.group(1), '숫자로 바꿀 때는 number(x)'
        m = re.search(r"could not convert string to float: (.+)", s)
        if m:
            return '%s를 숫자로 바꿀 수 없습니다' % m.group(1), '숫자로 바꿀 때는 number(x)'
        if 'math domain error' in s:
            return '수학 함수에 쓸 수 없는 값입니다(예: 음수의 제곱근)', None
        return '값이 알맞지 않습니다: %s' % s, None
    if isinstance(exc, TypeError):
        if re.search(r'can only concatenate str|unsupported operand type\(s\) for \+: .(int|float|str). and .(int|float|str).', s):
            return '글자와 숫자를 + 로 이을 수 없습니다', '글자 안에 {x} 로 넣거나, text(x)·number(x) 로 바꾸세요'
        m = re.search(r"unsupported operand type\(s\) for (.+?): '(.+?)' and '(.+?)'", s)
        if m:
            return "%s 와 %s 에는 %s 를 쓸 수 없습니다" % (_tname(m.group(2)), _tname(m.group(3)), m.group(1)), \
                   '글자로 된 숫자라면 number(x) 로 바꾸세요'
        m = re.search(r"'(.+?)' not supported between instances of '(.+?)' and '(.+?)'", s)
        if m:
            return "%s 와 %s 는 크기를 비교할 수 없습니다" % (_tname(m.group(2)), _tname(m.group(3))), '숫자끼리, 글자끼리 비교하세요'
        m = re.search(r"'(.+?)' object is not callable", s)
        if m:
            return "%s는 함수가 아니라 부를 수 없습니다" % _tname(m.group(1)), '이름 뒤에 ( )를 붙였는지, 같은 이름의 변수가 함수를 덮었는지 보세요'
        m = re.search(r"(\w+)\(\) missing (\d+) required positional argument[s]?: (.+)", s)
        if m:
            return "함수 %s 에 값이 빠졌습니다: %s" % (m.group(1), m.group(3)), None
        m = re.search(r"(\w+)\(\) takes (\d+) positional arguments? but (\d+) (?:were|was) given", s)
        if m:
            return "함수 %s 에 값을 %s개 주었는데 %s개만 받습니다" % (m.group(1), m.group(3), m.group(2)), None
        m = re.search(r"(\w+)\(\) got an unexpected keyword argument '(.+?)'", s)
        if m:
            return "함수 %s 에는 '%s' 라는 이름의 값이 없습니다" % (m.group(1), m.group(2)), None
        m = re.search(r"object of type '(.+?)' has no len\(\)", s)
        if m:
            return "%s에는 길이가 없습니다" % _tname(m.group(1)), None
        m = re.search(r"'(.+?)' object is not subscriptable", s)
        if m:
            tn = m.group(1)
            hint = '함수가 값을 돌려주는지(return) 확인하세요' if tn == 'NoneType' else None
            return "%s에서는 [ ]로 꺼낼 수 없습니다" % _tname(tn), hint
        m = re.search(r"'(.+?)' object is not iterable", s)
        if m:
            return "%s는 하나씩 꺼내 반복할 수 없습니다" % _tname(m.group(1)), '숫자만큼 반복은 repeat n times'
        m = re.search(r"'(.+?)' object does not support item assignment", s)
        if m:
            return "%s의 한 칸은 바꿀 수 없습니다" % _tname(m.group(1)), '글자는 replace(…)로 새 글자를 만드세요'
        return '값의 종류가 맞지 않습니다: %s' % s, None
    if isinstance(exc, OverflowError):
        return '수가 너무 큽니다', None
    if isinstance(exc, UnicodeError):
        return '글자 인코딩을 처리하지 못했습니다', None
    if isinstance(exc, StopIteration):
        return '더 꺼낼 값이 없습니다', None
    if isinstance(exc, AssertionError):
        return '확인(assert)이 맞지 않습니다' + ((': ' + s) if s else ''), None
    return '%s: %s' % (t, s), None


class RunError:
    """실행 결과의 오류: 줄(1부터, 없으면 None), 칸, 설명, 도움말, 종류, 함수 부르기 줄들."""

    def __init__(self, msg, hint=None, line=None, col=None, kind='run', calls=None):
        self.msg, self.hint, self.line, self.col, self.kind = msg, hint, line, col, kind
        self.calls = calls or []

    def as_dict(self):
        return {'msg': self.msg, 'hint': self.hint, 'line': self.line, 'col': self.col, 'kind': self.kind,
                'calls': self.calls}


def _err_where(exc, linemap):
    frames = traceback.extract_tb(exc.__traceback__)
    mal = [f for f in frames if f.filename == '<mal>']
    if not mal:
        return None, []
    def mline(f):
        i = (f.lineno or 1) - 1
        return linemap[i] if 0 <= i < len(linemap) else None
    # (부른 함수 이름, 부른 줄) — 안쪽부터. 표 단계 안의 lambda 같은 이름 없는 함수는 건너뜀
    calls = []
    for caller, callee in zip(mal[:-1], mal[1:]):
        if callee.name.startswith('<'):
            continue
        ln = mline(caller)
        if ln:
            calls.append((callee.name, ln))
    calls.reverse()
    return mline(mal[-1]), calls


def format_error(src, err):
    """PC 화면에 보일 오류 글."""
    lines = src.split('\n')
    head = '오류' if err.kind == 'run' else '문법 오류'
    out = []
    if err.line:
        out.append('%s (%d번째 줄): %s' % (head, err.line, err.msg))
        if 0 < err.line <= len(lines):
            code = lines[err.line - 1].rstrip()
            out.append('  %4d | %s' % (err.line, code))
            if err.col and err.kind == 'syntax':
                pre = code[:max(0, err.col - 1)]
                out.append('       | ' + ' ' * _cw(pre.expandtabs(4)) + '^')
    else:
        out.append('%s: %s' % (head, err.msg))
    if err.hint:
        out.append('  → ' + err.hint)
    if err.calls:
        out.append('  (부른 곳: %s)' % ' ← '.join('%s 는 %s번째 줄' % (n, l) for n, l in err.calls if l))
    return '\n'.join(out)


def compile_checked(src, repl=False):
    try:
        return compile_mal(src, repl=repl), None
    except MalSyntaxError as e:
        return None, RunError(e.msg, e.hint, e.line, e.col, 'syntax')
    except RecursionError:
        return None, RunError('식이 너무 깊게 겹쳤습니다', '괄호를 줄이거나 나눠 쓰세요', None, None, 'syntax')


def run(src, env=None, repl=False):
    """Mal 소스를 실행. 돌려주는 값: (오류 RunError 또는 None, Compiled 또는 None, env)"""
    c, err = compile_checked(src, repl)
    if err:
        return err, None, env
    if env is None:
        env = runtime_env()
    code = compile(c.py, '<mal>', 'exec')
    import warnings
    try:
        with warnings.catch_warnings():
            # 라이브러리 안쪽의 '앞으로 바뀜' 경고는 Mal 사용자가 고칠 수 없어 숨긴다
            for cat in (FutureWarning, DeprecationWarning, PendingDeprecationWarning):
                warnings.filterwarnings('ignore', category=cat)
            warnings.filterwarnings('ignore', message='.*JsProxy.*')
            exec(code, env)
    except SystemExit:
        pass
    except MalNeedPackage as exc:
        return RunError(exc.pkg, None, None, None, 'need'), c, env
    except BaseException as exc:  # noqa — 사용자 프로그램의 모든 오류를 한국어로
        msg, hint = explain(exc, env)
        line, calls = _err_where(exc, c.linemap)
        return RunError(msg, hint, line, None, 'run', calls), c, env
    return None, c, env


def check(src):
    """문법만 검사: 오류(RunError) 또는 None"""
    _, err = compile_checked(src)
    return err


# ── 도움말
CHEAT = """Mal 한눈에 보기
  show "안녕"                      보여 주기 (값 여러 개: show a, b)
  name = ask("이름은?")            물어보기 (숫자면 숫자로)
  x = 10 · x += 1                  값 넣기
  "이름: {name}, 나이: {age}"      글자 안에 값 넣기
  if x > 5 … else if … else … end  조건 (같다 ==, 다르다 !=, is)
  repeat 3 times … end             횟수만큼
  repeat i = 1 to 10 … end         i 를 1부터 10까지 (step 2)
  repeat x in 목록 … end           하나씩
  repeat while 조건 … end          조건 동안 (stop 멈춤, skip 다음으로)
  fun add(a, b) … return a + b … end   함수 (한 줄: fun sq(x) = x * x)
  nums = [3, 1, 2] · h = {name: "번개", age: 3} → h.name
  try … catch err … end            오류 받기
  표 = read "자료.csv"             파일 읽기 (.csv .xlsx .json .txt)
  표 | where 체중 > 500 | sort 체중 desc | select 마명, 체중 | top 10
  표 | add 비율 = 승 / 출주 · | group 성별 | summarize 평균 = mean(체중)
  표 | count 성별 · | bar 성별 · | scatter 체중, 레이팅 · | hist 체중
  save(표, "결과.xlsx") · files("*.csv") · copy · move · rename_file
  모형 = 표 | learn 승, using: [체중, 나이] · 새표 | predict 모형
  답 = ai("요약해 줘", 글)          Claude 에게 묻기 (API 열쇠 필요)
  use math · use pandas as pd      파이썬 라이브러리 쓰기
  help(read)                        함수 설명"""


_DOC_KO = {
    # 수·통계
    'round': '반올림(사사오입): round(2.5) → 3 · round(3.14159, 2) → 3.14',
    'sum': '합: sum([1, 2, 3]) → 6 · sum(표.승)',
    'mean': '평균: mean([1, 2, 3]) → 2 · mean(표.체중)',
    'average': '평균(= mean)',
    'median': '가운데 값: median([1, 5, 2]) → 2',
    'mode': '가장 많이 나온 값: mode(["가", "나", "가"]) → "가"',
    'var': '분산(표본)',
    'min': '가장 작은 값: min([3, 1, 2]) → 1 · min(3, 1)',
    'max': '가장 큰 값: max([3, 1, 2]) → 3',
    'sqrt': '제곱근: sqrt(16) → 4', 'floor': '내림: floor(2.7) → 2', 'ceil': '올림: ceil(2.1) → 3',
    'exp': '지수 함수 e^x', 'log': '로그: log(x) 자연로그 · log(x, 10)', 'log10': '상용로그',
    'sin': '사인(라디안)', 'cos': '코사인(라디안)', 'tan': '탄젠트(라디안)',
    'percent': '백분율: percent(3, 8) → 37.5 (소수 자리: percent(3, 8, 0) → 38)',
    'random': '무작위 수: random() 0~1 · random(1, 6) 1~6 정수 · random(["가", "나"]) 하나 고르기',
    'choice': '목록에서 하나 무작위로: choice(["가위", "바위", "보"])',
    'sample': '목록에서 n개 무작위로(겹치지 않게): sample(목록, 3)',
    'shuffle': '목록 순서 섞기(제자리): shuffle(목록)',
    'seed': '무작위 시작값 고정(매번 같은 결과): seed(42)',
    # 목록·글자
    'size': '개수·길이: size([1, 2]) → 2 · size("가나다") → 3 · size(표) → 줄 수',
    'length': '개수·길이(= size)',
    'first': '첫째: first([5, 6]) → 5 · first(목록, 3) 앞 3개 · first(표) 첫 줄',
    'last': '마지막: last([5, 6]) → 6 · last(목록, 3)',
    'reverse': '거꾸로: reverse([1, 2, 3]) → [3, 2, 1] · reverse("가나다")',
    'unique': '겹치지 않게: unique([1, 1, 2]) → [1, 2]',
    'flatten': '목록 속 목록을 펼치기: flatten([[1, 2], [3]]) → [1, 2, 3]',
    'contains': '들어 있는가: contains("말산업", "산업") → true (연산자로: "말산업" contains "산업")',
    'starts_with': '…로 시작하는가: starts_with("2026-12", "2026") → true',
    'ends_with': '…로 끝나는가: ends_with("자료.csv", ".csv") → true',
    'upper': '영문 대문자로: upper("mal") → "MAL"', 'lower': '영문 소문자로',
    'trim': '앞뒤 빈칸 없애기: trim("  가  ") → "가"',
    'replace': '바꾸기: replace("2026-12-03", "-", ".") → "2026.12.03"',
    'split': '나누기: split("가,나", ",") → ["가", "나"] · split(표, 0.8) → 배울 표, 시험 표',
    'left': '왼쪽에서 n글자: left("가나다", 2) → "가나"', 'right': '오른쪽에서 n글자: right("가나다", 2) → "나다"',
    'pad': '자리 맞추기: pad(7, 3, "0", right_align: true) → "007"',
    'boolean': '참거짓으로: boolean("예") → true',
    'record': '묶음 만들기: record(name: "번개", age: 3) (= {name: "번개", age: 3})',
    # 날짜
    'today': '오늘 날짜: today()', 'now': '지금 날짜와 시각: now()',
    'year': '연도: year(today())', 'month': '월: month(today())', 'day': '일: day(today())',
    'days': '날 수(날짜에 더하기): today() + days(7)', 'hours': '시간(더하기): now() + hours(3)',
    'minutes': '분(더하기): now() + minutes(30)',
    'days_between': '두 날짜 사이 날 수: days_between(date(2026, 1, 1), today())',
    'date_text': '날짜를 글자로: date_text(today()) → "2026-12-03" · date_text(d, "%Y년 %m월 %d일")',
    # 파일
    'exists': '파일·폴더가 있는가: exists("자료.csv")',
    'is_folder': '폴더인가: is_folder("자료")',
    'make_folder': '폴더 만들기(안쪽 폴더까지): make_folder("결과/12월")',
    'folders': '폴더 목록: folders(".")',
    'copy': '파일 복사: copy("자료.csv", "백업/자료.csv")',
    'move': '파일 옮기기: move("자료.csv", "보관/자료.csv")',
    'name_of': '파일 이름: name_of("자료/판매.csv") → "판매.csv"',
    'stem_of': '확장자 뺀 이름: stem_of("자료/판매.csv") → "판매"',
    'ext_of': '확장자: ext_of("판매.csv") → ".csv"',
    'folder_of': '들어 있는 폴더: folder_of("자료/판매.csv") → "자료"',
    'size_of': '파일 크기(바이트): size_of("자료.csv")',
    'modified': '고친 때(날짜·시각): modified("자료.csv")',
    'path': '경로 잇기: path("자료", "12월", "판매.csv") → "자료/12월/판매.csv"',
    # 표
    'columns': '열 이름 목록: columns(표)', 'nrow': '줄 수: nrow(표)', 'ncol': '열 수: ncol(표)',
    'chart': '그림 종류를 글자로: chart("bar", 표, "성별")',
    'set_ai_model': 'AI 모델 바꾸기: set_ai_model("claude-opus-5-5")',
}


def _doc_of(name, obj=None):
    if name in _DOC_KO:
        return _DOC_KO[name]
    return (getattr(obj, '__doc__', None) or '').strip() if obj is not None else ''


def help(x=None):  # noqa: A001
    """도움말: help() · help(read)"""
    if x is None:
        _emit_text(CHEAT)
        return
    name = getattr(x, '__name__', _m_s(x))
    doc = _DOC_KO.get(name) if callable(x) and globals().get(name) is x else None
    doc = doc or getattr(x, '__doc__', None)
    if callable(x) and (getattr(x, '__module__', None) == __name__ or name in _DOC_KO) and doc:
        import inspect
        try:
            sig = str(inspect.signature(x))
        except (TypeError, ValueError):
            sig = '(…)'
        _emit_text('%s%s\n  %s' % (name, sig, doc.strip()))
        return
    if doc:
        lines = doc.strip().split('\n')
        _emit_text('%s\n%s' % (name, '\n'.join(lines[:25]) + ('\n…' if len(lines) > 25 else '')))
    else:
        _emit_text('%s: 설명이 없습니다(%s)' % (name, type_of(x)))


# ═══════════════════════════════════════════════════════════════
# 7. 명령줄(PC)
# ═══════════════════════════════════════════════════════════════

USAGE = """Mal %s — 쉬운 문법, 파이썬의 힘

  python mal.py 프로그램.mal         실행 (파일이 있는 폴더에서)
  python mal.py                      대화형(한 줄씩 실행)
  python mal.py --py 프로그램.mal    바뀐 파이썬 코드 보기
  python mal.py --check 프로그램.mal 문법만 검사
  python mal.py -e "show 1 + 2"      한 줄 실행
  python mal.py --version            판 보기

표·그림·머신러닝에는 pip install pandas openpyxl matplotlib scikit-learn
""" % MAL_VERSION


def read_source(path):
    with open(path, 'rb') as f:
        raw = f.read()
    for enc in ('utf-8-sig', 'cp949'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode('utf-8', 'replace')


def _console_utf8():
    for st in (sys.stdout, sys.stderr):
        try:
            st.reconfigure(encoding='utf-8', errors='replace')
        except Exception:
            pass
    if sys.platform.startswith('win'):
        try:
            import ctypes
            ctypes.windll.kernel32.SetConsoleOutputCP(65001)
            ctypes.windll.kernel32.SetConsoleCP(65001)
        except Exception:
            pass


def _wait_figs():
    """PC: 열린 그림 창이 있으면 닫을 때까지 기다림"""
    plt = sys.modules.get('matplotlib.pyplot')
    if plt is None or not plt.get_fignums() or plt.get_backend().lower() == 'agg':
        return
    print('(그림 창을 모두 닫으면 끝납니다)')
    try:
        plt.show()
    except KeyboardInterrupt:
        pass


def run_file(path, argv=None):
    src = read_source(path)
    folder = os.path.dirname(os.path.abspath(path))
    old = os.getcwd()
    os.chdir(folder)
    env = runtime_env()
    env['args'] = list(argv or [])
    try:
        err, c, env = run(src, env)
        if err:
            print(format_error(src, err), file=sys.stderr)
        _wait_figs()
    finally:
        os.chdir(old)
    return 1 if err else 0


def repl():
    print('Mal %s — 쉬운 문법, 파이썬의 힘. 도움말: help() · 끝내기: quit' % MAL_VERSION)
    env = runtime_env()
    buf = []
    last_py = ''
    while True:
        try:
            line = input('...> ' if buf else 'mal> ')
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not buf and line.strip() in ('quit', 'exit', 'quit()', 'exit()'):
            break
        if not buf and line.strip() == ':py':
            print(last_py or '(아직 없음)')
            continue
        buf.append(line)
        src = '\n'.join(buf)
        c, err = compile_checked(src, repl=True)
        if err and err.kind == 'syntax' and ("닫는 'end'가 없습니다" in err.msg or '닫히지 않았습니다' in err.msg) \
                and line.strip() != '':
            continue
        buf = []
        if err:
            print(format_error(src, err))
            continue
        last_py = c.py
        err, _, env = run(src, env, repl=True)
        if err:
            print(format_error(src, err))


def main(argv=None):
    _console_utf8()
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        repl()
        return 0
    a = args[0]
    if a in ('-h', '--help', '/?'):
        print(USAGE)
        return 0
    if a in ('-v', '--version'):
        print('Mal', MAL_VERSION)
        return 0
    if a == '-e':
        src = ' '.join(args[1:])
        err, _, _ = run(src)
        if err:
            print(format_error(src, err), file=sys.stderr)
            return 1
        return 0
    if a in ('--py', '--python', '--check'):
        if len(args) < 2:
            print(USAGE)
            return 2
        src = read_source(args[1])
        c, err = compile_checked(src)
        if err:
            print(format_error(src, err), file=sys.stderr)
            return 1
        if a == '--check':
            print('문법 이상 없음: %s' % args[1])
        else:
            print(to_python(src))
        return 0
    if not os.path.exists(a):
        print('파일이 없습니다: %s' % a, file=sys.stderr)
        return 2
    return run_file(a, args[1:])


if __name__ == '__main__':
    sys.exit(main())

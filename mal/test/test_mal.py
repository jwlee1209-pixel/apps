# Mal 언어 시험 (PC 파이썬) — python -m pytest apps/mal/test -q
import io
import json
import os
import subprocess
import sys
from contextlib import redirect_stdout

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'lang'))
os.environ.setdefault('MPLBACKEND', 'Agg')

import mal  # noqa: E402

EXAMPLES = os.path.join(ROOT, 'examples')
MAL_PY = os.path.join(ROOT, 'lang', 'mal.py')


@pytest.fixture(autouse=True)
def _reset():
    mal._OUT = None
    mal._INPUT = None
    mal._HTTP = None
    mal._CFG['ai_key'] = None
    mal._CFG['browser'] = False
    yield
    mal._OUT = None
    mal._INPUT = None
    mal._HTTP = None


def run(src, inputs=None):
    """(화면 글, 오류) — 오류가 있으면 RunError"""
    if inputs is not None:
        it = iter(inputs)
        mal._INPUT = lambda prompt: next(it, None)
    buf = io.StringIO()
    with redirect_stdout(buf):
        err, _, env = mal.run(src)
    return buf.getvalue(), err


def ok(src, inputs=None):
    out, err = run(src, inputs)
    assert err is None, mal.format_error(src, err)
    return out


def lines(src, inputs=None):
    return ok(src, inputs).rstrip('\n').split('\n')


def syntax_err(src):
    err = mal.check(src)
    assert err is not None, '문법 오류가 나야 하는데 통과했습니다'
    assert err.kind == 'syntax'
    return err


def run_err(src):
    out, err = run(src)
    assert err is not None, '실행 오류가 나야 하는데 통과했습니다:\n' + out
    return err


# ── 기본 문법 ───────────────────────────────────────────────

def test_show_and_interpolation():
    assert lines('name = "번개"\nage = 3\nshow "{name}는 {age}살"') == ['번개는 3살']
    assert lines('x = 3.14159\nshow "{x:.2f}"') == ['3.14']
    assert lines('show "{{중괄호}}"') == ['{중괄호}']
    assert lines('show 1, "가", true, none') == ['1 가 true none']


def test_arithmetic():
    assert lines('show 7 / 2, 7 // 2, 7 % 2, 2 ^ 10, -3 ^ 2') == ['3.5 3 1 1024 -9']
    assert lines('show 0.1 + 0.2') == ['0.3']
    assert lines('show round(2.5), round(3.5), round(2.675, 2), round(-2.5)') == ['3 4 2.68 -3']
    assert lines('x = 5\nx += 2\nx *= 3\nshow x') == ['21']


def test_if_chain_and_one_line():
    src = '''
score = 85
if score >= 90
  show "A"
else if score >= 80
  show "B"
elif score >= 70
  show "C"
else
  show "D"
end
if score > 50 then show "통과" else show "탈락"
'''
    assert lines(src) == ['B', '통과']


def test_equals_in_condition_is_comparison():
    assert lines('x = 3\nif x = 3\n  show "같다"\nend') == ['같다']
    assert lines('x = 3\nif x is 3 and x is not 4\n  show "예"\nend') == ['예']


def test_loops():
    src = '''
repeat 2 times
  show "하"
end
repeat i = 1 to 5 step 2
  show i
end
repeat x in ["가", "나"]
  show x
end
n = 0
repeat while n < 3
  n += 1
end
show n
repeat until n == 0
  n -= 1
end
show n
k = 0
repeat
  k += 1
  if k == 2 then skip
  if k > 4 then stop
  show "k{k}"
end
'''
    assert lines(src) == ['하', '하', '1', '3', '5', '가', '나', '3', '0', 'k1', 'k3', 'k4']


def test_range_down_and_expression():
    assert lines('repeat i = 3 to 1\n  show i\nend') == ['3', '2', '1']
    assert lines('show list(1 to 4), list(10 to 1 step -3)') == ['[1, 2, 3, 4] [10, 7, 4, 1]']


def test_dict_loop_two_names():
    src = 'ages = {철수: 10, 영희: 12}\nrepeat name, age in ages\n  show name, age\nend\nshow [k + "=" + text(v) for k, v in ages]'
    assert lines(src) == ['철수 10', '영희 12', '["철수=10", "영희=12"]']


def test_functions_and_lambdas():
    src = '''
fun add(a, b = 10)
  return a + b
end
fun sq(x) = x * x
twice = f -> (x -> f(f(x)))
show add(1), add(1, 2), sq(4), twice(sq)(3)
show [3, 1, 2] | map it * 2
show sort(["다", "가", "나"]), sort([3, 1, 2], desc: true)
'''
    assert lines(src) == ['11 3 16 81', '[6, 2, 4]', '["가", "나", "다"] [3, 2, 1]']


def test_records_and_tuples():
    src = '''
h = {name: "번개", weight: 480}
h.weight += 5
show h.name, h["weight"]
a, b = 1, 2
a, b = b, a
show a, b
'''
    assert lines(src) == ['번개 485', '2 1']


def test_class():
    src = '''
class Animal
  fun init(name)
    self.name = name
  end
  fun sound() = "..."
  fun text() = "{self.name}: {self.sound()}"
end
class Horse(Animal)
  fun sound() = "히힝"
end
show Horse("번개")
'''
    assert lines(src) == ['번개: 히힝']


def test_try_catch_finally():
    src = '''
try
  x = 1 / 0
catch err
  show "잡음:", err
finally
  show "끝"
end
try
  fail("직접 낸 오류")
catch e
  show e
end
'''
    out = lines(src)
    assert out[0].startswith('잡음:') and '0으로 나눌 수 없습니다' in out[0]
    assert out[1:] == ['끝', '직접 낸 오류']


def test_comprehension_and_contains():
    assert lines('show [x * x for x in 1 to 5 if x % 2 == 1]') == ['[1, 9, 25]']
    assert lines('show "말산업" contains "산업", [1, 2] contains 3') == ['true false']


def test_line_continuation():
    src = 'total = 1 +\n  2 +\n  3\nshow total\nnums = [1,\n  2,\n  3]\nshow nums\n  | map it + 1'
    assert lines(src) == ['6', '[2, 3, 4]']


def test_show_takes_whole_pipeline():
    src = 'nums = [5, 3, 8]\nshow nums | sort\nshow "큰 것:", nums | where it > 4 | sort desc\nnums | sort | show\nshow nums | sort desc: true'
    assert lines(src) == ['[3, 5, 8]', '큰 것: [8, 5]', '[3, 5, 8]', '[8, 5, 3]']


def test_save_pipe_needs_parens():
    e = syntax_err('save t | top 3, "a.csv"')
    assert 'save(' in (e.hint or '')


def test_use_python_library():
    assert lines('use math\nshow math.floor(2.7)\nuse sqrt, pi from math\nshow round(sqrt(16)), round(pi, 2)') == \
        ['2', '4 3.14']


def test_echo_top_level_only():
    out = lines('1 + 1\nx = 5\nx\nfun f()\n  10\nend\nf()\nlength("가나다")\nif true\n  3 + 4\n  length("ab")\nend')
    assert out == ['2', '5', '10', '3', '7']   # 함수의 마지막 식은 돌려주는 값(R 처럼), 블록 안: 식은 보이고 부르기는 조용히


def test_ask_smart_number(monkeypatch):
    out = lines('a = ask("나이?")\nb = ask("우편번호?")\nshow a + 1, b', inputs=['41', '01234'])
    assert out[-1] == '42 01234'


def test_number_guess_example_runs_with_inputs():
    src = open(os.path.join(EXAMPLES, '08_숫자_맞히기.mal'), encoding='utf-8').read()
    src = src.replace('secret = random(1, 100)', 'secret = 42')
    out = ok(src, inputs=['50', '25', '42'])
    assert '더 작은 숫자예요' in out and '더 큰 숫자예요' in out and '정답! 3번 만에 맞혔어요' in out


# ── 파이썬으로 바꾸기 ─────────────────────────────────────────

def test_to_python_is_valid_python():
    py = mal.to_python('fun f(x)\n  return x ^ 2\nend\nshow f(3)')
    compile(py, '<t>', 'exec')
    assert '**' in py and 'def f(x):' in py


def test_needs_detection():
    c = mal.compile_mal('t = read "a.csv"\nt | bar 성별\nm = t | learn 승')
    assert {'pandas', 'matplotlib', 'scikit-learn'} <= set(c.needs)
    c = mal.compile_mal('use pandas as pd\nshow split("a b")')
    assert 'pandas' in c.needs and 'scikit-learn' not in c.needs


# ── 문법 오류는 한국어로, 줄·칸과 함께 ─────────────────────────

def test_missing_end():
    e = syntax_err('if 1 > 0\n  show 1\n')
    assert "'end'" in e.msg and e.line == 1


def test_c_style_operators_explained():
    assert '&&' in syntax_err('if a && b\n  show 1\nend').msg or 'and' in (syntax_err('if a && b\nend').hint or '')
    e = syntax_err('x = “안녕”')
    assert e.line == 1


def test_command_call_inside_brackets_hint():
    e = syntax_err('x = [read f]')
    assert 'read(f)' in (e.hint or '')


def test_stray_end_and_else():
    assert 'end' in syntax_err('show 1\nend').msg
    assert 'else' in syntax_err('else\n  show 1\nend').msg


def test_keyword_as_name():
    e = syntax_err('end = 3')
    assert e.line == 1


# ── 실행 오류는 한국어 설명 + 줄 번호 ──────────────────────────

def test_undefined_name_suggests():
    e = run_err('score = 10\nshow scroe')
    assert e.line == 2 and 'scroe' in e.msg and 'score' in (e.hint or '')


def test_text_plus_number():
    assert lines('age = 3\nshow "나이: " + age') == ['나이: 3']      # 글자 + 숫자는 이어 붙임
    e = run_err('name = "번개"\nn = 3\nshow name + n')
    assert e.line == 3
    assert '{' in (e.hint or '') or 'text' in (e.hint or '')


def test_index_error():
    e = run_err('xs = [1, 2]\nshow xs[5]')
    assert e.line == 2


def test_error_inside_function_points_to_line_and_caller():
    e = run_err('fun f(x)\n  return x / 0\nend\nshow f(3)')
    assert e.line == 2
    assert any(l == 4 for _, l in e.calls)


def test_format_error_has_caret():
    src = 'if x > 3\n  show x\n'
    err = mal.check(src)
    txt = mal.format_error(src, err)
    assert '문법 오류' in txt and '1 |' in txt


# ── 표·파일 ──────────────────────────────────────────────────

@pytest.fixture
def workdir(tmp_path, monkeypatch):
    import shutil
    shutil.copy(os.path.join(EXAMPLES, 'horses.csv'), tmp_path / 'horses.csv')
    monkeypatch.chdir(tmp_path)
    return tmp_path


def test_table_pipeline(workdir):
    src = '''
horses = read "horses.csv"
show rows(horses), ncol(horses)
heavy = horses | where 체중 > 500 | sort 체중 desc | select 마명, 체중
show rows(heavy), first(heavy).마명
g = horses | group 성별 | summarize 마리 = count(), 평균 = round(mean(체중), 1)
show g.마리.tolist()
c = horses | count MSTN
show c | where MSTN == "GG" | first
r = horses | select 마명, 체중 | rename 체중 to 몸무게
show columns(r)
w = horses | add 승률 = round(승 / 출주 * 100, 1) | sort 승률 desc | top 1
show w.마명.tolist()
show horses | unique 성별 | sort
'''
    out = lines(src)
    assert out[0] == '40 10'
    assert out[1].startswith('7 ')
    assert out[2] == '[14, 12, 14]'
    assert '18' in out[3]
    assert out[4] == '["마명", "몸무게"]'
    assert out[5] == '["새벽여왕"]'


def test_where_with_variable_and_equals(workdir):
    src = 'limit = 500\nhorses = read "horses.csv"\nx = horses | where 체중 >= limit and 성별 = "암"\nshow rows(x)'
    assert lines(src) == ['3']


def test_unknown_column_message(workdir):
    e = run_err('horses = read "horses.csv"\nhorses | where 몸무게 > 1')
    assert '몸무게' in e.msg and '체중' in (e.hint or '')


def test_join(workdir):
    src = '''
horses = read "horses.csv"
sires = table(부마: ["골드러시", "블루문"], 원산지: ["미국", "일본"])
j = horses | join sires on 부마
show rows(j), columns(j)[-1]
show rows(j | where 원산지 == "미국")
'''
    out = lines(src)
    assert out[0] == '40 원산지'
    assert int(out[1]) > 0


def test_save_and_read_back_formats(workdir):
    src = '''
t = table(이름: ["가", "나"], 값: [1, 2])
save(t, "a.csv")
save(t, "a.xlsx")
save(t, "a.json")
show read("a.csv").값.tolist(), read("a.xlsx").값.tolist(), rows(read("a.json"))
write("메모.txt", "첫 줄")
append("메모.txt", "둘째 줄")
show read_lines("메모.txt")
show exists("a.csv"), size_of("a.csv") > 0, ext_of("a.xlsx"), stem_of("폴더/b.txt")
'''
    out = lines(src)
    assert out[-3] == '[1, 2] [1, 2] 2'
    assert out[-2] == '["첫 줄", "둘째 줄"]'
    assert out[-1] == 'true true .xlsx b'
    with open(workdir / 'a.csv', 'rb') as f:
        assert f.read(3) == b'\xef\xbb\xbf'   # 엑셀에서 한글이 깨지지 않도록 BOM


def test_read_cp949_csv(workdir):
    (workdir / 'k.csv').write_bytes('이름,값\n가,1\n'.encode('cp949'))
    assert lines('t = read "k.csv"\nshow t.이름.tolist()') == ['["가"]']


def test_read_all_and_table_concat(workdir):
    src = '''
make_folder("d")
repeat s in ["가", "나"]
  save(table(v: [1, 2]), "d/판매_{s}.csv")
end
all = read_all("d/*.csv")
show rows(all), columns(all)
show rows(table([read("d/판매_가.csv"), read("d/판매_나.csv")]))
'''
    assert lines(src) == ['4 ["파일", "v"]', '4']


def test_files_copy_move_rename_delete(workdir):
    src = '''
make_folder("x/y")
write("x/a.txt", "1")
copy("x/a.txt", "x/y/b.txt")
move("x/y/b.txt", "x/c.txt")
rename_file("x/c.txt", "d.txt")
show [name_of(f) for f in files("x/*.txt")]
delete("x/a.txt")
show [name_of(f) for f in files("x/**/*", )]
'''
    out = lines(src)
    assert out[-2] == '["a.txt", "d.txt"]'
    assert out[-1] == '["d.txt"]'


def test_dates():
    out = lines('d = date(2026, 12, 3)\nshow date_text(d), weekday(d), date_text(d + days(30)), days_between(d, date(2026, 12, 25))')
    assert out == ['2026-12-03 목 2027-01-02 22']


def test_text_helpers():
    out = lines('show upper("ab"), trim("  a "), replace("a-b", "-", "+"), left("가나다", 2), pad(7, 3, "0", right_align: true)')
    assert out == ['AB a a+b 가나 007']


# ── 그림 ────────────────────────────────────────────────────

def test_charts_saved_as_png(workdir):
    out = ok('horses = read "horses.csv"\nhorses | bar 성별\nhorses | scatter 체중, 레이팅, trend: true\nsave_chart("s.png")')
    assert out.count('그림을 저장했습니다') == 2
    assert (workdir / 's.png').exists() and (workdir / 'mal_그림_1.png').exists()


def test_chart_to_browser_hook(workdir):
    got = []
    mal._OUT = lambda kind, data: got.append(kind)
    out, err = run('horses = read "horses.csv"\nhorses | hist 체중\nhorses | top 3\nshow "끝"')
    assert err is None
    assert got == ['image', 'table', 'text']


def test_table_payload_json(workdir):
    got = []
    mal._OUT = lambda kind, data: got.append((kind, data))
    run('horses = read "horses.csv"\nhorses | select 마명, 체중 | top 2')
    kind, data = got[0]
    d = json.loads(data)
    assert kind == 'table' and d['cols'] == ['마명', '체중'] and d['n'] == 2 and len(d['rows']) == 2


# ── 머신러닝 ────────────────────────────────────────────────

def test_learn_predict_cluster(workdir):
    src = '''
horses = read "horses.csv"
train, test = split(horses, 0.75)
show rows(train), rows(test)
m = train | learn MSTN, using: [적정거리, 체중]
r = test | predict m
show accuracy(r, "MSTN") >= 0.6
imp = m.importance()
show columns(imp)
lin = horses | add 승률 = 승 / 출주 | learn 레이팅, using: [나이, 승률], method: linear
show lin.score > 0.2
k = horses | cluster 3, using: [체중, 레이팅]
show sort(unique(k.무리))
'''
    out = lines(src)
    assert out[0] == '30 10'
    assert out[1] == 'true'
    assert out[2] == '["특징", "중요도"]'
    assert out[3] == 'true'
    assert out[4] == '[1, 2, 3]'


def test_learn_bad_method(workdir):
    e = run_err('horses = read "horses.csv"\nhorses | learn 승, method: magic')
    assert 'magic' in e.msg


# ── AI (네트워크 없이 요청 모양만 확인) ─────────────────────────

def test_ai_needs_key():
    os.environ.pop('ANTHROPIC_API_KEY', None)
    e = run_err('ai("안녕")')
    assert '열쇠' in e.msg


def test_ai_request_shape():
    seen = {}

    def fake(method, url, headers, body):
        seen.update(method=method, url=url, headers=json.loads(headers), body=json.loads(body))
        return 200, json.dumps({'content': [{'type': 'text', 'text': '안녕하세요'}], 'stop_reason': 'end_turn'})

    mal._HTTP = fake
    mal._CFG['ai_key'] = 'test-key'
    mal._CFG['browser'] = True
    out = lines('t = table(a: [1, 2])\nshow ai("요약", t, system: "짧게")')
    assert out == ['안녕하세요']
    assert seen['url'] == 'https://api.anthropic.com/v1/messages'
    h = seen['headers']
    assert h['x-api-key'] == 'test-key' and h['anthropic-version'] == mal.AI_VERSION
    assert h['anthropic-dangerous-direct-browser-access'] == 'true'
    b = seen['body']
    assert b['model'] == mal._CFG['ai_model'] and b['system'] == '짧게'
    assert '<data>' in b['messages'][0]['content']


def test_ai_error_explained():
    mal._HTTP = lambda *a: (401, json.dumps({'type': 'error', 'error': {'type': 'authentication_error',
                                                                         'message': 'invalid x-api-key'}}))
    mal._CFG['ai_key'] = 'bad'
    e = run_err('ai("안녕")')
    assert '401' in e.msg and '열쇠' in (e.hint or '')


# ── 예제 프로그램이 모두 돈다 ──────────────────────────────────

@pytest.mark.parametrize('name', ['01_첫걸음.mal', '02_함수와_목록.mal', '03_표_분석.mal', '04_그림.mal',
                                  '05_머신러닝.mal', '06_파일_자동화.mal'])
def test_examples(name, workdir):
    src = open(os.path.join(EXAMPLES, name), encoding='utf-8').read()
    ok(src)


def test_example_ai_compiles():
    assert mal.check(open(os.path.join(EXAMPLES, '07_AI_활용.mal'), encoding='utf-8').read()) is None


# ── 명령줄 ──────────────────────────────────────────────────

def cli(*args, inp=None, cwd=None):
    env = dict(os.environ, PYTHONIOENCODING='utf-8', MPLBACKEND='Agg')
    r = subprocess.run([sys.executable, MAL_PY] + list(args), input=inp, capture_output=True, text=True,
                       encoding='utf-8', cwd=cwd, env=env, timeout=120)
    return r.returncode, r.stdout, r.stderr


def test_cli_version_and_e():
    code, out, _ = cli('--version')
    assert code == 0 and out.strip() == 'Mal ' + mal.MAL_VERSION
    code, out, _ = cli('-e', 'show "한 줄", 1 + 2')
    assert out.strip() == '한 줄 3'


def test_cli_file_args_py_check(tmp_path):
    p = tmp_path / '인사.mal'
    p.write_text('show "안녕 {args}"\nsave(table(a: [1]), "out.csv")\n', encoding='utf-8')
    code, out, err = cli(str(p), '가', '나', cwd='/')
    assert code == 0 and out.startswith('안녕 ["가", "나"]')
    assert (tmp_path / 'out.csv').exists()          # 프로그램이 있는 폴더 기준
    code, out, _ = cli('--py', str(p))
    assert code == 0 and '_m_' in out
    bad = tmp_path / 'bad.mal'
    bad.write_text('if 1\n', encoding='utf-8')
    code, out, err = cli('--check', str(bad))
    assert code == 1 and 'end' in (out + err)


def test_cli_runtime_error_exit_code(tmp_path):
    p = tmp_path / 'e.mal'
    p.write_text('show 1 / 0\n', encoding='utf-8')
    code, out, err = cli(str(p))
    assert code == 1 and '0으로 나눌 수 없습니다' in err


def test_cli_cp949_source(tmp_path):
    p = tmp_path / 'k.mal'
    p.write_bytes('show "한글"\n'.encode('cp949'))
    code, out, _ = cli(str(p))
    assert out.strip() == '한글'


def test_repl():
    code, out, _ = cli(inp='x = 5\nx * 2\nif x > 3\n  show "크다"\nend\nquit\n')
    assert '10' in out and '크다' in out

# malweb — 브라우저(Pyodide 작업자) 안에서 Mal 을 돌리는 연결부.
# 작업자(worker.js)가 malOut·malAsk·malHttp·malStatus 를 전역에 두고 이 모듈을 부른다.
import json
import os
import sys
import time

import js  # 작업자 전역
import mal

try:
    from pyodide.ffi import can_run_sync, run_sync
except ImportError:  # 아주 옛 Pyodide
    def can_run_sync():
        return False

    def run_sync(x):
        raise RuntimeError('run_sync 없음')

HOME = '/home/pyodide'
WORK = HOME + '/작업'          # 올린 파일·만든 파일이 있는 곳(현재 폴더)
MOUNT = '/내폴더'              # 내 컴퓨터 폴더를 붙였을 때
_state = {'cwd': WORK, 'queue': [], 'jspi': False}


def _out(kind, data):
    js.malOut(kind, data)


def _input(prompt):
    q = _state['queue']
    if q:
        v = q.pop(0)
        return v
    if _state['jspi'] and can_run_sync():
        v = run_sync(js.malAsk(prompt))
        if v is None or v is js.undefined:
            return None
        return str(v)
    return None


def _sleep(sec):
    if _state['jspi'] and can_run_sync():
        run_sync(js.malSleep(int(sec * 1000)))
    else:
        end = time.time() + sec
        while time.time() < end:
            pass


def _http(method, url, headers_json, body):
    r = js.malHttp(method, url, headers_json, body or '')
    return int(r.status), str(r.text)


def setup(font_path, jspi):
    mal._CFG['browser'] = True
    mal._CFG['dpi'] = 110
    if font_path and os.path.exists(font_path):
        mal._CFG['font_path'] = font_path
    mal._OUT = _out
    mal._INPUT = _input
    mal._HTTP = _http
    mal._CFG['sleep'] = _sleep
    _state['jspi'] = bool(jspi)
    os.makedirs(WORK, exist_ok=True)
    os.chdir(WORK)
    os.environ['HOME'] = HOME
    return json.dumps({'python': sys.version.split()[0], 'mal': mal.MAL_VERSION, 'cwd': WORK})


def set_cwd(path):
    _state['cwd'] = path
    os.makedirs(path, exist_ok=True)
    os.chdir(path)


def configure(cfg_json):
    cfg = json.loads(cfg_json or '{}')
    if 'ai_key' in cfg:
        mal._CFG['ai_key'] = cfg['ai_key'] or None
    if cfg.get('ai_model'):
        mal._CFG['ai_model'] = cfg['ai_model']


def compile_info(src):
    """문법 검사 + 필요한 라이브러리 → JSON"""
    c, err = mal.compile_checked(src)
    if err:
        return json.dumps({'err': err.as_dict()}, ensure_ascii=False)
    needs = set(c.needs)
    low = src.lower()
    if '.xlsx' in low or '.xls' in low or '.xlsm' in low or 'sheets(' in low:
        needs.add('openpyxl')
    return json.dumps({'err': None, 'needs': sorted(needs)}, ensure_ascii=False)


def to_python(src):
    try:
        return json.dumps({'py': mal.to_python(src), 'err': None}, ensure_ascii=False)
    except mal.MalSyntaxError as e:
        return json.dumps({'py': None, 'err': {'msg': e.msg, 'hint': e.hint, 'line': e.line, 'col': e.col,
                                               'kind': 'syntax'}}, ensure_ascii=False)


def run(src, inputs_json, tried_json='[]'):
    """프로그램 실행 → {"err": …, "ms": …}"""
    _state['queue'] = [str(v) for v in json.loads(inputs_json or '[]')]
    mal._CFG['fig_no'] = 0
    mal._CFG['tried_pkgs'] = set(json.loads(tried_json or '[]'))
    try:
        os.chdir(_state['cwd'])
    except OSError:
        os.makedirs(WORK, exist_ok=True)
        os.chdir(WORK)
    t0 = time.time()
    env = mal.runtime_env()
    env['args'] = []
    err, c, env = mal.run(src, env)
    plt = sys.modules.get('matplotlib.pyplot')
    if plt is not None:
        try:
            plt.close('all')
        except Exception:
            pass
    ms = int((time.time() - t0) * 1000)
    return json.dumps({'err': err.as_dict() if err else None, 'ms': ms}, ensure_ascii=False)


def listing(root=None):
    """작업 폴더(또는 붙인 폴더)의 파일 목록 → JSON [{path, size, mtime}] (숨김·__pycache__ 빼고, 최대 2000개)"""
    root = root or _state['cwd']
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith('.') and d != '__pycache__')
        for f in sorted(filenames):
            if f.startswith('.'):
                continue
            p = os.path.join(dirpath, f)
            try:
                st = os.stat(p)
            except OSError:
                continue
            out.append({'path': os.path.relpath(p, root), 'size': st.st_size, 'mtime': int(st.st_mtime * 1000)})
            if len(out) >= 2000:
                return json.dumps({'root': root, 'files': out, 'more': True}, ensure_ascii=False)
    return json.dumps({'root': root, 'files': out, 'more': False}, ensure_ascii=False)


def docs():
    """함수 설명 → JSON {이름: [모양, 설명]} (도움말 탭·커서 아래 낱말 설명)"""
    import inspect
    env = mal.runtime_env()
    out = {}
    for k, v in env.items():
        if k.startswith('_') or not callable(v) or isinstance(v, type):
            continue
        doc = (getattr(v, '__doc__', None) or '').strip()
        try:
            sig = str(inspect.signature(v))
        except (TypeError, ValueError):
            sig = '(…)'
        out[k] = [sig, doc]
    return json.dumps(out, ensure_ascii=False)

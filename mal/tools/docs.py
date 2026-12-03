# 편집기 도움말 자료 만들기: python3 tools/docs.py → JSON(표준 출력)
#   {"groups": [[묶음 이름, [함수 이름…]]…], "fn": {이름: [모양, 설명]}, "verbs": {…}, "keywords": […], "cheat": "…"}
import inspect
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'lang'))
import mal  # noqa: E402

GROUPS = [
    ('보여 주기·묻기', ['show', 'ask', 'ask_text', 'number', 'text', 'type_of', 'help', 'wait', 'fail']),
    ('수·통계', ['round', 'sum', 'mean', 'median', 'mode', 'sd', 'var', 'min', 'max', 'corr', 'percent', 'sqrt',
               'floor', 'ceil', 'log', 'exp', 'random', 'choice', 'sample', 'shuffle', 'seed']),
    ('목록·글자', ['size', 'first', 'last', 'sort', 'reverse', 'unique', 'count', 'join', 'split', 'flatten',
               'contains', 'starts_with', 'ends_with', 'find', 'replace', 'trim', 'upper', 'lower', 'left', 'right',
               'pad', 'matches', 'find_all', 'when', 'record']),
    ('날짜', ['today', 'now', 'date', 'year', 'month', 'day', 'weekday', 'days', 'hours', 'minutes',
            'days_between', 'date_text']),
    ('파일', ['read', 'read_all', 'read_lines', 'save', 'write', 'append', 'files', 'folders', 'exists',
            'is_folder', 'make_folder', 'copy', 'move', 'rename_file', 'delete', 'name_of', 'stem_of', 'ext_of',
            'folder_of', 'size_of', 'modified', 'path', 'here', 'sheets']),
    ('표', ['table', 'columns', 'rows', 'records', 'nrow', 'ncol', 'top', 'bottom', 'describe']),
    ('그림', ['bar', 'line', 'scatter', 'hist', 'pie', 'box', 'save_chart']),
    ('머신러닝', ['learn', 'predict', 'accuracy', 'cluster']),
    ('AI', ['ai', 'set_ai_key', 'set_ai_model']),
]

VERBS = {
    'where': ['조건에 맞는 줄만', '표 | where 체중 > 500 and 성별 == "암"'],
    'keep': ['조건에 맞는 것만(= where)', '목록 | keep it > 3'],
    'sort': ['정렬(desc: 큰 것부터)', '표 | sort 체중 desc, 마명'],
    'select': ['열 고르기', '표 | select 마명, 체중'],
    'drop': ['열 빼기', '표 | drop 부마'],
    'add': ['새 열 만들기', '표 | add 승률 = 승 / 출주'],
    'group': ['묶기(다음에 summarize·count)', '표 | group 성별 | summarize 평균 = mean(체중)'],
    'summarize': ['묶음마다 요약', '| summarize 마리 = count(), 최고 = max(레이팅)'],
    'count': ['세기', '표 | count 성별'],
    'unique': ['겹치지 않는 값', '표 | unique 부마'],
    'rename': ['열 이름 바꾸기', '표 | rename 체중 to 몸무게'],
    'join': ['두 표 잇기(같은 열 기준)', '표 | join 혈통표 on 마명'],
    'map': ['하나하나 바꾸기(it = 그 값)', '[1, 2, 3] | map it * 10'],
    'each': ['하나하나 하기', '파일들 | each show(it)'],
    'any': ['하나라도 맞는가', '목록 | any it > 3'],
    'all': ['모두 맞는가', '목록 | all it > 0'],
    'top': ['앞의 n줄(기본 5)', '표 | top 10'],
    'bar': ['막대그림', '표 | bar 성별 · 표 | bar 마명, 승'],
    'line': ['꺾은선그림', '표 | line 날짜, 판매'],
    'scatter': ['점그림(trend: true 추세선)', '표 | scatter 체중, 레이팅, trend: true'],
    'hist': ['도수분포(히스토그램)', '표 | hist 체중, bins: 10'],
    'pie': ['원그림', '표 | count MSTN | pie MSTN, 개수'],
    'box': ['상자그림', '표 | box 체중'],
    'learn': ['예측 모형 배우기', '표 | learn 목표열, using: [열1, 열2]'],
    'predict': ['예측 열 붙이기', '새표 | predict 모형'],
    'cluster': ['비슷한 것끼리 무리 짓기', '표 | cluster 3, using: [체중, 레이팅]'],
}


def mal_sig(sig):
    """파이썬 모양을 Mal 쪽으로: None·True·False → none·true·false, *cols → 열…"""
    import re
    for a, b in (('=None', '=none'), ('=True', '=true'), ('=False', '=false')):
        sig = sig.replace(a, b)
    sig = re.sub(r'\*\*(\w+)', '이름: 값…', sig)
    names = {'cols': '열…', 'args': '값…', 'more': '…', 'items': '값…', 'parts': '조각…', 'keys': '기준…'}
    return re.sub(r'\*(\w+)', lambda m: names.get(m.group(1), m.group(1) + '…'), sig)


def main():
    env = mal.runtime_env()
    fn = {}
    for k, v in env.items():
        if k.startswith('_') or not callable(v) or isinstance(v, type):
            continue
        try:
            sig = str(inspect.signature(v)).replace(', /', '')
        except (TypeError, ValueError):
            sig = '(…)'
        sig = mal_sig(sig)
        doc = mal._doc_of(k, v)
        fn[k] = [sig, doc.split('\n')[0] if doc else '']
    seen = {n for _, ns in GROUPS for n in ns}
    rest = sorted(k for k in fn if k not in seen and k not in ('print', 'input', 'records', 'type_of', 'average',
                                                                'length', 'boolean', 'chart', 'tan', 'sin', 'cos',
                                                                'log10', 'mal_version'))
    groups = [(g, [n for n in ns if n in fn]) for g, ns in GROUPS] + [('그 밖', rest)]
    data = {'groups': groups, 'fn': fn, 'verbs': VERBS, 'keywords': sorted(mal.KEYWORDS - {'True', 'False', 'None'}),
            'cheat': mal.CHEAT, 'version': mal.MAL_VERSION, 'quiet': sorted(mal.QUIET_FUNS)}
    json.dump(data, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()

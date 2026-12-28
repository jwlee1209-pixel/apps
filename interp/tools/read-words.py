# 한글 발음 표에 넣을 낱말 목록: 이 앱의 자료(src/data)에 나오는 낱말 전부 + 흔한 낱말 n 개
#   pip install wordfreq
#   python3 read-words.py de 12000 > 낱말
import os, re, subprocess, sys
from wordfreq import top_n_list
lang, n = sys.argv[1], int(sys.argv[2])
here = os.path.dirname(os.path.abspath(__file__))
js = "const {table}=require('../data');const t=table(process.argv[1]);console.log(['D_LINES','D_DRILLS','D_MORE','D_TERMS','D_NOUNS','D_PLACES','D_BANK','D_FORMS'].flatMap(k=>t[k].split('\\n').filter(l=>!/^[\\[#?]/.test(l)).map(l=>l.split('|').pop())).join('\\n'))"
own = subprocess.run(['node', '-e', js, lang], cwd=here, capture_output=True, text=True, check=True).stdout
word = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)*")
seen = {}
for w in word.findall(own.replace('’', "'")) + [w for w in top_n_list(lang, n) if word.fullmatch(w)]:
    w = w.lower()
    if len(w) > 1 and re.search('[a-z]', w): seen.setdefault(w, 1)
print('\n'.join(seen))

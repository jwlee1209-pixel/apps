# 제목 글꼴 추리기: python3 tools/font.py <GowunBatang-Bold.ttf> → src/web/batang.woff2
#  화면 글(src/core·src/js·이야기 제목)에 나오는 글자만 담는다. 화면 글을 고치면 다시 돌릴 것(test/unit.js 가 빠진 글자를 찾아 준다)
#  고운바탕: https://github.com/google/fonts/tree/main/ofl/gowunbatang (SIL OFL 1.1). pip install fonttools brotli
import sys, os, glob, re, subprocess
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
t = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(R + '/core/*.js') + glob.glob(R + '/js/*.js')) + ''.join(l for l in open(R + '/audio/stories.txt', encoding='utf-8') if l.startswith('== '))
chars = sorted({c for c in t if '가' <= c <= '힣'} | set('0123456789 .,?!:/%()‘’“”~-+·…▲▼'))
out = R + '/web/batang.woff2'
subprocess.run([sys.executable, '-m', 'fontTools.subset', sys.argv[1], '--text=' + ''.join(chars), '--flavor=woff2', '--layout-features=kern,palt', '--no-hinting', '--desubroutinize', '--output-file=' + out], check=True)
open(R + '/web/batang.txt', 'w', encoding='utf-8').write(''.join(chars) + '\n')      # 담은 글자. test/unit.js 가 화면 글과 견준다
print('글자', len(chars), os.path.getsize(out) // 1024, 'KB')

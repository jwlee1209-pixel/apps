# 말 글꼴 추리기: python3 tools/font.py <Hahmlet[wght].ttf> → src/web/say.woff2
#  소리 내어 할 말은 부리 글꼴(함렛), 안내는 휴대폰의 글꼴로 나누어 보인다. Claude 가 지은 말도 이 글꼴로 나오므로
#  흔히 쓰는 한글 2,350자(KS X 1001)와 앱의 글에 나오는 글자를 모두 담고, 굵기는 하나로 굳힌다
#  함렛: https://github.com/google/fonts/tree/main/ofl/hahmlet (SIL OFL 1.1). pip install fonttools brotli
import sys, os, glob, subprocess, tempfile
WGHT = 540
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
ks = [bytes([a, b]).decode('euc-kr') for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)]
used = ''.join(open(f, encoding='utf-8').read() for d in ('core', 'js', 'data') for f in glob.glob(f'{R}/{d}/*'))
chars = sorted(set(ks) | {c for c in used if '가' <= c <= '힣'} | set(map(chr, range(0x20, 0x7F))) | set('‘’“”…·~○×'))
tmp = os.path.join(tempfile.mkdtemp(), 'say.ttf')
subprocess.run([sys.executable, '-m', 'fontTools.varLib.instancer', sys.argv[1], f'wght={WGHT}', '-o', tmp, '-q'], check=True)
out = R + '/web/say.woff2'
subprocess.run([sys.executable, '-m', 'fontTools.subset', tmp, '--text=' + ''.join(chars), '--flavor=woff2', '--layout-features=kern,palt,calt,liga', '--no-hinting', '--desubroutinize', '--output-file=' + out], check=True)
open(R + '/web/say.txt', 'w', encoding='utf-8').write(''.join(chars) + '\n')      # 담은 글자. test/unit.js 가 앱의 글과 견준다
print('글자', len(chars), os.path.getsize(out) // 1024, 'KB')

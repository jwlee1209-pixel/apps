#!/usr/bin/env python3
"""배포 압축 만들기: python3 scripts/pack.py 1.5
윈도 탐색기가 한글 파일 이름을 읽도록 이름마다 UTF-8 표시(0x800)를 단다.
(리눅스 zip 명령은 POSIX 로캘에서 이 표시를 달지 않아, 탐색기가 '올바르지 않습니다'라며 풀지 못한다.)"""
import os, sys, zipfile

ver = sys.argv[1]
dist = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
names = [f'길잡이비서_v{ver}.exe', f'길잡이비서_설정안내서_v{ver}.docx']
out = os.path.join(dist, f'길잡이비서_v{ver}.zip')
tmp = out + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n in names:
        z.write(os.path.join(dist, n), n)
with zipfile.ZipFile(tmp) as z:
    assert z.testzip() is None, '압축 검사 실패'
    for i in z.infolist():
        assert i.flag_bits & 0x800, f'UTF-8 표시 없음: {i.filename}'
        assert i.compress_type == zipfile.ZIP_DEFLATED
os.replace(tmp, out)
print(out, os.path.getsize(out))

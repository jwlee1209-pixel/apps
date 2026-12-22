#!/usr/bin/env python3
"""배포 압축 만들기: python3 scripts/pack.py 1.10 [--with <폴더>]
--with: 저장소에 없는 비공개 파일(예: ‘체형평가’ 폴더의 평가 프로그램·자료)을 폴더 이름 그대로 함께 담는다.
윈도 탐색기가 한글 파일 이름을 읽도록 이름마다 UTF-8 표시(0x800)를 단다.
(리눅스 zip 명령은 POSIX 로캘에서 이 표시를 달지 않아, 탐색기가 '올바르지 않습니다'라며 풀지 못한다.)"""
import argparse, os, unicodedata, zipfile

ap = argparse.ArgumentParser()
ap.add_argument('ver')
ap.add_argument('--with', dest='extra', action='append', default=[])
a = ap.parse_args()
repo = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
dist = os.path.join(repo, 'agent', 'dist')
files = [(os.path.join(dist, n), n) for n in (f'길잡이비서_v{a.ver}.exe', f'길잡이비서_설정안내서_v{a.ver}.docx')]
for d in a.extra:
    d = os.path.realpath(d)
    assert os.path.isdir(d), f'폴더가 없음: {d}'
    assert not (d + os.sep).startswith(repo + os.sep), f'저장소 안의 폴더는 담지 않음(비공개 파일은 저장소 밖에): {d}'
    files += [(os.path.join(d, n), f'{os.path.basename(d)}/{n}') for n in sorted(os.listdir(d)) if os.path.isfile(os.path.join(d, n))]
out = os.path.join(dist, f'길잡이비서_v{a.ver}.zip')
tmp = out + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for path, name in files:
        z.write(path, unicodedata.normalize('NFC', name))
with zipfile.ZipFile(tmp) as z:
    assert z.testzip() is None, '압축 검사 실패'
    assert len(z.infolist()) == len(files)
    for i in z.infolist():
        assert i.filename.isascii() or i.flag_bits & 0x800, f'UTF-8 표시 없음: {i.filename}'
        assert i.compress_type == zipfile.ZIP_DEFLATED
        print(f'  {i.filename}  {i.file_size:,}')
os.replace(tmp, out)
print(out, os.path.getsize(out))

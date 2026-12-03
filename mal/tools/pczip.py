# PC 판 묶음: python3 tools/pczip.py 버전 출력.zip
#   Mal_v버전/ mal.py · mal.bat · 라이브러리_설치.bat · 읽어보기.txt · 예제/ · (있으면) Mal_설명서_v버전.docx
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ver, out = sys.argv[1], sys.argv[2]
top = 'Mal_v%s/' % ver

MAL_BAT = r'''@echo off
rem Mal launcher: double-click = interactive mode, drag a .mal file onto this = run it
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
where python >nul 2>nul
if errorlevel 1 (
  echo Python is not installed. Install it from https://www.python.org/downloads/ ^(check "Add python.exe to PATH"^)
  pause
  exit /b 1
)
python "%~dp0mal.py" %*
if not "%~1"=="" (
  echo.
  pause
)
'''

PIP_BAT = r'''@echo off
rem Install the libraries Mal uses for tables, Excel, charts and machine learning
chcp 65001 >nul
python -m pip install --upgrade pandas openpyxl matplotlib scikit-learn
echo.
echo Done.
pause
'''

README = '''Mal(말) %(v)s — PC 판
====================

Mal 은 쉬운 영어 낱말로 쓰고, 파이썬으로 바뀌어 실행되는 프로그래밍 언어입니다.
브라우저 판: https://jwlee1209-pixel.github.io/apps/mal/  (설치 없이 바로)

1. 준비 (한 번만)
   - 파이썬 3.10 이상: https://www.python.org/downloads/
     설치 첫 화면에서 'Add python.exe to PATH' 를 꼭 체크하세요.
   - '라이브러리_설치.bat' 을 두 번 눌러 표·엑셀·그림·머신러닝 라이브러리를 설치합니다.
     (pandas, openpyxl, matplotlib, scikit-learn)

2. 실행
   - .mal 파일을 'mal.bat' 위로 끌어다 놓으면 실행됩니다.
   - 'mal.bat' 을 두 번 누르면 한 줄씩 쳐 보는 대화형이 열립니다(끝내기: quit).
   - 명령 창에서:
       python mal.py 프로그램.mal          실행
       python mal.py                       대화형
       python mal.py --py 프로그램.mal     바뀐 파이썬 코드 보기
       python mal.py --check 프로그램.mal  문법만 검사
       python mal.py -e "show 1 + 2"       한 줄 실행

3. 처음 해 볼 것
   예제 폴더의 01_첫걸음.mal 부터 차례로 mal.bat 에 끌어다 놓아 보세요.
   프로그램은 메모장이나 VS Code 로 고치면 됩니다(UTF-8 로 저장).
   파일 경로는 프로그램(.mal)이 있는 폴더를 기준으로 합니다.

4. AI(ai 함수)
   Claude API 열쇠가 필요합니다(console.anthropic.com).
   환경 변수 ANTHROPIC_API_KEY 에 넣거나, 프로그램 맨 위에 set_ai_key("sk-ant-...") 를 씁니다.
   열쇠를 넣은 .mal 파일은 다른 사람에게 보내지 마세요.

자세한 설명은 'Mal_설명서_v%(v)s.docx' 를 보세요.
''' % {'v': ver}


def add(z, name, data):
    info = zipfile.ZipInfo(top + name, date_time=(2026, 12, 3, 12, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    z.writestr(info, data)


with zipfile.ZipFile(out, 'w') as z:
    add(z, 'mal.py', open(os.path.join(ROOT, 'lang', 'mal.py'), 'rb').read())
    add(z, 'mal.bat', MAL_BAT.replace('\n', '\r\n').encode('ascii'))
    add(z, '라이브러리_설치.bat', PIP_BAT.replace('\n', '\r\n').encode('ascii'))
    add(z, '읽어보기.txt', ('﻿' + README).replace('\n', '\r\n').encode('utf-8'))
    ex = os.path.join(ROOT, 'examples')
    for f in sorted(os.listdir(ex)):
        if f.endswith(('.mal', '.csv')):
            add(z, '예제/' + f, open(os.path.join(ex, f), 'rb').read())
    guide = os.path.join(ROOT, 'dist', 'Mal_설명서_v%s.docx' % ver)
    if os.path.exists(guide):
        add(z, os.path.basename(guide), open(guide, 'rb').read())
print('PC 판:', out, '%.0f KB' % (os.path.getsize(out) / 1024), '(설명서 %s)' % ('포함' if os.path.exists(guide) else '없음'))

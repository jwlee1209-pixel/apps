#!/usr/bin/env python3
# 시험용 yt-dlp: 유튜브에 접속할 수 없는 시험 환경에서, 주소마다 정해 둔 상황을 만든다.
# 받기·합치기는 진짜 yt-dlp 에 맡긴다(--load-info-json 으로 시험 서버의 영상·소리 파일을 받음).
import json, os, re, subprocess, sys

D = os.environ['YTFAKE_DIR']
REAL = os.environ['YTFAKE_REAL']
args = sys.argv[1:]
with open(os.path.join(D, 'calls.jsonl'), 'a', encoding='utf-8') as f:
    f.write(json.dumps(args, ensure_ascii=False) + '\n')
verfile = os.path.join(D, 'version.txt')

if args[:1] == ['--version']:
    print(open(verfile).read().strip())
    sys.exit(0)
if args[:1] == ['-U']:
    if os.path.exists(os.path.join(D, 'update-fail')):
        print('ERROR: Unable to obtain version info', file=sys.stderr)
        sys.exit(1)
    with open(verfile, 'w') as f:
        f.write('2026.12.01')
    print('Updated yt-dlp to stable@2026.12.01 from yt-dlp/yt-dlp')
    sys.exit(0)

url = args[args.index('--') + 1] if '--' in args else ''
base = args[:args.index('--')] if '--' in args else args


def err(msg, warn=None):
    if warn:
        print('WARNING: ' + warn, file=sys.stderr, flush=True)
    print('ERROR: ' + msg, file=sys.stderr, flush=True)
    sys.exit(1)


def real(info, *more):
    # 시험 서버(127.0.0.1) 말고는 아무 데도 접속하지 못하게
    env = {**os.environ, **{k: 'http://127.0.0.1:9' for k in ('http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY')}, 'no_proxy': '127.0.0.1', 'NO_PROXY': '127.0.0.1'}
    # 진짜 yt-dlp.exe 도 부모(압축 풀기)와 자식(받기) 두 프로그램으로 돈다
    sys.exit(subprocess.call([REAL] + base + [*more, '--load-info-json', os.path.join(D, info)], env=env))


if 'v=bot01' in url:
    err('[youtube] bot01: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.')
if 'v=gone01' in url:
    err('[youtube] gone01: Video unavailable. This video has been removed by the uploader')
if 'v=sig01' in url:
    err('[youtube] sig01: Requested format is not available. Use --list-formats for a list of available formats',
        '[youtube] sig01: n challenge solving failed: Some formats may be missing. Ensure you have a supported JavaScript runtime and challenge solver script distribution installed.')
if 'list=PL1' in url and '--yes-playlist' in base:
    # 진짜 재생목록 처리(세 영상 중 두 번째는 파일이 없어 실패)
    real('pl.json', '--no-clean-info-json')
for key, info in [('site.example/post/1', 'post.json'), ('youtube.com/@chan', 'chan.json')]:  # 재생목록 주소가 아닌데 영상이 여럿
    if key in url:
        real(info, '--no-clean-info-json')
for key, info in [('v=slow01', 'slow.json'), ('v=merge01', 'merge.json'), ('korean02', 'merge2.json'), ('v=best03', 'merge3.json')]:
    if key in url:
        real(info)
m = re.search(r'[?&]v=([\w-]+)', url)
if m and os.path.exists(os.path.join(D, m[1] + '.json')):  # 영상 번호와 같은 이름의 정보 파일
    real(m[1] + '.json')
err('[generic] Unsupported URL: ' + url)

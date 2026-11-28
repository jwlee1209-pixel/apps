# 유튜브 MP4 저장

유튜브 영상을 MP4 파일로(또는 소리만 MP3 로, v1.1~) 받는 윈도우 프로그램(윈도우 10·11, 64비트). 더블클릭하면 브라우저에 한국어 화면이 열린다.

본인이 올린 영상이나 저작권자가 허락한 영상만 받을 것. 유튜브 약관은 허락 없는 내려받기를 금지한다.

## 쓰는 법
1. `유튜브MP4저장_v버전.exe` 를 아무 폴더에 두고 실행한다. 서명이 없는 프로그램이라 처음에 ‘Windows의 PC 보호’ 창이 뜨면 **추가 정보 → 실행**.
2. 처음 한 번 ‘도구 받기’(약 160MB): yt-dlp·Deno·FFmpeg 공식 배포본을 GitHub 에서 받아 `%LOCALAPPDATA%\YtMp4Saver\bin` 에 둔다.
3. 유튜브 주소를 붙여 넣고(여러 개는 한 줄에 하나씩, Ctrl+Enter) 화질을 고른 뒤 **MP4로 저장**.
   - 1080p(권장)·720p·480p·360p: 그 해상도까지, 같은 해상도면 어느 프로그램에서나 열리는 H.264 영상 + AAC 소리. 그 화질이 없으면 가장 가까운 아래 화질.
   - 최고 화질: 4K 까지 VP9(윈도우 10·11 기본 지원). 파일이 크고 파워포인트 등 일부 프로그램에서 안 열릴 수 있다.
   - HDR 영상은 일반 화면에서 색이 바래지 않게 SDR 판을 받는다.
   - **MP3 소리만**(v1.1): 형식에서 고르면 ‘음질’ 192kbps(권장, 1시간 약 86MB)·320kbps·128kbps. 가장 좋은 소리(보통 Opus 약 130~160kbps)를 받아 FFmpeg 로 MP3 로 바꾸고, 제목·채널(ID3 태그)과 썸네일(표지 그림)을 넣는다(썸네일을 못 받으면 그림 없이). 원래 소리보다 좋아지지는 않으므로 320kbps 는 파일만 커진다. 같은 영상을 MP4 와 MP3 로 둘 다 받을 수 있다. 고른 형식·화질·음질은 기억한다.
4. 받은 목록에서 재생·폴더에서 보기·취소·다시 받기. 재생목록 주소는 ‘재생목록 전체 받기’로 재생목록 이름 폴더 안에 `001 제목.mp4` 처럼 받는다(못 받은 영상은 건너뛰고 몇 개인지 알림).
5. 기본 저장 위치는 다운로드 폴더. ‘바꾸기’로 폴더 고르기 창(막힌 PC 에서는 경로 직접 입력).
6. 다 쓰면 ‘끝내기’. 브라우저 탭만 닫아도 받는 중인 영상이 없으면 몇 초 뒤 저절로 끝난다(10분 넘게 화면 요청이 없어도). 다시 실행하면 켜져 있는 것의 화면을 연다(한 번에 하나만).

## 받지 못할 때
- ‘유튜브가 바뀌어 받지 못했습니다’: **yt-dlp 업데이트**(유튜브가 바뀌면 yt-dlp 가 며칠 안에 고쳐 나온다). 프로그램을 켤 때도 사흘이 지났으면 조용히 업데이트한다.
- ‘자동 접속으로 의심해 막았습니다’: 유튜브가 그 인터넷 주소를 막은 것. 몇 시간 뒤나 다른 인터넷(휴대폰 핫스팟)에서.
- 비공개·삭제·연령 제한·멤버십 전용 영상은 로그인이 필요해 받을 수 없다(이 프로그램은 로그인 정보를 쓰지 않는다).
- 회사 보안망이 GitHub 를 막아 도구를 못 받으면, 준비 화면의 링크에서 직접 받아 ‘도구 폴더 열기’로 연 폴더에 넣고 ‘다시 확인’.
- 기록: `%LOCALAPPDATA%\YtMp4Saver\log.txt`, 설정: `settings.json`(저장 위치·화질).

## 구조
- Go 프로그램 하나(표준 라이브러리만). 127.0.0.1 의 빈 포트에만 작은 웹 서버를 열고 기본 브라우저로 화면(`web/index.html`, exe 안에 들어감)을 띄운다.
  - 보안: 주소 끝(#t=…)으로 건넨 표를 API 요청 머리글(X-Token)로 확인, Host 머리글이 127.0.0.1:포트가 아니면 거절(DNS 리바인딩), 다른 사이트에서 오는 요청은 머리글을 붙일 수 없어 막힘.
- MP3: `-f ba/b -x --audio-format mp3 --audio-quality 192K --embed-metadata --embed-thumbnail`(화질 인자 없음). 진행 표시는 ‘소리 받는 중’ → ‘MP3로 바꾸는 중’.
- 받기: `yt-dlp` 를 창 없이 실행(`--progress-template`·`--print before_dl:…%(…)j`·`--print after_move:%(filepath)j` 로 진행률·영상 정보·저장 경로를 JSON 한 줄씩 받아 한국어 화면에 표시). `-S lang,res:1080,vcodec:h264,quality,fps,+hdr,acodec:aac -f bv*+ba/b --merge-output-format mp4 --remux-video mp4`, `--ffmpeg-location`·`--js-runtimes deno:…` 로 도구 위치를 준다. 한 번에 하나씩 차례로.
- 취소·실패 뒤에는 그 작업이 시작된 뒤 생긴 임시 파일(.part·.ytdl·.f137.mp4 등)만 지운다.
- 도구: yt-dlp `releases/latest/download/yt-dlp.exe`, FFmpeg `yt-dlp/FFmpeg-Builds … ffmpeg-master-latest-win64-gpl-shared.zip`(bin 의 ffmpeg·ffprobe·dll 만), Deno `deno-x86_64-pc-windows-msvc.zip`(deno.exe). 윈도우 인터넷 설정의 프록시를 따른다.

## 개발
```
./build.sh 1.1                 # go vet·test 뒤 dist/유튜브MP4저장_v1.1.exe (GOOS=windows, -H=windowsgui)
go test ./...                  # 인자·진행률(실제 yt-dlp 출력)·오류 문구·주소·프록시·임시 파일 정리
YTFAKE_REAL=<yt-dlp 경로> node test/e2e.js   # 화면 시험(리눅스 빌드 + 시험 서버 + 진짜 yt-dlp·ffmpeg 로 합치기)
node tools/icon.js             # web/icon.svg → winres/icon.ico, 그다음 rsrc 로 rsrc_windows_amd64.syso
```
- 화면 시험은 유튜브에 접속하지 않는다: `test/fake-ytdlp.py` 가 주소마다 상황(봇 확인·삭제·유튜브 변경·느린 받기·재생목록)을 만들고, 받기와 합치기는 진짜 yt-dlp 에 `--load-info-json` 으로 시험 서버의 H.264·AAC 파일을 받게 한다.
- 시험 모드(`-test`)는 파일·폴더 열기를 하지 않고 기록만, `-tools-base` 로 도구 배포 주소를 바꾼다.

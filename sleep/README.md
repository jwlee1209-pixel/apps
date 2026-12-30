# 단잠 길잡이

자다 깼을 때 유튜브를 켜는 대신, 까만 화면을 두 번 두드리면 느린 이야기가 나오고 저절로 꺼지는 잠 도우미. 코골이를 이 기기 안에서 듣고, 저녁에 할 일과 아침 기록, 진료 때 보여 줄 Word 요약을 만든다.

- 웹 판: https://jwlee1209-pixel.github.io/apps/sleep/ (설치형 웹앱). 휴대폰에 설치하는 화면: https://jwlee1209-pixel.github.io/apps/sleep/?add=home
- 마이크·화면 켜 두기·설치가 https 주소에서만 되므로 파일 하나로 여는 판은 만들지 않는다.
- 진단이나 치료를 하지 않는다. 무호흡은 검사와 치료가 먼저라는 말을 첫 화면과 진료 화면에 둔다.

## 하는 일

| 때 | 하는 일 | 파일 |
|---|---|---|
| 저녁 | 눕는 때에서 거꾸로 센 할 일(커피·국물·술·물·불빛·화장실·옆으로 눕기), 이번 주에 해 볼 것 하나 | `core/20-prep.js` `core/30-goal.js` `js/40-home.js` |
| 밤 | 까만 화면으로 켜 둠. 두 번 두드리면 바로 소리, 한 번이면 단추 셋(다시 잠들기·화장실·잠이 안 와요). 시각은 보여 주지 않음 | `js/30-night.js` |
| 밤 | 이야기 일곱 편·낱말 그림·몸 힘 빼기·숨 고르기(목소리 둘), 이 기기 안에서 만드는 소리 여섯. 정한 때에 천천히 작아져 꺼짐 | `js/10-sound.js` `core/50-synth.js` `audio/` |
| 밤 | 코골이와 10~90초 끊겼다 이어진 곳을 셈. 짧은 소리 도막만 14일 동안 남김 | `js/20-ear.js` `ear/ear-worker.js` |
| 아침 | 30초 기록(밤에 누른 것이 채워져 있음), 깨우기(고르면) | `js/50-morning.js` |
| 낮 | 지난 밤들, 무엇이 잠을 바꿨는지 견주기, 진료용 Word 요약, 근거와 출처 | `js/60-log.js` `core/40-stats.js` `core/7*.js` `js/70-care.js` `core/60-facts.js` |

## 만들고 시험하기

```
node build.js                        # dist/web/sleep
node test/lint.js                    # 화면 코드의 null, 겹친 함수 이름
TZ=Asia/Seoul node test/unit.js      # 화면 없이 도는 부분
NODE_PATH=/opt/npm-tools/node_modules LC_ALL=C.UTF-8 TZ=Asia/Seoul node test/e2e.js   # 크롬으로 처음부터 끝까지(4분쯤)
node build.js --pages ../docs/sleep  # 올릴 폴더로
```

- 시험용 밤(`test/fake.js`)과 코골이 소리(`test/snore.js`)는 지어낸 것이다. 실제 사람의 기록이나 녹음을 넣지 않는다.
- 실행기 `ort.mjs`·`ort.bin` 은 `nihongo/src/asr` 의 것을 빌드할 때 읽는다. 여기서 고치지 않는다.
- 화면 글을 고치면 `tools/font.py`(제목 글꼴에 담는 글자), 아이콘은 `tools/icons.py`, QR 은 `tools/qr.py`.
- 이야기 글을 고치면 `python3 tools/voice.py <id> --voice=f,m`. 목소리 하나에 7~10분쯤 걸린다. 받아쓰기로 견주어 잘못 읽은 줄은 다시 읽힌다.

## 바꾸지 말 것

- 저장 이름: localStorage `danjam.v1`·`danjam.on`·`danjam.a2hs.v1`, IndexedDB `danjam`(nights·clips), Cache `danjam-audio`·`danjam-ear`·`sleep-v…`. 바꾸면 쌓인 기록이 안 보인다.
- ‘끊겼다 이어진 수’를 무호흡이나 AHI 라고 부르지 않는다. 숨을 쉬었는지는 소리로 알 수 없다. 적게 나와도 무호흡이 없다는 뜻이 아니라고 적는다.
- 소리는 밤새 틀지 않는다. 앱이 소리를 내는 동안은 코골이를 세지 않는다.
- 마이크는 `echoCancellation`·`noiseSuppression`·`autoGainControl` 을 모두 끈다. 켜면 휴대폰이 코골이를 잡음으로 보고 지운다.
- 통역 앱들과의 마이크 약속: BroadcastChannel `interp-mic`, `{ take }`·`{ gave }`.
- 숨을 참으라고 하지 않고, 누워 있는 시간을 줄이라고 하지 않는다.

## 코골이를 얼마나 맞게 세나

공개 녹음으로 잰 것이다(앱에는 들어 있지 않다). 방의 소음은 -62dB 로 두었다.

| 시험 | 결과 |
|---|---|
| ESC-50 코골이 40개를 40초씩, 보통 크기(-35dB) | 40개 모두 셈. 작게(-45dB) 34개, 아주 작게(-52dB) 19개 |
| ESC-50 다른 소리 1,960개를 5초마다 되풀이(가장 가혹한 시험) | 42개를 코골이로 잘못 셈(그 가운데 21개는 숨소리) |
| 끊긴 길이 12·20·40·70·85초 | 96~100% 셈, 길이 차이 0.07초. 5·8초와 100초 넘는 것은 세지 않음(정한 대로) |
| 이 앱의 이야기 목소리 451초 | 코골이로 센 것 0초 |

실제 침실에서, 휴대폰마다 다른 마이크로 어떤지는 재지 못했다. 코를 거의 골지 않는 무호흡은 세지 못한다.

## 출처

`src/ear/NOTICE.txt` 에 모두 적었다: YAMNet(Apache 2.0), ONNX Runtime Web(MIT), 고운바탕(OFL), Supertonic 3 목소리(합성 목소리라고 앱에 밝힘).

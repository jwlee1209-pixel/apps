#!/usr/bin/env bash
# 길잡이 비서 윈도우 실행 파일 만들기:  ./build.sh 1.0  →  dist/길잡이비서_v1.0.exe
# Node 22 SEA(단일 실행 파일): esbuild 로 한 파일 → SEA blob → 공식 node.exe(OpenJS 서명 확인한 것) 에 주입
set -euo pipefail
cd "$(dirname "$0")"
VER="${1:?판 번호를 주세요(예: 1.0)}"
NODE_VER=22.23.5
NODE_SHA=247e9693d316da9857e44990e5e11709f596f18112251b8026ec6eed80bdf38a
[ "$(node -v)" = "v$NODE_VER" ] || { echo "Node v$NODE_VER 로 만들어야 합니다(지금 $(node -v))"; exit 1; }
mkdir -p .cache build dist
SRC=.cache/node-win-x64-$NODE_VER.exe
if [ ! -f "$SRC" ]; then
  tmp=$(mktemp -d)
  (cd "$tmp" && npm pack "node-win-x64@$NODE_VER" >/dev/null && tar xzf "node-win-x64-$NODE_VER.tgz" package/bin/node.exe)
  cp "$tmp/package/bin/node.exe" "$SRC"
  rm -rf "$tmp"
fi
echo "$NODE_SHA  $SRC" | sha256sum -c --quiet -
sed -i "s/^const VERSION = '.*';/const VERSION = '$VER';/" src/core.js
npx esbuild src/entry.js --bundle --platform=node --target=node22 --format=cjs --outfile=build/agent.js --log-level=warning --legal-comments=none
printf '{ "main": "build/agent.js", "output": "build/sea-prep.blob", "disableExperimentalSEAWarning": true, "useSnapshot": false, "useCodeCache": false }\n' > build/sea-config.json
node --experimental-sea-config build/sea-config.json
# 순서: postject(공식 node.exe 에 주입) → resedit(서명 떼기·아이콘·버전) → 창 없는 프로그램으로
cp "$SRC" build/injected.exe
npx postject build/injected.exe NODE_SEA_BLOB build/sea-prep.blob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2 2>&1 | grep -v "signature seems corrupted" || true
node scripts/pe.js prepare build/injected.exe build/gilnavi.exe assets/icon.ico "$VER"
node scripts/pe.js gui build/gilnavi.exe
python3 -I scripts/check-exe.py build/gilnavi.exe build/sea-prep.blob | grep -E "SEA blob|version|cert|subsystem"
node scripts/pe.js info build/gilnavi.exe
cp build/gilnavi.exe "dist/길잡이비서_v$VER.exe"
echo "만듦: dist/길잡이비서_v$VER.exe"

#!/bin/sh
# 윈도우용 exe 만들기: ./build.sh 1.0  →  dist/유튜브MP4저장_v1.0.exe
# 아이콘을 바꿨으면 먼저: node tools/icon.js && rsrc -manifest winres/app.manifest -ico winres/icon.ico -arch amd64 -o rsrc_windows_amd64.syso
set -e
cd "$(dirname "$0")"
VER="${1:-1.0}"
go vet ./...
GOOS=windows GOARCH=amd64 go vet ./...
go test ./...
mkdir -p dist
OUT="dist/유튜브MP4저장_v${VER}.exe"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H=windowsgui -X main.appVersion=${VER}" -o "$OUT" .
ls -l "$OUT"

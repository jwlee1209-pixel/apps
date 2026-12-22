package main

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

// 받는 데 쓰는 도구 세 가지. 모두 각 프로젝트의 GitHub 공식 배포본
type toolSpec struct {
	Key    string
	Name   string
	Role   string
	URL    string
	Zip    bool
	SizeMB int    // 화면에 보여 줄 대략의 크기
	Main   string // 확인용 실행 파일 이름
}

const (
	urlYtdlp  = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
	urlFfmpeg = "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl-shared.zip"
	urlDeno   = "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip"
)

var exeExt = func() string {
	if runtime.GOOS == "windows" {
		return ".exe"
	}
	return ""
}()

func (a *App) toolSpecs() []toolSpec {
	u1, u2, u3 := urlYtdlp, urlDeno, urlFfmpeg
	if a.toolsBase != "" { // 시험: 같은 이름으로 다른 곳에서
		u1, u2, u3 = a.toolsBase+"yt-dlp"+exeExt, a.toolsBase+"deno.zip", a.toolsBase+"ffmpeg.zip"
	}
	return []toolSpec{
		{Key: "ytdlp", Name: "yt-dlp", Role: "유튜브 주소에서 영상을 찾아 받습니다", URL: u1, SizeMB: 24, Main: "yt-dlp" + exeExt},
		{Key: "deno", Name: "Deno", Role: "유튜브가 거는 보안 문제(자바스크립트)를 풉니다", URL: u2, Zip: true, SizeMB: 43, Main: "deno" + exeExt},
		{Key: "ffmpeg", Name: "FFmpeg", Role: "따로 받은 영상과 소리를 MP4 하나로 합칩니다", URL: u3, Zip: true, SizeMB: 92, Main: "ffmpeg" + exeExt},
	}
}

// 그 도구의 실행 파일
func (s toolSpec) exes() []string {
	if s.Key == "ffmpeg" {
		return []string{"ffmpeg" + exeExt, "ffprobe" + exeExt}
	}
	return []string{s.Main}
}

// zip 안에서 꺼낼 파일
func wantFromZip(key, name string) bool {
	base := strings.ToLower(path.Base(name))
	switch key {
	case "deno":
		return base == "deno"+exeExt
	case "ffmpeg":
		if !strings.Contains(strings.ToLower(name), "bin/") {
			return false
		}
		return base == "ffmpeg"+exeExt || base == "ffprobe"+exeExt || (exeExt != "" && strings.HasSuffix(base, ".dll"))
	}
	return false
}

type ToolInfo struct {
	Key     string `json:"key"`
	Name    string `json:"name"`
	Role    string `json:"role"`
	SizeMB  int    `json:"sizeMB"`
	URL     string `json:"url"`
	Ok      bool   `json:"ok"`
	Bad     bool   `json:"bad"` // 파일은 있는데 실행되지 않음(망가짐)
	Version string `json:"version"`
}

type SetupState struct {
	Running bool   `json:"running"`
	Again   bool   `json:"again"` // 망가진 도구를 다시 받는 중(처음 준비가 아님)
	Step    string `json:"step"`  // 지금 받는 도구 이름
	Phase   string `json:"phase"` // down | unzip
	Done    int64  `json:"done"`
	Total   int64  `json:"total"`
	Error   string `json:"error"`
	Detail  string `json:"detail"`
}

type Tools struct {
	a        *App
	mu       sync.Mutex
	versions map[string]string
	bad      map[string]bool
	setup    SetupState
	updating bool
	client   *http.Client
}

func newTools(a *App) *Tools {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.Proxy = proxyFunc()
	tr.ResponseHeaderTimeout = 30 * time.Second
	return &Tools{a: a, versions: map[string]string{}, bad: map[string]bool{}, client: &http.Client{Transport: tr}}
}

func (t *Tools) path(name string) string { return filepath.Join(t.a.binDir, name) }

func (t *Tools) has(spec toolSpec) bool {
	for _, exe := range spec.exes() {
		if st, err := os.Stat(t.path(exe)); err != nil || st.Size() == 0 {
			return false
		}
	}
	return true
}

func (t *Tools) ready() bool {
	for _, s := range t.a.toolSpecs() {
		if !t.has(s) {
			return false
		}
	}
	return true
}

func (t *Tools) busy() bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.setup.Running || t.updating
}

func (t *Tools) info() ([]ToolInfo, SetupState, bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	var out []ToolInfo
	for _, s := range t.a.toolSpecs() {
		out = append(out, ToolInfo{Key: s.Key, Name: s.Name, Role: s.Role, SizeMB: s.SizeMB, URL: s.URL, Ok: t.has(s), Bad: t.bad[s.Key], Version: t.versions[s.Key]})
	}
	return out, t.setup, t.updating
}

// 프로그램을 켤 때: 도구가 있으면 버전을 읽고, yt-dlp 가 사흘 넘게 묵었으면 조용히 업데이트
func (t *Tools) startup() {
	t.settleOld() // 도구를 다시 받는 중에 꺼졌으면 쓰던 것을 되돌린다
	if !t.ready() {
		return
	}
	go func() {
		t.readVersions()
		t.a.mu.Lock()
		stale := time.Since(t.a.settings.LastUpdate) > 72*time.Hour
		t.a.mu.Unlock()
		if stale {
			t.update(false)
		}
	}()
}

func (t *Tools) readVersions() {
	for _, s := range t.a.toolSpecs() {
		if t.has(s) {
			t.try(s)
		}
	}
}

// 도구를 실행해 판을 읽고, 실행되는지 적어 둔다(파일이 있어도 망가졌을 수 있다).
// 너무 오래 걸리면(느린 PC·백신 검사) 망가졌다고 보지 않는다
func (t *Tools) try(s toolSpec) bool {
	const limit = 20 * time.Second
	arg, ver, ok := "--version", "", true
	if s.Key == "ffmpeg" {
		arg = "-version"
	}
	for i, exe := range s.exes() {
		start := time.Now()
		out, err := runQuiet(limit, t.path(exe), arg)
		if err != nil {
			if time.Since(start) < limit {
				ok = false
			}
			continue
		}
		if i == 0 {
			ver = firstLine(out)
			ver = strings.TrimPrefix(ver, "ffmpeg version ")
			ver = strings.TrimPrefix(ver, "deno ")
			if f := strings.Fields(ver); len(f) > 0 {
				ver = f[0]
			}
		}
	}
	t.mu.Lock()
	t.versions[s.Key], t.bad[s.Key] = ver, !ok
	t.mu.Unlock()
	if !ok {
		log.Printf("도구가 실행되지 않음: %s", s.Name)
	}
	return ok
}

func (t *Tools) runs(key string) bool {
	for _, s := range t.a.toolSpecs() {
		if s.Key == key {
			return t.try(s)
		}
	}
	return true
}

// ── 첫 준비: 없는 도구를 차례로 받는다 ──
// renew 가 있으면(‘도구 다시 받기’) 그 도구와, 실행되지 않는 다른 도구를 치우고 새로 받는다.
// 치우면 준비 화면이 나와 받는 모습이 보인다. 받지 못하면: 망가진 것은 거기서 다시 시도, 멀쩡하던 것은 되돌린다
func (t *Tools) startSetup(renew string) bool {
	if !t.claimSetup(renew) {
		return false
	}
	go t.doSetup(renew)
	return true
}

func (t *Tools) claimSetup(renew string) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.setup.Running {
		return false
	}
	t.setup = SetupState{Running: true, Again: renew != "" || t.setup.Again && t.setup.Error != ""}
	return true
}

func (t *Tools) doSetup(renew string) {
	var err error
	var renewed []string
	if renew != "" {
		renewed, err = t.dropBroken(renew)
	}
	if err == nil {
		err = t.runSetup()
	}
	kept := t.settleOld()
	t.mu.Lock()
	again := t.setup.Again
	t.setup.Running = false
	if err != nil {
		t.setup.Error = "도구를 받지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요. 회사 보안망에서 GitHub 를 막으면 아래 주소에서 직접 받아 도구 폴더에 넣을 수 있습니다."
		t.setup.Detail = err.Error()
		log.Printf("준비 실패: %v", err)
	}
	t.mu.Unlock()
	if err != nil {
		if t.ready() { // 쓰던 도구가 그대로 있으면 준비 화면이 나오지 않으니 알림으로
			msg := "도구를 새로 받지 못했습니다. "
			if kept {
				msg = "도구를 새로 받지 못해 쓰던 것을 그대로 둡니다. "
			}
			t.readVersions()
			t.a.setNotice("err", msg+err.Error())
			t.a.kick()
		}
		return
	}
	t.readVersions()
	t.a.mu.Lock()
	t.a.settings.LastUpdate = time.Now()
	t.a.saveSettingsLocked()
	t.a.mu.Unlock()
	if again {
		t.a.toolsRenewed(renewed)
	}
	t.a.kick()
}

// 다시 받을 도구를 치운다. 망가진 것은 지우고, 실행되는 것은 이름만 바꿔 둔다(받지 못하면 되돌린다). 돌려주는 것은 그 이름들
func (t *Tools) dropBroken(renew string) (names []string, err error) {
	for { // 받는 중·줄이는 중·업데이트 중이면 끝난 뒤에(실행 중인 파일은 지울 수 없다)
		t.mu.Lock()
		updating := t.updating
		t.mu.Unlock()
		if !updating && !t.a.anyRunning() {
			break
		}
		select {
		case <-t.a.quit:
			return nil, errors.New("끝내는 중")
		case <-time.After(300 * time.Millisecond):
		}
	}
	for _, s := range t.a.toolSpecs() {
		works := t.has(s) && t.try(s)
		if s.Key != renew && (works || !t.has(s)) {
			continue
		}
		for _, exe := range s.exes() {
			p := t.path(exe)
			for i := 0; ; i++ {
				if works {
					os.Remove(p + ".old")
					err = os.Rename(p, p+".old")
				} else {
					err = os.Remove(p)
				}
				if err == nil || os.IsNotExist(err) {
					break
				}
				if i >= 20 {
					return nil, fmt.Errorf("%s 를 지우지 못했습니다: %w", exe, err)
				}
				time.Sleep(200 * time.Millisecond) // 막 끝난 프로그램이 놓을 때까지(윈도우)
			}
		}
		t.mu.Lock()
		delete(t.versions, s.Key)
		delete(t.bad, s.Key)
		t.mu.Unlock()
		names = append(names, s.Name)
		log.Printf("도구 다시 받기: %s", s.Name)
	}
	return names, nil
}

// 치워 둔 도구(.old): 새 도구가 다 갖춰졌으면 지우고, 아니면 되돌린다. 되돌렸으면 true
func (t *Tools) settleOld() (kept bool) {
	for _, s := range t.a.toolSpecs() {
		ok := t.has(s)
		for _, exe := range s.exes() {
			old := t.path(exe + ".old")
			if !fileExists(old) {
				continue
			}
			if ok {
				os.Remove(old)
			} else if replaceFile(old, t.path(exe)) == nil {
				kept = true
			}
		}
	}
	return kept
}

// 도구를 다시 받은 뒤: 도구 때문에 실패한 카드의 글을 바꾸고 알린다
func (a *App) toolsRenewed(names []string) {
	a.mu.Lock()
	for _, j := range a.jobs {
		if j.State == "error" && j.Hint == "setup" {
			j.Err, j.Detail, j.Hint, j.Tool = "도구를 새로 받았습니다. 다시 해 보세요.", "", "", ""
		}
	}
	a.mu.Unlock()
	what := "도구를"
	if len(names) > 0 {
		what = strings.Join(names, "·") + " 도구를"
	}
	a.setNotice("ok", what+" 새로 받았습니다. 목록에서 다시 해 보세요")
}

func (t *Tools) runSetup() error {
	if err := os.MkdirAll(t.a.binDir, 0o755); err != nil {
		return err
	}
	for _, s := range t.a.toolSpecs() {
		if t.has(s) {
			continue
		}
		t.mu.Lock()
		t.setup.Step, t.setup.Phase, t.setup.Done, t.setup.Total = s.Name, "down", 0, int64(s.SizeMB)<<20
		t.mu.Unlock()
		if err := t.fetch(s); err != nil {
			return fmt.Errorf("%s: %w", s.Name, err)
		}
	}
	return nil
}

type countWriter struct {
	t *Tools
	n int64
}

func (c *countWriter) Write(p []byte) (int, error) {
	c.n += int64(len(p))
	c.t.mu.Lock()
	c.t.setup.Done = c.n
	c.t.mu.Unlock()
	return len(p), nil
}

func (t *Tools) fetch(s toolSpec) error {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() {
		select {
		case <-t.a.quit:
			cancel()
		case <-ctx.Done():
		}
	}()
	req, _ := http.NewRequestWithContext(ctx, "GET", s.URL, nil)
	req.Header.Set("User-Agent", "YtMp4Saver/"+appVersion)
	res, err := t.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return fmt.Errorf("HTTP %d (%s)", res.StatusCode, s.URL)
	}
	if res.ContentLength > 0 {
		t.mu.Lock()
		t.setup.Total = res.ContentLength
		t.mu.Unlock()
	}
	tmp := t.path(s.Key + ".download")
	f, err := os.Create(tmp)
	if err != nil {
		return err
	}
	_, err = io.Copy(io.MultiWriter(f, &countWriter{t: t}), res.Body)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	defer os.Remove(tmp)
	if err != nil {
		return err
	}
	if res.ContentLength > 0 {
		if st, _ := os.Stat(tmp); st == nil || st.Size() != res.ContentLength {
			return errors.New("받다가 끊겼습니다")
		}
	}
	if !s.Zip {
		if exeExt != "" && !isPE(tmp) {
			return errors.New("받은 파일이 실행 파일이 아닙니다")
		}
		return replaceFile(tmp, t.path(s.Main))
	}
	t.mu.Lock()
	t.setup.Phase = "unzip"
	t.mu.Unlock()
	return t.unzip(s, tmp)
}

func (t *Tools) unzip(s toolSpec, zipPath string) error {
	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return fmt.Errorf("압축 파일이 손상됐습니다: %w", err)
	}
	defer zr.Close()
	found := false
	for _, f := range zr.File {
		if f.FileInfo().IsDir() || !wantFromZip(s.Key, f.Name) {
			continue
		}
		base := path.Base(f.Name)
		rc, err := f.Open()
		if err != nil {
			return err
		}
		tmp := t.path(base + ".new")
		out, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
		if err != nil {
			rc.Close()
			return err
		}
		_, err = io.Copy(out, rc)
		rc.Close()
		if cerr := out.Close(); err == nil {
			err = cerr
		}
		if err != nil {
			os.Remove(tmp)
			return err
		}
		if err := replaceFile(tmp, t.path(base)); err != nil {
			return err
		}
		if strings.EqualFold(base, s.Main) {
			found = true
		}
	}
	if !found {
		return fmt.Errorf("압축 파일 안에 %s 가 없습니다", s.Main)
	}
	return nil
}

func replaceFile(src, dst string) error {
	os.Remove(dst)
	if err := os.Rename(src, dst); err != nil {
		return err
	}
	return os.Chmod(dst, 0o755)
}

func isPE(p string) bool {
	f, err := os.Open(p)
	if err != nil {
		return false
	}
	defer f.Close()
	b := make([]byte, 2)
	_, err = io.ReadFull(f, b)
	return err == nil && b[0] == 'M' && b[1] == 'Z'
}

// ── yt-dlp 업데이트(유튜브가 바뀌면 yt-dlp 도 며칠 안에 고쳐 나온다) ──
func (t *Tools) update(manual bool) {
	spec := t.a.toolSpecs()[0]
	t.mu.Lock()
	if t.updating || t.setup.Running || !t.has(spec) {
		t.mu.Unlock()
		return
	}
	t.updating = true
	before := t.versions["ytdlp"]
	t.mu.Unlock()
	defer func() {
		t.mu.Lock()
		t.updating = false
		t.mu.Unlock()
	}()
	if manual {
		t.a.mu.Lock() // 받는 중이면 끝난 뒤에(실행 중인 파일은 바꿀 수 없다)
		for t.a.activeJobLocked() {
			t.a.mu.Unlock()
			time.Sleep(time.Second)
			t.a.mu.Lock()
		}
		t.a.mu.Unlock()
	}
	out, err := runQuiet(3*time.Minute, t.path(spec.Main), "-U")
	log.Printf("yt-dlp -U: %v %s", err, strings.TrimSpace(out))
	t.readVersions()
	t.mu.Lock()
	after := t.versions["ytdlp"]
	t.mu.Unlock()
	t.a.mu.Lock()
	if err == nil {
		t.a.settings.LastUpdate = time.Now()
		t.a.saveSettingsLocked()
	}
	t.a.mu.Unlock()
	if !manual {
		if err == nil && after != "" && after != before {
			t.a.setNotice("ok", "yt-dlp 를 "+after+" 판으로 업데이트했습니다")
		}
		return
	}
	switch {
	case err != nil:
		t.a.setNotice("err", "yt-dlp 를 업데이트하지 못했습니다. 인터넷 연결을 확인하세요")
	case after != "" && after != before:
		t.a.setNotice("ok", "yt-dlp 를 "+after+" 판으로 업데이트했습니다")
	default:
		t.a.setNotice("ok", "yt-dlp 가 이미 최신("+after+")입니다")
	}
}

// 창 없이 실행하고 출력 전체를 돌려준다
func runQuiet(timeout time.Duration, name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, name, args...)
	hideWindow(cmd)
	cmd.Env = append(os.Environ(), "PYTHONIOENCODING=utf-8", "PYTHONUTF8=1")
	var buf bytes.Buffer
	cmd.Stdout, cmd.Stderr = &buf, &buf
	err := cmd.Run()
	return buf.String(), err
}

func firstLine(s string) string {
	s = strings.TrimSpace(s)
	if i := strings.IndexAny(s, "\r\n"); i >= 0 {
		return strings.TrimSpace(s[:i])
	}
	return s
}

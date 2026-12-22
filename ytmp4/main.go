// 유튜브 MP4 저장: 유튜브 영상을 MP4 파일로 받는 윈도우 프로그램.
//
// 받는 일은 yt-dlp(공개 도구, 유튜브가 바뀌면 자주 업데이트됨)에 맡기고,
// 이 프로그램은 127.0.0.1 에만 열리는 작은 웹 서버로 한국어 화면을 띄워
// 주소 붙여넣기·화질 고르기·진행률·오류 안내·도구 설치와 업데이트를 맡는다.
// 도구(yt-dlp·ffmpeg·deno)는 처음 실행할 때 각 프로젝트의 GitHub 공식 배포본을 받아
// %LOCALAPPDATA%\YtMp4Saver\bin 에 둔다.
package main

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"
)

var appVersion = "1.3" // 빌드할 때 -ldflags "-X main.appVersion=…"

//go:embed web
var webFS embed.FS

type Notice struct {
	Kind string `json:"kind"` // ok | warn | err
	Text string `json:"text"`
	At   int64  `json:"at"`
}

type App struct {
	mu        sync.Mutex
	dataDir   string
	binDir    string
	token     string
	port      int
	settings  Settings
	tools     *Tools
	jobs      []*Job
	nextID    int
	lastSeen  time.Time
	byeAt     time.Time
	notice    *Notice
	testMode  bool
	opened    []string // 시험용: 열기·보여 주기 요청 기록
	wake      chan struct{}
	quit      chan struct{}
	quitOnce  sync.Once
	idle      time.Duration
	toolsBase string
	histMu    sync.Mutex
	hist      map[string]Media // 받은 기록(place.go)
}

func main() {
	dataFlag := flag.String("data", "", "설정·도구를 둘 폴더(기본: %LOCALAPPDATA%\\YtMp4Saver)")
	portFlag := flag.Int("port", 0, "고정 포트(시험용, 기본: 빈 포트)")
	noBrowser := flag.Bool("no-browser", false, "브라우저를 열지 않음(시험용)")
	testMode := flag.Bool("test", false, "시험 모드: 폴더 열기 등을 실제로 하지 않고 기록만")
	toolsBase := flag.String("tools-base", "", "도구를 받을 주소(시험용)")
	idle := flag.Duration("idle", 10*time.Minute, "화면이 닫힌 뒤 저절로 끝나기까지")
	flag.Parse()

	dataDir := *dataFlag
	if dataDir == "" {
		base, err := os.UserCacheDir() // 윈도우: %LOCALAPPDATA%
		if err != nil {
			base = os.TempDir()
		}
		dataDir = filepath.Join(base, "YtMp4Saver")
	}
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		fatal("설정 폴더를 만들 수 없습니다: " + err.Error())
	}
	logf, _ := os.OpenFile(filepath.Join(dataDir, "log.txt"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if logf != nil {
		if st, err := logf.Stat(); err == nil && st.Size() > 2<<20 { // 2MB 넘으면 새로
			logf.Truncate(0)
		}
		log.SetOutput(logf)
	}
	log.Printf("시작 v%s", appVersion)

	// 이미 켜져 있으면 그 화면만 다시 연다
	if !*noBrowser {
		if url, ok := existingInstance(dataDir); ok {
			openBrowser(url)
			return
		}
	}

	a := &App{
		dataDir:   dataDir,
		binDir:    filepath.Join(dataDir, "bin"),
		token:     randHex(16),
		testMode:  *testMode,
		wake:      make(chan struct{}, 1),
		quit:      make(chan struct{}),
		idle:      *idle,
		toolsBase: *toolsBase,
		lastSeen:  time.Now(),
	}
	a.settings = loadSettings(dataDir)
	a.tools = newTools(a)
	a.tidyShrinkFiles()
	a.loadHistory()
	a.tidyStage()

	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *portFlag))
	if err != nil {
		fatal("프로그램을 시작하지 못했습니다: " + err.Error())
	}
	a.port = ln.Addr().(*net.TCPAddr).Port
	url := fmt.Sprintf("http://127.0.0.1:%d/#t=%s", a.port, a.token)
	writeInstance(dataDir, a.port, a.token)
	log.Printf("화면 주소 http://127.0.0.1:%d/", a.port)

	srv := &http.Server{Handler: a.routes(), ReadHeaderTimeout: 10 * time.Second}
	go srv.Serve(ln)
	go a.worker()
	go a.idleWatch()
	a.tools.startup()

	if *noBrowser {
		fmt.Printf("READY %d %s\n", a.port, a.token) // 시험 도구가 읽는 줄
	} else {
		openBrowser(url)
	}

	<-a.quit
	a.stopAllJobs()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	srv.Shutdown(ctx)
	cancel()
	for i := 0; i < 30 && a.anyRunning(); i++ { // 멈춘 작업이 임시 폴더를 지울 때까지(길어도 3초)
		time.Sleep(100 * time.Millisecond)
	}
	time.Sleep(300 * time.Millisecond) // 멈춘 ffmpeg 가 파일을 놓을 때까지
	os.RemoveAll(a.uploadsDir())       // 끌어다 놓아 가져온 파일
	removeInstance(dataDir, a.port)
	log.Printf("끝")
}

func (a *App) shutdown() { a.quitOnce.Do(func() { close(a.quit) }) }

// 화면이 닫혔으면(요청이 끊기면) 받는 중인 일이 없을 때 스스로 끝난다
func (a *App) idleWatch() {
	t := time.NewTicker(2 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-a.quit:
			return
		case <-t.C:
		}
		a.mu.Lock()
		busy := a.busyLocked()
		seen, bye := a.lastSeen, a.byeAt
		a.mu.Unlock()
		if busy {
			continue
		}
		if !bye.IsZero() && !seen.After(bye) && time.Since(bye) > 4*time.Second {
			log.Printf("화면을 닫아 끝냄")
			a.shutdown()
			return
		}
		if time.Since(seen) > a.idle {
			log.Printf("오래 쓰지 않아 끝냄")
			a.shutdown()
			return
		}
	}
}

func (a *App) busyLocked() bool {
	if a.tools.busy() {
		return true
	}
	for _, j := range a.jobs {
		if j.State == "wait" || j.State == "run" {
			return true
		}
	}
	return false
}

func (a *App) anyRunning() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.activeJobLocked()
}

func (a *App) setNotice(kind, text string) {
	a.mu.Lock()
	a.notice = &Notice{Kind: kind, Text: text, At: time.Now().UnixMilli()}
	a.mu.Unlock()
}

// ── 한 번에 하나만 켜기 ──
type instanceInfo struct {
	Port  int    `json:"port"`
	Token string `json:"token"`
}

func existingInstance(dataDir string) (string, bool) {
	b, err := os.ReadFile(filepath.Join(dataDir, "instance.json"))
	if err != nil {
		return "", false
	}
	var in instanceInfo
	if json.Unmarshal(b, &in) != nil || in.Port == 0 {
		return "", false
	}
	req, _ := http.NewRequest("GET", fmt.Sprintf("http://127.0.0.1:%d/api/ping", in.Port), nil)
	req.Header.Set("X-Token", in.Token)
	c := &http.Client{Timeout: 1500 * time.Millisecond, Transport: &http.Transport{Proxy: nil}}
	res, err := c.Do(req)
	if err != nil {
		return "", false
	}
	res.Body.Close()
	if res.StatusCode != 200 || res.Header.Get("X-App") != "ytmp4" {
		return "", false
	}
	return fmt.Sprintf("http://127.0.0.1:%d/#t=%s", in.Port, in.Token), true
}

func writeInstance(dataDir string, port int, token string) {
	b, _ := json.Marshal(instanceInfo{Port: port, Token: token})
	os.WriteFile(filepath.Join(dataDir, "instance.json"), b, 0o600)
}

func removeInstance(dataDir string, port int) {
	p := filepath.Join(dataDir, "instance.json")
	b, err := os.ReadFile(p)
	if err != nil {
		return
	}
	var in instanceInfo
	if json.Unmarshal(b, &in) == nil && in.Port == port {
		os.Remove(p)
	}
}

func randHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%x", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

func fatal(msg string) {
	log.Print(msg)
	showError("유튜브 MP4 저장", msg)
	os.Exit(1)
}

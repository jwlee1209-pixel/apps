package main

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

func (a *App) routes() http.Handler {
	mux := http.NewServeMux()
	page := a.guard(false, a.handlePage)
	mux.HandleFunc("GET /{$}", page)
	mux.HandleFunc("GET /icon.svg", a.guard(false, a.handleStatic("web/icon.svg", "image/svg+xml")))
	mux.HandleFunc("GET /favicon.ico", a.guard(false, a.handleStatic("web/icon.svg", "image/svg+xml")))
	mux.HandleFunc("GET /api/ping", a.guard(true, func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) }))
	mux.HandleFunc("GET /api/state", a.guard(true, a.handleState))
	mux.HandleFunc("POST /api/setup", a.guard(true, a.handleSetup))
	mux.HandleFunc("POST /api/update", a.guard(true, func(w http.ResponseWriter, r *http.Request) {
		go a.tools.update(true)
		writeJSON(w, map[string]any{"ok": true})
	}))
	mux.HandleFunc("POST /api/jobs", a.guard(true, a.handleAddJobs))
	mux.HandleFunc("POST /api/jobs/{id}/{action}", a.guard(true, a.handleJobAction))
	mux.HandleFunc("POST /api/jobs/clear", a.guard(true, a.handleClear))
	mux.HandleFunc("POST /api/folder", a.guard(true, a.handleSetFolder))
	mux.HandleFunc("POST /api/folder/pick", a.guard(true, a.handlePickFolder))
	mux.HandleFunc("POST /api/folder/open", a.guard(true, a.handleOpenFolder))
	mux.HandleFunc("POST /api/tools/open", a.guard(true, func(w http.ResponseWriter, r *http.Request) {
		os.MkdirAll(a.binDir, 0o755)
		a.open("folder", a.binDir)
		writeJSON(w, map[string]any{"ok": true})
	}))
	mux.HandleFunc("POST /api/quality", a.guard(true, a.handleQuality))
	a.shrinkRoutes(mux)
	mux.HandleFunc("POST /api/quit", a.guard(true, func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]any{"ok": true})
		go func() { time.Sleep(300 * time.Millisecond); a.shutdown() }()
	}))
	// 탭을 닫을 때(sendBeacon 은 머리글을 못 붙여 주소에 표를 싣는다)
	mux.HandleFunc("POST /api/bye", a.guard(false, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("t") != a.token {
			http.Error(w, "forbidden", 403)
			return
		}
		a.mu.Lock()
		a.byeAt = time.Now()
		a.mu.Unlock()
		w.WriteHeader(204)
	}))
	if a.testMode {
		mux.HandleFunc("GET /api/test/opened", a.guard(true, func(w http.ResponseWriter, r *http.Request) {
			a.mu.Lock()
			defer a.mu.Unlock()
			writeJSON(w, a.opened)
		}))
	}
	return mux
}

// 127.0.0.1 로 들어온 요청만(다른 이름으로 위장한 DNS 리바인딩 막기), API 는 표(X-Token)가 맞아야
func (a *App) guard(needToken bool, h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		host := r.Host
		if host != fmt.Sprintf("127.0.0.1:%d", a.port) && host != fmt.Sprintf("localhost:%d", a.port) {
			http.Error(w, "forbidden", 403)
			return
		}
		if needToken && r.Header.Get("X-Token") != a.token {
			http.Error(w, "forbidden", 403)
			return
		}
		w.Header().Set("X-App", "ytmp4")
		w.Header().Set("Cache-Control", "no-store")
		a.mu.Lock()
		a.lastSeen = time.Now()
		a.mu.Unlock()
		h(w, r)
	}
}

func (a *App) handlePage(w http.ResponseWriter, r *http.Request) {
	b, err := fs.ReadFile(webFS, "web/index.html")
	if err != nil {
		http.Error(w, "page missing", 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	img := "'self' https: data:"
	if a.testMode {
		img += " http:" // 시험 서버의 썸네일
	}
	w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src "+img+"; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
	w.Header().Set("Referrer-Policy", "no-referrer")
	page := strings.Replace(string(b), "__VERSION__", appVersion, -1)
	w.Write([]byte(page))
}

func (a *App) handleStatic(name, ctype string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		b, err := fs.ReadFile(webFS, name)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", ctype)
		w.Write(b)
	}
}

func (a *App) handleState(w http.ResponseWriter, r *http.Request) {
	tools, setup, updating := a.tools.info()
	ready := a.tools.ready()
	a.mu.Lock()
	jobs := make([]Job, 0, len(a.jobs))
	for _, j := range a.jobs {
		c := *j
		c.cmd = nil
		jobs = append(jobs, c)
	}
	out := map[string]any{
		"version":  appVersion,
		"ready":    ready,
		"tools":    tools,
		"setup":    setup,
		"updating": updating,
		"binDir":   a.binDir,
		"settings": a.settings,
		"jobs":     jobs,
		"notice":   a.notice,
		"os":       osName(),
	}
	a.mu.Unlock()
	writeJSON(w, out)
}

// 도구 받기. tool 이 있으면(실패한 카드의 ‘도구 다시 받기’) 그 도구를 지우고 새로 받는다
func (a *App) handleSetup(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Tool string `json:"tool"`
	}
	json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&req)
	renew := ""
	for _, s := range a.toolSpecs() {
		if s.Key == req.Tool {
			renew = s.Key
		}
	}
	wait := renew != "" && a.anyRunning()
	started := a.tools.startSetup(renew)
	writeJSON(w, map[string]any{"ok": true, "wait": started && wait})
}

type addReq struct {
	URLs     []string `json:"urls"`
	Format   string   `json:"format"`
	Quality  string   `json:"quality"`
	Playlist bool     `json:"playlist"`
}

func (a *App) handleAddJobs(w http.ResponseWriter, r *http.Request) {
	var req addReq
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&req) != nil {
		http.Error(w, "bad request", 400)
		return
	}
	f, q := req.Format, req.Quality
	if f != "mp3" {
		f = "mp4"
	}
	if f == "mp3" && !aqualities[q] {
		q = "192"
	} else if f == "mp4" && !qualities[q] {
		q = "1080"
	}
	added, bad := 0, []string{}
	a.mu.Lock()
	a.byeAt = time.Time{}
	a.rememberLocked(f, q)
	seen := map[string]bool{}
	for _, raw := range req.URLs {
		u := cleanURL(raw)
		if u == "" {
			if strings.TrimSpace(raw) != "" {
				bad = append(bad, strings.TrimSpace(raw))
			}
			continue
		}
		if seen[u] || a.hasPendingLocked(u, f, q) {
			continue // 같은 주소·형식·화질을 두 번 넣지 않는다(MP4 와 MP3, 다른 화질은 따로)
		}
		seen[u] = true
		a.nextID++
		a.jobs = append(a.jobs, &Job{ID: a.nextID, URL: u, Format: f, Quality: q, Playlist: (req.Playlist && isPlaylistURL(u)) || isPurePlaylist(u), Folder: a.settings.Folder, State: "wait"})
		added++
	}
	a.mu.Unlock()
	a.kick()
	writeJSON(w, map[string]any{"added": added, "bad": bad})
}

// 고른 형식·화질을 다음에도 쓰게 기억
func (a *App) rememberLocked(f, q string) {
	old := a.settings
	a.settings.Format = f
	if f == "mp3" {
		a.settings.AQuality = q
	} else {
		a.settings.Quality = q
	}
	if a.settings != old {
		a.saveSettingsLocked()
	}
}

func (a *App) hasPendingLocked(u, f, q string) bool {
	for _, j := range a.jobs {
		if j.URL == u && j.Format == f && j.Quality == q && (j.State == "wait" || j.State == "run") {
			return true
		}
	}
	return false
}

// 주소 정리: http(s) 만, 앞뒤 공백·꺾쇠 제거. youtu.be·쇼츠·모바일 주소는 yt-dlp 가 그대로 안다
func cleanURL(s string) string {
	s = strings.TrimSpace(s)
	s = strings.Trim(s, "<>\"'")
	if !strings.HasPrefix(s, "http://") && !strings.HasPrefix(s, "https://") {
		if strings.HasPrefix(s, "www.") || strings.HasPrefix(s, "youtube.com") || strings.HasPrefix(s, "m.youtube.com") || strings.HasPrefix(s, "youtu.be/") {
			s = "https://" + s
		} else {
			return ""
		}
	}
	u, err := url.Parse(s)
	if err != nil || u.Host == "" || strings.ContainsAny(s, " \t") {
		return ""
	}
	return u.String()
}

// 영상 없이 재생목록만 가리키는 주소(youtube.com/playlist?list=…): 들어 있는 영상을 모두 받는다
func isPurePlaylist(s string) bool {
	u, err := url.Parse(s)
	return err == nil && strings.HasSuffix(u.Path, "/playlist") && u.Query().Get("list") != ""
}

func isPlaylistURL(s string) bool {
	u, err := url.Parse(s)
	return err == nil && u.Query().Get("list") != ""
}

func (a *App) handleJobAction(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(r.PathValue("id"))
	action := r.PathValue("action")
	a.mu.Lock()
	var j *Job
	idx := -1
	for i, x := range a.jobs {
		if x.ID == id {
			j, idx = x, i
		}
	}
	if j == nil {
		a.mu.Unlock()
		http.Error(w, "not found", 404)
		return
	}
	var openKind, openPath, drop string
	switch action {
	case "shrink": // 받은 MP4 를 줄이기(지금 고른 줄이기 방식으로)
		if j.Kind == "shrink" || j.State != "done" || j.Format == "mp3" || j.Playlist || len(j.Files) == 0 {
			a.mu.Unlock()
			writeJSON(w, map[string]any{"ok": false, "error": "줄일 수 있는 영상이 아닙니다"})
			return
		}
		src := j.Files[len(j.Files)-1]
		if !fileExists(src) {
			a.mu.Unlock()
			writeJSON(w, map[string]any{"ok": false, "error": "파일이 없습니다. 옮기거나 지웠는지 확인하세요."})
			return
		}
		opt := a.settings.shrinkOpt()
		if !a.pendingShrinkLocked(src, opt) {
			a.addShrinkLocked(src, opt)
		}
	case "cancel":
		if j.State == "wait" {
			j.State = "cancel"
		} else if j.State == "run" {
			j.canceled = true
			if j.cmd != nil {
				killTree(j.cmd)
			}
		}
	case "retry":
		if (j.State == "error" || j.State == "cancel") && j.Kind == "shrink" {
			a.jobs[idx] = &Job{ID: j.ID, Kind: "shrink", Src: j.Src, Opt: j.Opt, Upload: j.Upload, Title: j.Title, Folder: filepath.Dir(j.Src), State: "wait"}
		} else if j.State == "error" || j.State == "cancel" {
			nj := &Job{ID: j.ID, URL: j.URL, Format: j.Format, Quality: j.Quality, Playlist: j.Playlist, Folder: a.settings.Folder, State: "wait"}
			a.jobs[idx] = nj
		}
	case "remove":
		if j.State != "run" {
			a.jobs = append(a.jobs[:idx], a.jobs[idx+1:]...)
			if j.Upload {
				drop = j.Src
			}
		}
	case "reveal", "play":
		if j.Kind == "shrink" && len(j.Files) == 0 { // 줄이지 않은 것: 원래 파일
			openKind, openPath = action, j.Src
			if j.Upload {
				openKind, openPath = "folder", a.settings.Folder
			}
		} else if len(j.Files) > 0 {
			openKind, openPath = action, j.Files[len(j.Files)-1]
			if j.Playlist && action == "reveal" {
				openKind, openPath = "folder", filepath.Dir(openPath)
			}
		} else {
			openKind, openPath = "folder", j.Folder
		}
	default:
		a.mu.Unlock()
		http.Error(w, "bad action", 400)
		return
	}
	a.mu.Unlock()
	if drop != "" {
		a.dropUpload(drop)
	}
	if openKind != "" {
		if !fileExists(openPath) && openKind != "folder" {
			writeJSON(w, map[string]any{"ok": false, "error": "파일이 없습니다. 옮기거나 지웠는지 확인하세요."})
			return
		}
		a.open(openKind, openPath)
	}
	a.kick()
	writeJSON(w, map[string]any{"ok": true})
}

func (a *App) handleClear(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	keep, drops := []*Job{}, []string{}
	for _, j := range a.jobs {
		if j.State == "wait" || j.State == "run" {
			keep = append(keep, j)
		} else if j.Upload {
			drops = append(drops, j.Src)
		}
	}
	a.jobs = keep
	a.mu.Unlock()
	for _, p := range drops {
		a.dropUpload(p)
	}
	writeJSON(w, map[string]any{"ok": true})
}

func (a *App) setFolder(dir string) error {
	dir = strings.TrimSpace(strings.Trim(dir, "\""))
	if dir == "" || !filepath.IsAbs(dir) {
		return fmt.Errorf("폴더 경로를 C:\\로 시작하는 전체 경로로 적어 주세요")
	}
	dir = filepath.Clean(dir)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("그 폴더를 만들 수 없습니다")
	}
	probe := filepath.Join(dir, ".ytmp4-write-test")
	if err := os.WriteFile(probe, []byte("x"), 0o644); err != nil {
		return fmt.Errorf("그 폴더에는 파일을 저장할 수 없습니다")
	}
	os.Remove(probe)
	a.mu.Lock()
	a.settings.Folder = dir
	a.saveSettingsLocked()
	a.mu.Unlock()
	return nil
}

func (a *App) handleSetFolder(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Folder string `json:"folder"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req) != nil {
		http.Error(w, "bad request", 400)
		return
	}
	if err := a.setFolder(req.Folder); err != nil {
		writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	writeJSON(w, map[string]any{"ok": true})
}

func (a *App) handlePickFolder(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	cur := a.settings.Folder
	a.mu.Unlock()
	dir, err := pickFolder(cur)
	if err != nil {
		writeJSON(w, map[string]any{"ok": false, "unavailable": true})
		return
	}
	if dir == "" {
		writeJSON(w, map[string]any{"ok": false})
		return
	}
	if err := a.setFolder(dir); err != nil {
		writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	writeJSON(w, map[string]any{"ok": true, "folder": dir})
}

func (a *App) handleOpenFolder(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	dir := a.settings.Folder
	a.mu.Unlock()
	os.MkdirAll(dir, 0o755)
	a.open("folder", dir)
	writeJSON(w, map[string]any{"ok": true})
}

func (a *App) handleQuality(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Format  string `json:"format"`
		Quality string `json:"quality"`
	}
	json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&req)
	f := req.Format
	if f != "mp3" {
		f = "mp4"
	}
	if (f == "mp3" && aqualities[req.Quality]) || (f == "mp4" && qualities[req.Quality]) {
		a.mu.Lock()
		a.rememberLocked(f, req.Quality)
		a.mu.Unlock()
	}
	writeJSON(w, map[string]any{"ok": true})
}

// 파일·폴더 열기(시험 모드에서는 기록만)
func (a *App) open(kind, p string) {
	if a.testMode {
		a.mu.Lock()
		a.opened = append(a.opened, kind+":"+p)
		a.mu.Unlock()
		return
	}
	var err error
	switch kind {
	case "reveal":
		err = revealFile(p)
	case "play":
		err = openPath(p)
	default:
		err = openPath(p)
	}
	if err != nil {
		a.setNotice("err", "열지 못했습니다: "+p)
	}
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(v)
}

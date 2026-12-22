package main

// 동영상 줄이기 API: 파일 고르기·정보 읽기(줄일 계획 미리 보기)·끌어다 놓은 파일 가져오기·줄이기·미리 보기 그림
import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func (a *App) shrinkRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/tab", a.guard(true, a.handleTab))
	mux.HandleFunc("POST /api/shrink/opt", a.guard(true, a.handleShrinkOpt))
	mux.HandleFunc("POST /api/files/pick", a.guard(true, a.handlePickFiles))
	mux.HandleFunc("POST /api/files/probe", a.guard(true, a.handleProbe))
	mux.HandleFunc("POST /api/upload", a.guard(true, a.handleUpload))
	mux.HandleFunc("POST /api/upload/discard", a.guard(true, a.handleDiscard))
	mux.HandleFunc("POST /api/shrink", a.guard(true, a.handleShrink))
	// <img> 는 머리글을 못 붙여 주소에 표를 싣는다
	mux.HandleFunc("GET /api/thumb", a.guard(false, a.handleThumb))
}

func (a *App) handleTab(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Tab string `json:"tab"`
	}
	json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&req)
	a.mu.Lock()
	if req.Tab == "shrink" || req.Tab == "dl" {
		if a.settings.Tab != req.Tab {
			a.settings.Tab = req.Tab
			a.saveSettingsLocked()
		}
	}
	a.mu.Unlock()
	writeJSON(w, map[string]any{"ok": true})
}

// 고른 줄이기 방식을 다음에도
func (a *App) rememberShrinkLocked(o ShrinkOpt) {
	o = o.norm()
	old := a.settings
	a.settings.ShrinkMode, a.settings.ShrinkMB, a.settings.ShrinkQ = o.Mode, o.MB, o.Q
	if a.settings != old {
		a.saveSettingsLocked()
	}
}

func (a *App) handleShrinkOpt(w http.ResponseWriter, r *http.Request) {
	var o ShrinkOpt
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&o) != nil {
		http.Error(w, "bad request", 400)
		return
	}
	a.mu.Lock()
	a.rememberShrinkLocked(o)
	a.mu.Unlock()
	writeJSON(w, map[string]any{"ok": true})
}

func (a *App) handlePickFiles(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	cur := a.settings.ShrinkDir
	if cur == "" {
		cur = a.settings.Folder
	}
	a.mu.Unlock()
	paths, err := pickFiles(cur)
	if err != nil {
		writeJSON(w, map[string]any{"ok": false, "unavailable": true})
		return
	}
	if len(paths) == 0 {
		writeJSON(w, map[string]any{"ok": false})
		return
	}
	a.mu.Lock()
	if d := filepath.Dir(paths[0]); d != a.settings.ShrinkDir {
		a.settings.ShrinkDir = d
		a.saveSettingsLocked()
	}
	a.mu.Unlock()
	writeJSON(w, map[string]any{"ok": true, "paths": paths})
}

// 탐색기의 ‘경로로 복사’는 따옴표가 붙는다
func cleanPath(p string) string {
	p = strings.TrimSpace(p)
	p = strings.Trim(p, "\"'")
	if p == "" || !filepath.IsAbs(p) {
		return ""
	}
	return filepath.Clean(p)
}

type probeItem struct {
	Probe
	Err     string `json:"err,omitempty"`
	Plan    *Plan  `json:"plan,omitempty"`
	PlanErr string `json:"planErr,omitempty"`
	Upload  bool   `json:"upload"`
}

func (a *App) handleProbe(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Paths []string  `json:"paths"`
		Opt   ShrinkOpt `json:"opt"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&req) != nil {
		http.Error(w, "bad request", 400)
		return
	}
	if !a.tools.ready() {
		writeJSON(w, map[string]any{"items": []probeItem{}, "error": "도구가 아직 준비되지 않았습니다"})
		return
	}
	items := []probeItem{}
	checked, broken := false, false
	for _, raw := range req.Paths {
		p := cleanPath(raw)
		if p == "" {
			items = append(items, probeItem{Probe: Probe{Path: raw, Name: strings.TrimSpace(raw)}, Err: "C:\\ 로 시작하는 전체 경로가 아닙니다"})
			continue
		}
		pr, err := a.probe(p)
		it := probeItem{Probe: pr, Upload: a.isUpload(p)}
		if err != nil {
			it.Err = err.Error()
			if !checked && fileExists(p) { // 파일이 아니라 도구가 망가졌을 수도 있다
				checked, broken = true, !a.tools.runs("ffmpeg")
			}
			if broken && fileExists(p) {
				it.Err = ffBroken + " 화면 맨 아래 ‘도구 다시 받기’를 누르세요"
			}
		} else if pl, perr := planShrink(pr, req.Opt); perr != nil {
			it.PlanErr = perr.Error()
		} else {
			it.Plan = &pl
		}
		items = append(items, it)
	}
	writeJSON(w, map[string]any{"items": items})
}

func (a *App) handleUpload(w http.ResponseWriter, r *http.Request) {
	name := r.URL.Query().Get("name")
	body := http.MaxBytesReader(w, r.Body, 64<<30)
	p, err := a.saveUpload(name, body)
	if err != nil {
		msg := "파일을 가져오지 못했습니다"
		if strings.Contains(strings.ToLower(err.Error()), "space") {
			msg = "디스크 공간이 모자라 파일을 가져오지 못했습니다"
		}
		writeJSON(w, map[string]any{"ok": false, "error": msg})
		return
	}
	writeJSON(w, map[string]any{"ok": true, "path": p})
}

func (a *App) handleDiscard(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Path string `json:"path"`
	}
	json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req)
	if a.isUpload(req.Path) {
		a.dropUpload(req.Path)
	}
	writeJSON(w, map[string]any{"ok": true})
}

func (a *App) handleShrink(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Paths []string  `json:"paths"`
		Opt   ShrinkOpt `json:"opt"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&req) != nil {
		http.Error(w, "bad request", 400)
		return
	}
	opt := req.Opt.norm()
	added, bad := 0, []string{}
	a.mu.Lock()
	a.byeAt = time.Time{}
	a.rememberShrinkLocked(opt)
	for _, raw := range req.Paths {
		p := cleanPath(raw)
		if p == "" || !fileExists(p) {
			bad = append(bad, strings.TrimSpace(raw))
			continue
		}
		if a.pendingShrinkLocked(p, opt) {
			continue
		}
		a.addShrinkLocked(p, opt)
		added++
	}
	a.mu.Unlock()
	a.kick()
	writeJSON(w, map[string]any{"added": added, "bad": bad})
}

func (a *App) pendingShrinkLocked(p string, o ShrinkOpt) bool {
	for _, j := range a.jobs {
		if j.Kind == "shrink" && j.Src == p && j.Opt == o && (j.State == "wait" || j.State == "run") {
			return true
		}
	}
	return false
}

func (a *App) addShrinkLocked(p string, o ShrinkOpt) *Job {
	a.nextID++
	j := &Job{ID: a.nextID, Kind: "shrink", Src: p, Opt: o, Upload: a.isUpload(p), Title: filepath.Base(p), Folder: filepath.Dir(p), State: "wait"}
	a.jobs = append(a.jobs, j)
	return j
}

func (a *App) handleThumb(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	if q.Get("t") != a.token {
		http.Error(w, "forbidden", 403)
		return
	}
	p := cleanPath(q.Get("p"))
	if p == "" || !a.tools.ready() {
		http.NotFound(w, r)
		return
	}
	f, err := a.thumbFor(p)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	b, err := os.ReadFile(f)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	w.Write(b)
}

// 프로그램을 켤 때: 지난번에 가져온 파일은 지우고, 오래된 미리 보기 그림도 정리
func (a *App) tidyShrinkFiles() {
	os.RemoveAll(a.uploadsDir())
	dir := filepath.Join(a.dataDir, "thumbs")
	ents, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range ents {
		if info, err := e.Info(); err == nil && time.Since(info.ModTime()) > 30*24*time.Hour {
			os.Remove(filepath.Join(dir, e.Name()))
		}
	}
}

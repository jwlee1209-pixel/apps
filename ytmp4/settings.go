package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"time"
)

type Settings struct {
	Folder     string    `json:"folder"`
	Format     string    `json:"format"`     // mp4 | mp3
	Quality    string    `json:"quality"`    // MP4 화질
	AQuality   string    `json:"aquality"`   // MP3 음질(kbps)
	LastUpdate time.Time `json:"lastUpdate"` // yt-dlp 를 마지막으로 업데이트(확인)한 때
	// 동영상 줄이기(v1.2)
	ShrinkMode string `json:"shrinkMode"` // kakao | cloud | size | quality
	ShrinkMB   int    `json:"shrinkMB"`   // 크기 정하기(MB)
	ShrinkQ    string `json:"shrinkQ"`    // 화질 정하기: high | mid | low
	ShrinkDir  string `json:"shrinkDir"`  // 파일 고르기 창이 처음 열 폴더
	Tab        string `json:"tab"`        // dl(유튜브 받기) | shrink(동영상 줄이기)
}

func (s Settings) shrinkOpt() ShrinkOpt {
	return ShrinkOpt{Mode: s.ShrinkMode, MB: s.ShrinkMB, Q: s.ShrinkQ}.norm()
}

var qualities = map[string]bool{"1080": true, "720": true, "480": true, "360": true, "best": true}
var aqualities = map[string]bool{"320": true, "192": true, "128": true}

func loadSettings(dataDir string) Settings {
	s := Settings{}
	if b, err := os.ReadFile(filepath.Join(dataDir, "settings.json")); err == nil {
		json.Unmarshal(b, &s)
	}
	if !qualities[s.Quality] {
		s.Quality = "1080"
	}
	if !aqualities[s.AQuality] {
		s.AQuality = "192"
	}
	if s.Format != "mp3" {
		s.Format = "mp4"
	}
	if s.Folder == "" || !filepath.IsAbs(s.Folder) {
		s.Folder = defaultSaveDir()
	}
	o := s.shrinkOpt()
	s.ShrinkMode, s.ShrinkMB, s.ShrinkQ = o.Mode, o.MB, o.Q
	if s.Tab != "shrink" {
		s.Tab = "dl"
	}
	return s
}

func (a *App) saveSettingsLocked() {
	b, _ := json.MarshalIndent(a.settings, "", "  ")
	tmp := filepath.Join(a.dataDir, "settings.json.tmp")
	if os.WriteFile(tmp, b, 0o644) == nil {
		os.Rename(tmp, filepath.Join(a.dataDir, "settings.json"))
	}
}

// 기본 저장 위치: 다운로드 폴더(없으면 홈 폴더)
func defaultSaveDir() string {
	if d := downloadsDir(); d != "" {
		return d
	}
	if h, err := os.UserHomeDir(); err == nil {
		return filepath.Join(h, "Downloads")
	}
	return "."
}

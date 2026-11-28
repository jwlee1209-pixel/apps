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

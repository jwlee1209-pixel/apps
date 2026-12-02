//go:build !windows

package main

import (
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
)

// 윈도우가 아닌 곳: 개발·시험용(실제 배포는 윈도우 exe)
func osName() string { return runtime.GOOS }

func hideWindow(cmd *exec.Cmd) { cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true} }

func lowPriority(cmd *exec.Cmd) {}

func killTree(cmd *exec.Cmd) {
	if cmd == nil || cmd.Process == nil {
		return
	}
	if syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL) != nil {
		cmd.Process.Kill()
	}
}

func openBrowser(u string) error { return exec.Command("xdg-open", u).Start() }
func openPath(p string) error    { return exec.Command("xdg-open", p).Start() }
func revealFile(p string) error  { return exec.Command("xdg-open", filepath.Dir(p)).Start() }

// 시험: YTMP4_TEST_PICK 이 있으면 그 폴더를 고른 것으로, "unavailable" 이면 창을 못 띄운 것으로
func pickFolder(cur string) (string, error) {
	v := os.Getenv("YTMP4_TEST_PICK")
	if f := os.Getenv("YTMP4_TEST_PICK_FILE"); f != "" { // 시험 중에 바꿀 수 있게 파일로도
		b, _ := os.ReadFile(f)
		v = strings.TrimSpace(string(b))
	}
	switch v {
	case "":
		return "", errors.New("폴더 고르기 창 없음")
	case "unavailable":
		return "", errors.New("막힘")
	case "cancel":
		return "", nil
	default:
		return v, nil
	}
}

// 시험: YTMP4_TEST_PICK_FILES_FILE 의 줄마다 경로(cancel·unavailable 은 그대로)
func pickFiles(cur string) ([]string, error) {
	b, _ := os.ReadFile(os.Getenv("YTMP4_TEST_PICK_FILES_FILE"))
	v := strings.TrimSpace(string(b))
	switch v {
	case "", "unavailable":
		return nil, errors.New("막힘")
	case "cancel":
		return nil, nil
	}
	var ps []string
	for _, l := range strings.Split(v, "\n") {
		if l = strings.TrimSpace(l); l != "" {
			ps = append(ps, l)
		}
	}
	return ps, nil
}

func downloadsDir() string {
	if h, err := os.UserHomeDir(); err == nil {
		return filepath.Join(h, "Downloads")
	}
	return ""
}

func showError(title, msg string) { fmt.Fprintln(os.Stderr, title+": "+msg) }

func proxyFunc() func(*http.Request) (*url.URL, error) { return http.ProxyFromEnvironment }

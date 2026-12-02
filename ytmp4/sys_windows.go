//go:build windows

package main

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"unicode/utf16"
	"unsafe"
)

const createNoWindow = 0x08000000

var (
	shell32                  = syscall.NewLazyDLL("shell32.dll")
	ole32                    = syscall.NewLazyDLL("ole32.dll")
	user32                   = syscall.NewLazyDLL("user32.dll")
	procSHGetKnownFolderPath = shell32.NewProc("SHGetKnownFolderPath")
	procShellExecuteW        = shell32.NewProc("ShellExecuteW")
	procCoTaskMemFree        = ole32.NewProc("CoTaskMemFree")
	procCoInitializeEx       = ole32.NewProc("CoInitializeEx")
	procCoUninitialize       = ole32.NewProc("CoUninitialize")
	procMessageBoxW          = user32.NewProc("MessageBoxW")
)

// 다운로드 폴더 {374DE290-123F-4565-9164-39C4925E467B}
var folderIDDownloads = syscall.GUID{Data1: 0x374DE290, Data2: 0x123F, Data3: 0x4565, Data4: [8]byte{0x91, 0x64, 0x39, 0xC4, 0x92, 0x5E, 0x46, 0x7B}}

func osName() string { return "windows" }

// 콘솔 프로그램(yt-dlp·ffmpeg·deno·powershell)을 검은 창 없이 실행
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
}

// 동영상 줄이기(ffmpeg)는 ‘보통 아래’ 우선순위로: 줄이는 동안에도 컴퓨터를 쓸 수 있게
func lowPriority(cmd *exec.Cmd) {
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.CreationFlags |= 0x00004000 // BELOW_NORMAL_PRIORITY_CLASS
}

// yt-dlp 가 띄운 ffmpeg 까지 함께 끝낸다
func killTree(cmd *exec.Cmd) {
	if cmd == nil || cmd.Process == nil {
		return
	}
	k := exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(cmd.Process.Pid))
	hideWindow(k)
	if k.Run() != nil {
		cmd.Process.Kill()
	}
}

func shellOpen(target string) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if hr, _, _ := procCoInitializeEx.Call(0, 0x2|0x4); hr == 0 || hr == 1 { // APARTMENTTHREADED | DISABLE_OLE1DDE
		defer procCoUninitialize.Call()
	}
	verb, _ := syscall.UTF16PtrFromString("open")
	file, err := syscall.UTF16PtrFromString(target)
	if err != nil {
		return err
	}
	r, _, _ := procShellExecuteW.Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(file)), 0, 0, 1)
	if r <= 32 {
		return fmt.Errorf("ShellExecute 실패 %d", r)
	}
	return nil
}

func openBrowser(u string) error { return shellOpen(u) }
func openPath(p string) error    { return shellOpen(p) }

// 탐색기에서 파일을 골라 둔 채로 연다
func revealFile(p string) error {
	cmd := exec.Command("explorer.exe")
	cmd.SysProcAttr = &syscall.SysProcAttr{CmdLine: `explorer.exe /select,"` + p + `"`}
	return cmd.Start()
}

// 폴더 고르기 창(PowerShell 의 FolderBrowserDialog). 회사 보안 설정으로 막히면 오류 → 화면에서 직접 입력
const pickScript = `Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = '영상을 저장할 폴더를 고르세요'
$d.ShowNewFolderButton = $true
if ($env:YTMP4_CUR -and (Test-Path -LiteralPath $env:YTMP4_CUR)) { $d.SelectedPath = $env:YTMP4_CUR }
$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
$r = $d.ShowDialog($owner)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
if ($r -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write('PICK:' + $d.SelectedPath) } else { [Console]::Out.Write('CANCEL') }`

func pickFolder(cur string) (string, error) {
	enc := utf16.Encode([]rune(pickScript))
	b := make([]byte, len(enc)*2)
	for i, v := range enc {
		b[i*2], b[i*2+1] = byte(v), byte(v>>8)
	}
	cmd := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-EncodedCommand", base64.StdEncoding.EncodeToString(b))
	hideWindow(cmd)
	cmd.Env = append(os.Environ(), "YTMP4_CUR="+cur)
	out, err := cmd.Output()
	s := strings.TrimSpace(strings.TrimPrefix(string(out), "\ufeff")) // 혹시 붙는 BOM 은 떼고
	switch {
	case strings.HasPrefix(s, "PICK:"):
		return strings.TrimPrefix(s, "PICK:"), nil
	case s == "CANCEL":
		return "", nil
	case err != nil:
		return "", err
	}
	return "", fmt.Errorf("폴더 고르기 창을 열 수 없습니다")
}

// 줄일 동영상 고르기 창(PowerShell 의 OpenFileDialog, 여러 개). 고른 경로는 한 줄에 하나씩
const pickFilesScript = `Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = '줄일 동영상을 고르세요(여러 개 고를 수 있습니다)'
$d.Filter = '동영상|*.mp4;*.m4v;*.mov;*.mkv;*.avi;*.wmv;*.webm;*.flv;*.ts;*.mts;*.m2ts;*.3gp;*.mpg;*.mpeg|모든 파일|*.*'
$d.Multiselect = $true
if ($env:YTMP4_CUR -and (Test-Path -LiteralPath $env:YTMP4_CUR)) { $d.InitialDirectory = $env:YTMP4_CUR }
$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
$r = $d.ShowDialog($owner)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
if ($r -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write('PICK:' + ($d.FileNames -join [char]10)) } else { [Console]::Out.Write('CANCEL') }`

func pickFiles(cur string) ([]string, error) {
	enc := utf16.Encode([]rune(pickFilesScript))
	b := make([]byte, len(enc)*2)
	for i, v := range enc {
		b[i*2], b[i*2+1] = byte(v), byte(v>>8)
	}
	cmd := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-EncodedCommand", base64.StdEncoding.EncodeToString(b))
	hideWindow(cmd)
	cmd.Env = append(os.Environ(), "YTMP4_CUR="+cur)
	out, err := cmd.Output()
	s := strings.TrimSpace(strings.TrimPrefix(string(out), "\ufeff")) // 혹시 붙는 BOM 은 떼고
	switch {
	case strings.HasPrefix(s, "PICK:"):
		var ps []string
		for _, l := range strings.Split(strings.TrimPrefix(s, "PICK:"), "\n") {
			if l = strings.TrimSpace(l); l != "" {
				ps = append(ps, l)
			}
		}
		return ps, nil
	case s == "CANCEL":
		return nil, nil
	case err != nil:
		return nil, err
	}
	return nil, fmt.Errorf("파일 고르기 창을 열 수 없습니다")
}

func downloadsDir() string {
	var p *uint16
	r, _, _ := procSHGetKnownFolderPath.Call(uintptr(unsafe.Pointer(&folderIDDownloads)), 0, 0, uintptr(unsafe.Pointer(&p)))
	if r != 0 || p == nil {
		return ""
	}
	defer procCoTaskMemFree.Call(uintptr(unsafe.Pointer(p)))
	n := 0
	for ptr := unsafe.Pointer(p); *(*uint16)(ptr) != 0; n++ {
		ptr = unsafe.Add(ptr, 2)
	}
	return syscall.UTF16ToString(unsafe.Slice(p, n))
}

func showError(title, msg string) {
	t, _ := syscall.UTF16PtrFromString(title)
	m, _ := syscall.UTF16PtrFromString(msg)
	procMessageBoxW.Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x10)
}

// 도구를 받을 때 쓸 프록시: 환경 변수 → 윈도우 인터넷 설정(회사망)
func proxyFunc() func(*http.Request) (*url.URL, error) {
	sys := systemProxy()
	return func(r *http.Request) (*url.URL, error) {
		if u, err := http.ProxyFromEnvironment(r); u != nil || err != nil {
			return u, err
		}
		h := r.URL.Hostname()
		if sys != nil && h != "127.0.0.1" && h != "localhost" {
			return sys, nil
		}
		return nil, nil
	}
}

func systemProxy() *url.URL {
	var h syscall.Handle
	key, _ := syscall.UTF16PtrFromString(`Software\Microsoft\Windows\CurrentVersion\Internet Settings`)
	if syscall.RegOpenKeyEx(syscall.HKEY_CURRENT_USER, key, 0, syscall.KEY_READ, &h) != nil {
		return nil
	}
	defer syscall.RegCloseKey(h)
	var typ uint32
	var enable uint32
	n := uint32(4)
	name, _ := syscall.UTF16PtrFromString("ProxyEnable")
	if syscall.RegQueryValueEx(h, name, nil, &typ, (*byte)(unsafe.Pointer(&enable)), &n) != nil || enable == 0 {
		return nil
	}
	buf := make([]uint16, 1024)
	n = uint32(len(buf) * 2)
	name, _ = syscall.UTF16PtrFromString("ProxyServer")
	if syscall.RegQueryValueEx(h, name, nil, &typ, (*byte)(unsafe.Pointer(&buf[0])), &n) != nil {
		return nil
	}
	return parseProxyServer(syscall.UTF16ToString(buf))
}

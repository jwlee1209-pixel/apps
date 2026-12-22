package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestBuildArgs(t *testing.T) {
	j := &Job{URL: "https://www.youtube.com/watch?v=abc", Quality: "720", Folder: "/v"}
	a := strings.Join(buildArgs(j, "/bin", true), "\n")
	for _, want := range []string{"lang,res:720,vcodec:h264,quality,fps,+hdr,acodec:aac", "--merge-output-format\nmp4", "--js-runtimes\ndeno:" + filepath.Join("/bin", "deno"+exeExt), "--no-playlist", "-o\n%(title).150B.%(ext)s", "-P\n/v", "--\nhttps://www.youtube.com/watch?v=abc"} {
		if !strings.Contains(a, want) {
			t.Errorf("인자에 %q 없음:\n%s", want, a)
		}
	}
	if !strings.HasSuffix(a, "--\nhttps://www.youtube.com/watch?v=abc") {
		t.Error("주소는 맨 끝, -- 뒤에")
	}
	j2 := &Job{URL: "https://www.youtube.com/playlist?list=PL", Quality: "best", Folder: "/v", Playlist: true}
	b := strings.Join(buildArgs(j2, "/bin", false), "\n")
	if strings.Contains(b, "--js-runtimes") || !strings.Contains(b, "--yes-playlist") || !strings.Contains(b, "--ignore-errors") || !strings.Contains(b, "vcodec:vp9") || !strings.Contains(b, "%(playlist_index&{:03d} |)s") {
		t.Errorf("재생목록·최고 화질 인자:\n%s", b)
	}
	if !strings.Contains(strings.Join(buildArgs(&Job{Quality: "??"}, "/b", false), " "), "res:1080") {
		t.Error("모르는 화질은 1080p")
	}
}

// 실제 yt-dlp 2026.11.23 이 낸 줄(오프라인 합치기 시험에서 받아 적음)
var realLines = []string{
	`[info]{"id": "abc123", "title": "\ub9d0 \uccb4\uace0 \uc7ac\ub294 \ubc95", "uploader": "\uc2dc\ud5d8 \ucc44\ub110", "duration": 6, "thumbnail": "http://x/t.jpg", "width": 1920, "height": 1080, "vcodec": "avc1.640028", "acodec": "mp4a.40.2", "format_id": "137+140"}`,
	`[dl]abc123|137|downloading|1024|79847|NA|NA|NA`,
	`[dl]abc123|137|downloading|40000|79847|NA|1048576.5|12`,
	`[dl]abc123|137|finished|79847|79847|NA|3906298.452049362|NA`,
	`[dl]abc123|140|downloading|1024|97275|NA|NA|NA`,
	`[dl]abc123|140|finished|97275|97275|NA|31539959.925788496|NA`,
	`[done]"C:\\Users\\a\\Downloads\\\ub9d0 \uccb4\uace0 \uc7ac\ub294 \ubc95.mp4"`,
}

func TestBuildArgsMP3(t *testing.T) {
	j := &Job{URL: "https://youtu.be/abc", Format: "mp3", Quality: "320", Folder: "/m", stage: "/m/.ytmp4-000000"}
	a := strings.Join(buildArgs(j, "/bin", true), " ")
	for _, want := range []string{"-f ba/b -x --audio-format mp3 --audio-quality 320K --embed-metadata --embed-thumbnail", "-P /m/.ytmp4-000000 ", "--no-playlist -o %(autonumber)d/%(title).150B.%(ext)s", "-- https://youtu.be/abc"} {
		if !strings.Contains(a, want) {
			t.Errorf("MP3 인자에 %q 없음:\n%s", want, a)
		}
	}
	if strings.Contains(a, "--merge-output-format") || strings.Contains(a, "-S ") {
		t.Error("MP3 는 영상 화질 인자 없이")
	}
	if !strings.Contains(strings.Join(buildArgs(&Job{Format: "mp3", Quality: "1080"}, "/b", false), " "), "--audio-quality 192K") {
		t.Error("모르는 음질은 192kbps")
	}
}

func TestMP3Progress(t *testing.T) {
	j := &Job{State: "run", Format: "mp3"}
	j.onLine(`[info]{"id": "a", "title": "A", "format_id": "251", "acodec": "opus"}`)
	j.onLine(`[dl]a|251|downloading|500|1000|NA|2048|3`)
	if j.Stage != "single" || j.Pct < 45 || j.Pct > 50 {
		t.Errorf("소리 받는 중: %s %.1f", j.Stage, j.Pct)
	}
	j.onLine(`[dl]a|251|finished|1000|1000|NA|NA|NA`)
	if j.Stage != "merge" || j.Pct != 98 {
		t.Errorf("MP3 로 바꾸는 중: %s %.1f", j.Stage, j.Pct)
	}
	j.onLine(`[done]"/m/A.mp3"`)
	if j.Pct != 100 || len(j.Files) != 1 {
		t.Errorf("끝: %.1f %v", j.Pct, j.Files)
	}
}

func TestPendingByFormat(t *testing.T) {
	a := &App{jobs: []*Job{{URL: "u", Format: "mp4", Quality: "1080", State: "run"}}}
	if !a.hasPendingLocked("u", "mp4", "1080") || a.hasPendingLocked("u", "mp3", "192") || a.hasPendingLocked("u", "mp4", "720") {
		t.Error("같은 주소라도 MP4 와 MP3, 다른 화질은 따로")
	}
}

func TestSettingsDefaults(t *testing.T) {
	d := t.TempDir()
	os.WriteFile(filepath.Join(d, "settings.json"), []byte(`{"format":"wav","quality":"9999","aquality":"64","folder":"rel"}`), 0o644)
	s := loadSettings(d)
	if s.Format != "mp4" || s.Quality != "1080" || s.AQuality != "192" || !filepath.IsAbs(s.Folder) {
		t.Errorf("잘못된 설정은 기본값으로: %+v", s)
	}
}

func TestProgress(t *testing.T) {
	j := &Job{State: "run"}
	j.onLine(realLines[0])
	if j.Title != "말 체고 재는 법" || j.Uploader != "시험 채널" || j.Height != 1080 || j.vfmt != "137" || j.afmt != "140" || j.Stage != "start" {
		t.Fatalf("정보 줄: %+v", j)
	}
	j.onLine(realLines[2])
	if j.Stage != "video" || j.Pct < 20 || j.Pct > 50 || j.Speed != 1048576.5 || j.ETA != 12 {
		t.Errorf("영상 받는 중: stage=%s pct=%.1f speed=%.0f eta=%.0f", j.Stage, j.Pct, j.Speed, j.ETA)
	}
	p1 := j.Pct
	j.onLine(realLines[3])
	j.onLine(realLines[4])
	if j.Stage != "audio" || j.Pct < p1 {
		t.Errorf("소리 받는 중: %s %.1f", j.Stage, j.Pct)
	}
	j.onLine(realLines[5])
	if j.Stage != "merge" || j.Pct != 98 {
		t.Errorf("합치는 중: %s %.1f", j.Stage, j.Pct)
	}
	j.onLine(realLines[6])
	if len(j.Files) != 1 || j.Files[0] != `C:\Users\a\Downloads\말 체고 재는 법.mp4` || j.Pct != 100 || j.Existed {
		t.Errorf("끝: %+v", j.Files)
	}
	// 이미 받아 둔 파일: 받는 줄 없이 바로 [done]
	k := &Job{State: "run"}
	k.onLine(realLines[0])
	k.onLine(realLines[6])
	if !k.Existed {
		t.Error("이미 받은 파일")
	}
	// 소리 크기를 모를 때도 진행률이 앞으로만
	m := &Job{State: "run"}
	m.onLine(realLines[0])
	last := -1.0
	for _, l := range []string{`[dl]abc123|137|downloading|100|NA|1000|NA|NA`, `[dl]abc123|137|downloading|900|NA|1000|NA|NA`, `[dl]abc123|137|finished|1000|NA|NA|NA|NA`, `[dl]abc123|140|downloading|10|NA|NA|NA|NA`} {
		m.onLine(l)
		if m.Pct < last {
			t.Errorf("진행률이 뒤로: %.1f → %.1f (%s)", last, m.Pct, l)
		}
		last = m.Pct
	}
}

func TestPlaylistProgress(t *testing.T) {
	j := &Job{State: "run", Playlist: true}
	j.onLine(`[info]{"id": "a", "title": "A", "format_id": "18", "playlist_index": 2, "playlist_count": 4, "playlist_title": "\ubaa8\uc74c"}`)
	j.onLine(`[dl]a|18|downloading|50|100|NA|NA|NA`)
	if j.PlTitle != "모음" || j.Index != 2 || j.Count != 4 || j.Pct < 36 || j.Pct > 38 {
		t.Errorf("재생목록 2/4 절반: %+v pct=%.1f", j.Index, j.Pct)
	}
	j.onLine(`[done]"/v/\ubaa8\uc74c/002 A.mp4"`)
	if j.Pct != 50 {
		t.Errorf("2/4 끝 = 50%%: %.1f", j.Pct)
	}
}

func TestExplain(t *testing.T) {
	cases := []struct {
		errs, warns []string
		want, hint  string
	}{
		{[]string{"[youtube] x: Sign in to confirm you’re not a bot. Use --cookies-from-browser"}, nil, "자동 접속", ""},
		{[]string{"[youtube] x: Private video. Sign in if you've been granted access"}, nil, "비공개", ""},
		{[]string{"[youtube] x: Video unavailable. This video has been removed by the uploader"}, nil, "볼 수 없는", ""},
		{[]string{"[youtube] x: Sign in to confirm your age. This video may be inappropriate for some users."}, nil, "연령 제한", ""},
		{[]string{"[youtube] x: Requested format is not available. Use --list-formats"}, []string{"[youtube] x: n challenge solving failed: Some formats may be missing"}, "yt-dlp 업데이트", "update"},
		{[]string{"[youtube] x: Requested format is not available. Use --list-formats"}, nil, "다른 화질", ""},
		{[]string{"unable to download video data: HTTP Error 403: Forbidden"}, nil, "yt-dlp 업데이트", "update"},
		{[]string{"[generic] Unsupported URL: https://example.com/"}, nil, "주소가 아닙니다", ""},
		{[]string{"Postprocessing: ffmpeg not found. Please install or provide the path using --ffmpeg-location"}, nil, "FFmpeg", "setup"},
		{[]string{"[Errno 28] No space left on device"}, nil, "디스크 공간", "folder"},
		{[]string{"[youtube] x: Unable to download API page: <urlopen error [Errno 11001] getaddrinfo failed>"}, nil, "인터넷", ""},
		{[]string{"something odd"}, nil, "받지 못했습니다", "update"},
	}
	for _, c := range cases {
		msg, hint := explainError(c.errs, c.warns)
		if !strings.Contains(msg, c.want) || hint != c.hint {
			t.Errorf("%v → %q (%s), 기대 %q (%s)", c.errs, msg, hint, c.want, c.hint)
		}
	}
}

func TestCleanURL(t *testing.T) {
	ok := map[string]string{
		"https://www.youtube.com/watch?v=abc": "https://www.youtube.com/watch?v=abc",
		"  youtu.be/abc?si=x ":                "https://youtu.be/abc?si=x",
		"<https://youtube.com/shorts/abc>":    "https://youtube.com/shorts/abc",
		"m.youtube.com/watch?v=abc&list=PL1":  "https://m.youtube.com/watch?v=abc&list=PL1",
		"www.youtube.com/playlist?list=PLx":   "https://www.youtube.com/playlist?list=PLx",
	}
	for in, want := range ok {
		if got := cleanURL(in); got != want {
			t.Errorf("%q → %q, 기대 %q", in, got, want)
		}
	}
	for _, bad := range []string{"", "안녕하세요", "ftp://x/y", "javascript:alert(1)", "https://", "file:///etc/passwd"} {
		if got := cleanURL(bad); got != "" {
			t.Errorf("%q 는 버려야 함: %q", bad, got)
		}
	}
	if !isPlaylistURL("https://www.youtube.com/watch?v=a&list=PL1") || isPlaylistURL("https://youtu.be/a") {
		t.Error("재생목록 주소 판별")
	}
	if !isPurePlaylist("https://www.youtube.com/playlist?list=PL1") || isPurePlaylist("https://www.youtube.com/watch?v=a&list=PL1") {
		t.Error("재생목록만 가리키는 주소 판별")
	}
}

func TestProxyServer(t *testing.T) {
	cases := map[string]string{
		"10.0.0.1:8080": "http://10.0.0.1:8080",
		"http=proxy.example:3128;https=proxy.example:3129": "http://proxy.example:3129",
		"http=proxy.example:3128;ftp=f:21":                 "http://proxy.example:3128",
		"":                                                 "",
	}
	for in, want := range cases {
		u := parseProxyServer(in)
		got := ""
		if u != nil {
			got = u.String()
		}
		if got != want {
			t.Errorf("%q → %q, 기대 %q", in, got, want)
		}
	}
}

func TestWantFromZip(t *testing.T) {
	if !wantFromZip("ffmpeg", "ffmpeg-master-latest-win64-gpl-shared/bin/ffmpeg"+exeExt) || wantFromZip("ffmpeg", "ffmpeg-master-latest-win64-gpl-shared/doc/ffmpeg"+exeExt) {
		t.Error("ffmpeg 는 bin 안의 것만")
	}
	if !wantFromZip("deno", "deno"+exeExt) || wantFromZip("deno", "README.md") {
		t.Error("deno")
	}
}

func TestCleanupTemp(t *testing.T) {
	d := t.TempDir()
	old := time.Now().Add(-time.Hour)
	mk := func(name string, mt time.Time) string {
		p := filepath.Join(d, name)
		os.MkdirAll(filepath.Dir(p), 0o755)
		os.WriteFile(p, []byte("x"), 0o644)
		os.Chtimes(p, mt, mt)
		return p
	}
	start := time.Now()
	gone := []string{mk("영상.f137.mp4.part", start), mk("영상.f140.m4a", start), mk("영상.temp.mp4", start), mk("목록/001 영상.mp4.part", start), mk("영상.mp4.ytdl", start)}
	keep := []string{mk("영상.mp4", start), mk("예전.f137.mp4.part", old), mk("메모.txt", start)}
	cleanupTemp(d, start)
	for _, p := range gone {
		if fileExists(p) {
			t.Errorf("지웠어야 함: %s", p)
		}
	}
	for _, p := range keep {
		if !fileExists(p) {
			t.Errorf("남겼어야 함: %s", p)
		}
	}
}

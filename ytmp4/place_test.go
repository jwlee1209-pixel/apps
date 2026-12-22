package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"
)

func testApp(t *testing.T) (*App, string) {
	t.Helper()
	d := t.TempDir()
	a := &App{dataDir: filepath.Join(d, "data"), binDir: filepath.Join(d, "data", "bin"), wake: make(chan struct{}, 1), quit: make(chan struct{})}
	out := filepath.Join(d, "내 영상")
	for _, p := range []string{a.binDir, out} {
		if err := os.MkdirAll(p, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	a.tools = newTools(a)
	a.loadHistory()
	return a, out
}

func put(t *testing.T, p, body string) string {
	t.Helper()
	if err := os.WriteFile(p, []byte(body), 0o755); err != nil {
		t.Fatal(err)
	}
	return p
}

func read(p string) string {
	b, _ := os.ReadFile(p)
	return string(b)
}

func TestSameMedia(t *testing.T) {
	v := Media{ID: "a", Dur: 100, P: 1080, Codec: "h264"}
	cases := []struct {
		name         string
		have         Media
		video, qual_ bool
	}{
		{"같은 번호·같은 화질", Media{ID: "a", Dur: 100, P: 1080, Codec: "h264"}, true, true},
		{"길이가 같아도 번호가 다르면 다른 영상", Media{ID: "b", Dur: 100, P: 1080, Codec: "h264"}, false, true},
		{"번호를 모르면 길이로(1초 차이)", Media{Dur: 100.9, P: 1080, Codec: "h264"}, true, true},
		{"번호를 모르고 길이도 다르면", Media{Dur: 104, P: 1080, Codec: "h264"}, false, true},
		{"아무것도 모르면 다른 영상으로", Media{}, false, true},
		{"다른 해상도", Media{ID: "a", P: 720, Codec: "h264"}, true, false},
		{"같은 해상도·다른 형식", Media{ID: "a", P: 1080, Codec: "vp9"}, true, false},
	}
	for _, c := range cases {
		if sameVideo(v, c.have) != c.video || sameQuality(v, c.have) != c.qual_ {
			t.Errorf("%s: 영상 %v 화질 %v", c.name, sameVideo(v, c.have), sameQuality(v, c.have))
		}
	}
	m := Media{ID: "a", Kbps: 192}
	if !sameQuality(m, Media{Kbps: 192}) || sameQuality(m, Media{Kbps: 320}) || sameQuality(m, Media{Kbps: 128}) {
		t.Error("MP3 음질")
	}
	if got := qualityMark(v, Media{P: 720}) + " " + qualityMark(Media{P: 1080, Codec: "vp9"}, v) + " " + qualityMark(Media{Kbps: 320}, m); got != "1080p VP9 320kbps" {
		t.Error("화질 표시: " + got)
	}
	// 쇼츠(세로)는 짧은 쪽으로
	if j := (&Job{Format: "mp4", width: 1080, Height: 1920, VCodec: "avc1.640028", vid: "s"}); j.media().P != 1080 || j.media().Codec != "h264" {
		t.Errorf("세로 영상: %+v", j.media())
	}
	if j := (&Job{Format: "mp3", Quality: "?"}); j.media().Kbps != 192 {
		t.Error("모르는 음질은 192")
	}
}

func TestVideoID(t *testing.T) {
	for in, want := range map[string]string{
		"https://www.youtube.com/watch?v=abc_-1&t=3": "abc_-1",
		"https://youtu.be/abc?si=x":                  "abc",
		"https://www.youtube.com/shorts/xyz":         "xyz",
		"https://example.com/watch?v=abc":            "",
		"그냥 글":                                       "",
	} {
		if got := videoID(in); got != want {
			t.Errorf("%q → %q, 기대 %q", in, got, want)
		}
	}
}

func TestInfoID(t *testing.T) {
	line := func(key string) string {
		j := &Job{Format: "mp4"}
		j.onLine(`[info]{"id":"video","extractor_key":"` + key + `","webpage_url":"https://a.example/video.mp4","title":"t","duration":3,"width":10,"height":20}`)
		return j.vid
	}
	if line("Youtube") != "video" || line("Generic") != "https://a.example/video.mp4" {
		t.Errorf("영상 번호: %s / %s", line("Youtube"), line("Generic"))
	}
}

func TestPlaceFor(t *testing.T) {
	a, out := testApp(t)
	v1 := Media{ID: "one", Dur: 60, P: 1080, Codec: "h264"}
	v2 := Media{ID: "two", Dur: 60, P: 1080, Codec: "h264"} // 제목·길이·화질이 같은 다른 영상(쇼츠에 흔하다)
	low := v1
	low.P = 720
	save := func(want Media, name, noteHas string) {
		t.Helper()
		p, have, note := a.placeFor(out, "경기", ".mp4", want)
		if have || filepath.Base(p) != name || !strings.Contains(note, noteHas) || (noteHas == "") != (note == "") {
			t.Fatalf("%s 이어야 함: %s have=%v note=%q", name, filepath.Base(p), have, note)
		}
		put(t, p, want.ID+fmt.Sprint(want.P))
		a.remember(p, want)
	}
	same := func(want Media, name string) {
		t.Helper()
		if p, have, _ := a.placeFor(out, "경기", ".mp4", want); !have || filepath.Base(p) != name {
			t.Fatalf("이미 있는 %s 이어야 함: %s have=%v", name, filepath.Base(p), have)
		}
	}
	save(v1, "경기.mp4", "")
	same(v1, "경기.mp4")
	save(v2, "경기 (2).mp4", "제목이 같은 다른 영상")
	same(v2, "경기 (2).mp4")
	save(low, "경기 (720p).mp4", "다른 화질")
	same(low, "경기 (720p).mp4")
	save(Media{ID: "three", Dur: 61, P: 1080, Codec: "h264"}, "경기 (3).mp4", "제목이 같은 다른 영상")
	best := v1
	best.Codec = "vp9"
	save(best, "경기 (VP9).mp4", "다른 화질")
	if read(filepath.Join(out, "경기.mp4")) != "one1080" {
		t.Error("먼저 받은 파일은 그대로여야 함")
	}

	// MP3 음질
	m := Media{ID: "one", Kbps: 192}
	p, _, _ := a.placeFor(out, "경기", ".mp3", m)
	put(t, p, "m")
	a.remember(p, m)
	if q, have, note := a.placeFor(out, "경기", ".mp3", Media{ID: "one", Kbps: 320}); have || filepath.Base(q) != "경기 (320kbps).mp3" || !strings.Contains(note, "음질") {
		t.Errorf("MP3 다른 음질: %s %v %s", q, have, note)
	}

	// 무엇인지 알 수 없는 파일(기록 없음·읽을 수 없음)이나 폴더가 그 이름이면 건드리지 않고 비켜 간다
	put(t, filepath.Join(out, "모름.mp4"), "내가 만든 파일")
	os.Mkdir(filepath.Join(out, "모름 (2).mp4"), 0o755)
	if q, have, _ := a.placeFor(out, "모름", ".mp4", v1); have || filepath.Base(q) != "모름 (3).mp4" {
		t.Errorf("모르는 파일: %s %v", q, have)
	}
}

func TestHistory(t *testing.T) {
	a, out := testApp(t)
	p := put(t, filepath.Join(out, "가.mp4"), "12345")
	a.remember(p, Media{ID: "x", P: 720})
	b := &App{dataDir: a.dataDir, binDir: a.binDir}
	b.loadHistory()
	if m := b.mediaOf(p); m.ID != "x" || m.P != 720 || m.Size != 5 {
		t.Errorf("다시 켜도 기록: %+v", m)
	}
	put(t, p, "다른 파일로 바뀜")
	if m := b.mediaOf(p); m.ID != "" {
		t.Errorf("크기가 바뀌면 기록을 믿지 않음: %+v", m)
	}
	if m := b.mediaOf(filepath.Join(out, "없음.mp4")); m != (Media{}) {
		t.Errorf("없는 파일: %+v", m)
	}
	// 깨진 기록 파일이어도 켜진다
	put(t, a.historyFile(), "{깨짐")
	c := &App{dataDir: a.dataDir}
	c.loadHistory()
	c.remember(p, Media{ID: "y"})
	if c.mediaOf(p).ID != "y" {
		t.Error("깨진 기록 뒤 새로 적기")
	}
	// 너무 많으면 오래된 것부터
	for i := range maxHistory {
		c.hist[fmt.Sprint("/old/", i)] = Media{At: int64(i)}
	}
	c.remember(p, Media{ID: "z"})
	if _, ok := c.hist["/old/0"]; ok || len(c.hist) > maxHistory || c.mediaOf(p).ID != "z" || c.hist[fmt.Sprint("/old/", maxHistory-1)].At == 0 {
		t.Errorf("기록 정리: %d개", len(c.hist))
	}
}

func TestParseMedia(t *testing.T) {
	mp3 := `[mp3 @ 0x1] Estimating duration
{"streams":[{"codec_type":"audio","codec_name":"mp3","bit_rate":"192000"},{"codec_type":"video","codec_name":"png","width":640,"height":360,"disposition":{"attached_pic":1}}],
 "format":{"duration":"187.3","size":"100","tags":{"title":"가","artist":"나","purl":"https://www.youtube.com/watch?v=abc123","comment":"https://www.youtube.com/watch?v=abc123"}}}`
	if m := parseMedia(mp3, true); m.ID != "abc123" || m.Kbps != 192 || m.Dur != 187.3 || m.P != 0 {
		t.Errorf("MP3: %+v", m)
	}
	other := strings.ReplaceAll(mp3, "https://www.youtube.com/watch?v=abc123", "https://video.example/one.mp4")
	if m := parseMedia(other, true); m.ID != "https://video.example/one.mp4" {
		t.Errorf("다른 사이트의 MP3 는 주소로: %+v", m)
	}
	mp4 := `{"streams":[{"codec_type":"video","codec_name":"h264","width":1080,"height":1920,"avg_frame_rate":"30/1"},{"codec_type":"audio","codec_name":"aac"}],"format":{"duration":"58.9","size":"9"}}`
	if m := parseMedia(mp4, false); m.P != 1080 || m.Codec != "h264" || m.Dur != 58.9 || m.ID != "" {
		t.Errorf("MP4(세로): %+v", m)
	}
	if m := parseMedia("잘못된 출력", false); m != (Media{}) {
		t.Errorf("읽을 수 없음: %+v", m)
	}
}

func TestStage(t *testing.T) {
	a, out := testApp(t)
	j := &Job{Folder: out, Format: "mp4", Quality: "1080", URL: "u"}
	if err := a.makeStage(j); err != nil {
		t.Fatal(err)
	}
	dir := j.stage
	if filepath.Dir(dir) != out || !stageRe.MatchString(filepath.Base(dir)) || read(a.stageFile()) != dir {
		t.Fatalf("임시 폴더: %s / 적은 것 %s", dir, read(a.stageFile()))
	}
	if args := strings.Join(buildArgs(j, "/bin", false), "\n"); !strings.Contains(args, "-P\n"+dir+"\n") || !strings.Contains(args, "before_dl:[name]") || !strings.Contains(args, "\n%(autonumber)d/%(title).150B.%(ext)s\n") {
		t.Error("yt-dlp 는 임시 폴더에 받는다:\n" + args)
	}
	put(t, filepath.Join(dir, "a.part"), "x")
	a.dropStage(j)
	if taken(dir) || fileExists(a.stageFile()) || j.stage != "" {
		t.Error("임시 폴더 지우기")
	}
	// 받는 중에 꺼졌으면 다음에 켤 때 적어 둔 폴더만 지운다
	a.makeStage(j)
	put(t, filepath.Join(j.stage, "b.part"), "x")
	mine := filepath.Join(out, ".ytmp4-abcdef") // 적어 두지 않은 것은 이름이 비슷해도 그대로
	os.Mkdir(mine, 0o755)
	a.tidyStage()
	if taken(j.stage) || !taken(mine) {
		t.Error("적어 둔 폴더만 지워야 함")
	}
	// 적은 내용이 엉뚱해도 다른 폴더는 지우지 않는다
	keep := filepath.Join(out, "소중한 폴더")
	os.Mkdir(keep, 0o755)
	for _, bad := range []string{keep, out, "/", "", ".ytmp4-abcdef", filepath.Join(out, ".ytmp4-abcdefg")} {
		put(t, a.stageFile(), bad)
		a.tidyStage()
	}
	if !taken(keep) || !taken(mine) || !taken(out) {
		t.Fatal("엉뚱한 폴더를 지움")
	}
	if err := a.makeStage(&Job{Folder: filepath.Join(out, "없는 폴더")}); err == nil {
		t.Error("만들 수 없으면 오류")
	}
}

// 받은 뒤: 옮기기·이미 있음·합치지 못함·마무리 오류·취소
func TestSettle(t *testing.T) {
	a, out := testApp(t)
	put(t, filepath.Join(a.binDir, "yt-dlp"+exeExt), "#!/bin/sh\necho 1\n")
	start := func(id, name string) *Job {
		t.Helper()
		j := &Job{Folder: out, Format: "mp4", Quality: "1080", State: "run", vid: id, name: name, width: 1920, Height: 1080, VCodec: "avc1", Duration: 10}
		if err := a.makeStage(j); err != nil {
			t.Fatal(err)
		}
		j.dir = filepath.Join(j.stage, "1")
		os.Mkdir(j.dir, 0o755)
		return j
	}
	// yt-dlp 가 [done] 을 찍은 것처럼
	done := func(j *Job, p string) {
		b, _ := json.Marshal(p)
		j.onLine("[done]" + string(b))
		a.placeDone(j)
	}
	end := func(j *Job, code int) *Job {
		t.Helper()
		c, msg, detail, hint := a.settle(j, code)
		a.dropStage(j)
		a.finish(j, c, msg, detail, hint)
		if ents, _ := filepath.Glob(filepath.Join(out, ".ytmp4-*")); len(ents) > 0 && !j.keep {
			t.Errorf("임시 폴더가 남음: %v", ents)
		}
		return j
	}
	get := func(id, body string) *Job {
		t.Helper()
		j := start(id, "가.mp4")
		done(j, put(t, filepath.Join(j.dir, "가.mp4"), body))
		return end(j, 0)
	}
	if j := get("one", "첫째"); j.State != "done" || filepath.Base(j.Files[0]) != "가.mp4" || j.Existed || j.Note != "" {
		t.Fatalf("첫 영상: %+v", j)
	}
	if j := get("two", "둘째"); j.State != "done" || filepath.Base(j.Files[0]) != "가 (2).mp4" || !strings.Contains(j.Note, "제목이 같은") || read(j.Files[0]) != "둘째" {
		t.Fatalf("제목이 같은 다른 영상: %+v", j)
	}
	if read(filepath.Join(out, "가.mp4")) != "첫째" {
		t.Error("먼저 받은 파일이 바뀜")
	}
	if j := get("one", "첫째 다시"); !j.Existed || filepath.Base(j.Files[0]) != "가.mp4" || read(j.Files[0]) != "첫째" {
		t.Errorf("그새 같은 것이 생겼으면 있던 것을 쓴다: %+v", j)
	}
	// 받기 전에 멈춘 것: yt-dlp 가 통로가 닫혔다고 낸 오류는 오류가 아니다
	k := start("two", "가.mp4")
	if !a.alreadyHave(k) {
		t.Fatal("이미 있는 것을 알아봐야 함")
	}
	k.errLines = []string{"Unable to download video: [Errno 32] Broken pipe"}
	if end(k, 1); k.State != "done" || !k.Existed || filepath.Base(k.Files[0]) != "가 (2).mp4" {
		t.Errorf("이미 받아 둔 파일: %+v", k)
	}
	// 합치지 못함: 조각만 있고 결과 파일이 없음
	m := start("three", "나.mp4")
	put(t, filepath.Join(m.dir, "나.f137.mp4"), "v")
	put(t, filepath.Join(m.dir, "나.f140.m4a"), "a")
	done(m, filepath.Join(m.dir, "나.mp4"))
	if end(m, 0); m.State != "error" || m.Hint != "setup" || !strings.Contains(m.Err, "합치지 못했습니다") || taken(filepath.Join(out, "나.mp4")) {
		t.Errorf("합치지 못한 것을 저장했다고 하면 안 됨: %+v", m)
	}
	// 파일이 사라짐(백신 등)
	g := start("gone", "바.mp4")
	done(g, filepath.Join(g.dir, "바.mp4"))
	if end(g, 0); g.State != "error" || !strings.Contains(g.Err, "찾지 못했습니다") {
		t.Errorf("사라진 파일: %+v", g)
	}
	// 옮기지 못하면 버리지 않고 임시 폴더에 둔 채 알린다
	x := start("seven", "마.mp4")
	kept := x.dir
	x.Folder = filepath.Join(out, "그새 없어진 폴더")
	done(x, put(t, filepath.Join(x.dir, "마.mp4"), "마"))
	if end(x, 0); x.State != "done" || filepath.Dir(x.Files[0]) != kept || read(x.Files[0]) != "마" || !strings.Contains(x.Note, "옮기지 못해") || fileExists(a.stageFile()) {
		t.Errorf("옮기지 못함: %+v", x)
	}
	os.RemoveAll(filepath.Dir(kept))
	// 취소. 다 받아 옮긴 뒤에 누른 것은 저장한 것으로
	c := start("four", "다.mp4")
	put(t, filepath.Join(c.dir, "다.mp4.part"), "x")
	c.canceled = true
	if end(c, 1); c.State != "cancel" {
		t.Errorf("취소: %s", c.State)
	}
	c = start("four", "다.mp4")
	done(c, put(t, filepath.Join(c.dir, "다.mp4"), "다"))
	c.canceled = true
	if end(c, 1); c.State != "done" || read(filepath.Join(out, "다.mp4")) != "다" {
		t.Errorf("다 받은 뒤 취소: %+v", c)
	}
	// yt-dlp 오류는 전과 같이
	e := start("five", "라.mp4")
	e.errLines = []string{"[youtube] x: Private video"}
	if end(e, 1); e.State != "error" || !strings.Contains(e.Err, "비공개") {
		t.Errorf("오류: %+v", e)
	}
	if runtime.GOOS != "windows" {
		// 오류 글도 없이 끝났고 yt-dlp 가 실행되지 않으면 망가진 것
		put(t, filepath.Join(a.binDir, "yt-dlp"+exeExt), "#!/bin/sh\nexit 255\n")
		b := start("six", "")
		if end(b, 255); b.State != "error" || b.Hint != "setup" || b.Tool != "ytdlp" {
			t.Errorf("망가진 yt-dlp: %+v", b)
		}
	}
	// 바로 받은 것은 기록만, 이미 있어 건너뛴 것은 적지 않는다
	for _, fresh := range []bool{true, false} {
		f := put(t, filepath.Join(out, fmt.Sprintf("목록 %v.mp4", fresh)), "목록")
		q := &Job{Folder: out, Format: "mp4", Playlist: true, direct: true, vid: "q", sawDL: fresh, Files: []string{f}}
		a.placeDone(q)
		if _, ok := a.hist[pathKey(f)]; ok != fresh || q.Files[0] != f {
			t.Errorf("재생목록 기록 %v: %v %v", fresh, ok, q.Files)
		}
	}
	// 재생목록: 합치지 못해 없는 파일은 실패로
	p := &Job{Folder: out, Playlist: true, direct: true, State: "run", started: time.Now(), Files: []string{filepath.Join(out, "가.mp4"), filepath.Join(out, "없음.mp4")}}
	if end(p, 0); p.State != "done" || len(p.Files) != 1 || p.Failed != 1 {
		t.Errorf("재생목록: %+v", p)
	}
}

// 주소 하나에 영상이 여럿(다른 사이트의 글 등): 모두 남고, 멈춰도 다 받은 것은 남는다
func TestSettleMany(t *testing.T) {
	for _, cancel := range []bool{false, true} {
		a, out := testApp(t)
		j := &Job{Folder: out, Format: "mp4", Quality: "1080", State: "run", URL: "https://a.example/post"}
		if err := a.makeStage(j); err != nil {
			t.Fatal(err)
		}
		for i, v := range []string{"하나", "둘", "둘", "셋"} {
			dir := filepath.Join(j.stage, fmt.Sprint(i+1))
			os.Mkdir(dir, 0o755)
			b, _ := json.Marshal(filepath.Join(dir, v+".mp4"))
			j.onLine("[name]" + string(b))
			j.onLine(fmt.Sprintf(`[info]{"id":"%d","extractor_key":"X","webpage_url":"https://a.example/post#%d","title":"%s","duration":3,"width":1280,"height":720,"vcodec":"avc1","format_id":"1","playlist_index":%d,"n_entries":4}`, i, i, v, i+1))
			if !j.multi || a.alreadyHave(j) {
				t.Fatal("여럿이면 도중에 멈추지 않는다")
			}
			if cancel && i == 3 { // 넷째를 받다가 취소
				put(t, filepath.Join(dir, v+".mp4.part"), "x")
				j.canceled = true
				break
			}
			put(t, filepath.Join(dir, v+".mp4"), fmt.Sprint(i))
			j.onLine("[done]" + string(b))
			a.placeDone(j)
		}
		c, msg, detail, hint := a.settle(j, 0)
		a.dropStage(j)
		a.finish(j, c, msg, detail, hint)
		want := map[string]string{"하나.mp4": "0", "둘.mp4": "1", "둘 (2).mp4": "2", "셋.mp4": "3"}
		state := "done"
		if cancel {
			delete(want, "셋.mp4")
			state = "cancel"
		}
		ents, _ := os.ReadDir(out)
		if j.State != state || len(ents) != len(want) || len(j.Files) != len(want) {
			t.Errorf("취소 %v: %s %v 파일 %v", cancel, j.State, ents, j.Files)
		}
		for n, body := range want {
			if read(filepath.Join(out, n)) != body {
				t.Errorf("%s: %q", n, read(filepath.Join(out, n)))
			}
		}
	}
}

func TestOneVideo(t *testing.T) {
	for u, want := range map[string]bool{
		"https://www.youtube.com/watch?v=abc": true, "https://www.youtube.com/watch?v=abc&list=PL1": true, "https://youtu.be/abc": true,
		"https://m.youtube.com/shorts/abc": true, "https://www.youtube.com/live/abc?si=1": true, "https://music.youtube.com/watch?v=abc": true,
		"https://www.youtube.com/clip/abc": true, "https://a.example/watch": true,
		"https://www.youtube.com/@chan": false, "https://www.youtube.com/@chan/shorts": false, "https://www.youtube.com/channel/UC1/videos": false,
		"https://www.youtube.com/results?search_query=x": false, "https://www.youtube.com/playlist?list=PL1": false, "https://www.youtube.com/shorts/": false,
	} {
		if oneVideo(u) != want {
			t.Errorf("%s → %v", u, !want)
		}
	}
}

func TestFinishedFile(t *testing.T) {
	a, _ := testApp(t)
	if runtime.GOOS == "windows" {
		t.Skip("셸 스크립트로 흉내")
	}
	put(t, filepath.Join(a.binDir, "ffprobe"), "#!/bin/sh\necho '{\"streams\":[{\"codec_type\":\"audio\",\"codec_name\":\"mp3\",\"bit_rate\":\"192000\"}],\"format\":{\"duration\":\"5\"}}'\n")
	mk := func(names ...string) string {
		d := t.TempDir()
		for _, n := range names {
			put(t, filepath.Join(d, n), "x")
		}
		return d
	}
	if a.finishedFile(mk("가.mp3", "가.jpg", "가.temp.mp3"), "가.m4a", ".mp3") == "" {
		t.Error("표지를 넣다 실패: MP3 는 온전하다")
	}
	for _, names := range [][]string{{"가.mp3", "가.m4a"}, {"가.mp3", "가.webm.part"}, {"가.jpg"}, {"가.temp.mp3"}, {}} {
		if got := a.finishedFile(mk(names...), "가.m4a", ".mp3"); got != "" {
			t.Errorf("바꾸다 만 것은 쓰지 않는다 %v: %s", names, got)
		}
	}
	if hasParts(mk("가.mp4")) || !hasParts(mk("가.f137.mp4")) || !hasParts(mk("가.f251-1.webm")) {
		t.Error("조각 알아보기")
	}
}

func TestMP3DirectAudioOnly(t *testing.T) {
	for _, pl := range []bool{true, false} { // 재생목록, 채널
		a := strings.Join(buildArgs(&Job{Format: "mp3", Quality: "192", Playlist: pl, Folder: "/m"}, "/b", false), " ")
		if !strings.Contains(a, " -f ba -x ") || strings.Contains(a, "ba/b") || strings.Contains(a, "autonumber") {
			t.Error("저장 폴더에서 바로 받는 MP3 는 소리만(있던 MP4 를 바꾸지 않게): " + a)
		}
	}
}

// ‘도구 다시 받기’: 망가진 도구를 정말 새로 받는가
func TestRenewTool(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("셸 스크립트로 흉내")
	}
	a, _ := testApp(t)
	good := "#!/bin/sh\necho 'ffmpeg version 9.9 x'\n"
	var mu sync.Mutex
	var asked []string
	fail := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		asked = append(asked, strings.TrimPrefix(r.URL.Path, "/"))
		bad := fail
		mu.Unlock()
		if bad {
			http.Error(w, "막힘", 502)
			return
		}
		files := map[string]string{"ffmpeg.zip": "ffmpeg ffprobe", "deno.zip": "deno"}[strings.TrimPrefix(r.URL.Path, "/")]
		if files == "" {
			w.Write([]byte(good))
			return
		}
		var b bytes.Buffer
		z := zip.NewWriter(&b)
		for _, n := range strings.Fields(files) {
			if n != "deno" {
				n = "x/bin/" + n
			}
			f, _ := z.Create(n)
			f.Write([]byte(good))
		}
		z.Close()
		w.Write(b.Bytes())
	}))
	defer srv.Close()
	a.toolsBase = srv.URL + "/"
	bin := func(n string) string { return filepath.Join(a.binDir, n) }
	reset := func() {
		for _, n := range []string{"yt-dlp", "deno", "ffmpeg", "ffprobe"} {
			put(t, bin(n), good)
		}
		mu.Lock()
		asked, fail = nil, false
		mu.Unlock()
	}
	run := func(renew string) string {
		t.Helper()
		if !a.tools.claimSetup(renew) || a.tools.startSetup("") {
			t.Fatal("한 번에 하나만 시작해야 함")
		}
		a.tools.doSetup(renew)
		mu.Lock()
		defer mu.Unlock()
		return strings.Join(asked, " ")
	}

	reset()
	put(t, bin("ffmpeg"), "망가짐")
	a.tools.readVersions()
	if inf, _, _ := a.tools.info(); inf[0].Bad || inf[1].Bad || !inf[2].Bad || !inf[2].Ok || inf[2].Version != "" {
		t.Errorf("켤 때 망가진 도구를 알아본다: %+v", inf)
	}
	if got := run(""); got != "" {
		t.Errorf("그냥 준비는 있는 파일을 건드리지 않는다: %s", got)
	}
	setJobs := func(js ...*Job) {
		a.mu.Lock()
		a.jobs = js
		a.mu.Unlock()
	}
	setJobs(&Job{ID: 1, State: "error", Hint: "setup", Err: "FFmpeg…"}, &Job{ID: 2, State: "error", Hint: "update", Err: "그대로"})
	if got := run("ffmpeg"); got != "ffmpeg.zip" || read(bin("ffmpeg")) != good {
		t.Errorf("망가진 FFmpeg 만 새로: 받은 것 %q, 내용 %q", got, read(bin("ffmpeg")))
	}
	a.mu.Lock()
	if a.jobs[0].Hint != "" || !strings.Contains(a.jobs[0].Err, "새로 받았습니다") || a.jobs[1].Err != "그대로" || a.notice == nil || a.notice.Kind != "ok" {
		t.Errorf("카드와 알림: %+v %+v", a.jobs[0], a.notice)
	}
	a.mu.Unlock()
	if inf, _, _ := a.tools.info(); inf[2].Bad || inf[2].Version != "9.9" {
		t.Errorf("새 판: %+v", inf[2])
	}

	reset() // 멀쩡해 보여도 누르면 그 도구는 새로 받고, 다른 도구는 망가진 것만
	put(t, bin("deno"), "망가짐")
	if got := run("ffmpeg"); got != "deno.zip ffmpeg.zip" || read(bin("deno")) != good {
		t.Errorf("함께 망가진 도구도: %q", got)
	}
	reset()
	put(t, bin("yt-dlp"), "망가짐")
	if got := run("ytdlp"); got != "yt-dlp" || read(bin("yt-dlp")) != good {
		t.Errorf("yt-dlp: %q", got)
	}
	reset() // ffprobe 만 없어도 준비가 안 된 것으로
	os.Remove(bin("ffprobe"))
	if a.tools.ready() {
		t.Error("ffprobe 가 없으면 준비가 안 된 것")
	}

	// 멀쩡한 도구를 다시 받다가 실패하면(회사 보안망 등) 쓰던 것을 그대로 둔다
	reset()
	old := "#!/bin/sh\necho 'ffmpeg version 1.0 쓰던 것'\n"
	put(t, bin("ffmpeg"), old)
	mu.Lock()
	fail = true
	mu.Unlock()
	run("ffmpeg")
	if inf, st, _ := a.tools.info(); !a.tools.ready() || read(bin("ffmpeg")) != old || inf[2].Version != "1.0" || st.Running || !strings.Contains(a.notice.Text, "쓰던 것을 그대로") || a.notice.Kind != "err" {
		t.Errorf("쓰던 도구 지키기: %+v %+v %+v", inf[2], st, a.notice)
	}
	mu.Lock()
	fail = false
	mu.Unlock()
	if got := run("ffmpeg"); !strings.HasSuffix(got, "ffmpeg.zip") || read(bin("ffmpeg")) != good {
		t.Errorf("다시 누르면 새로: %q", got)
	}
	if left, _ := filepath.Glob(bin("*.old")); len(left) > 0 {
		t.Errorf("치워 둔 파일이 남음: %v", left)
	}
	// 다시 받는 중에 꺼졌으면 다음에 켤 때 되돌린다
	os.Rename(bin("ffmpeg"), bin("ffmpeg.old"))
	if a.tools.ready() || !a.tools.settleOld() || !a.tools.ready() || read(bin("ffmpeg")) != good {
		t.Error("꺼진 뒤 되돌리기")
	}

	// 망가진 도구를 받지 못하면 준비 화면에 남아 다시 시도할 수 있다
	reset()
	put(t, bin("ffmpeg"), "망가짐")
	mu.Lock()
	fail = true
	mu.Unlock()
	run("ffmpeg")
	if _, st, _ := a.tools.info(); st.Error == "" || !st.Again || a.tools.ready() {
		t.Errorf("실패: %+v", st)
	}
	mu.Lock()
	fail = false
	mu.Unlock()
	run("")
	if _, st, _ := a.tools.info(); st.Error != "" || !a.tools.ready() {
		t.Errorf("다시 시도: %+v", st)
	}

	// 일하는 중이면 끝난 뒤에 지운다
	reset()
	setJobs(&Job{ID: 3, State: "run"})
	a.tools.claimSetup("ffmpeg")
	done := make(chan struct{})
	go func() { a.tools.doSetup("ffmpeg"); close(done) }()
	time.Sleep(700 * time.Millisecond)
	if !fileExists(bin("ffmpeg")) || !a.tools.busy() {
		t.Error("받는 중에는 도구를 지우지 않는다")
	}
	a.mu.Lock()
	a.jobs[0].State = "done"
	a.mu.Unlock()
	<-done
	mu.Lock()
	defer mu.Unlock()
	if strings.Join(asked, " ") != "ffmpeg.zip" || !fileExists(bin("ffmpeg")) {
		t.Errorf("끝난 뒤 새로 받기: %v", asked)
	}
}

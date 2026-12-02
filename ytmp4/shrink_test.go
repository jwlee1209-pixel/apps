package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func mkProbe(w, h int, fps, dur float64, size int64, vc, ac, ext string) Probe {
	return Probe{W: w, H: h, FPS: fps, Dur: dur, Size: size, VCodec: vc, ACodec: ac, Ext: ext, HasVideo: true, HasAudio: ac != ""}
}

func TestPlanKakao(t *testing.T) {
	// 10분 1080p30 H.264 MP4 1.2GB → 300MB 안: 1080p 그대로, 상한 3632k + 소리 128k
	pl, err := planShrink(mkProbe(1920, 1080, 30, 600, 1_200_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "kakao"})
	if err != nil || pl.Skip != "" || pl.W != 1920 || pl.H != 1080 || pl.Scaled || pl.FPS != 0 || pl.VKbps != 3632 || pl.AKbps != 128 || pl.CRF != 23 || pl.Suffix != "_카톡" || pl.Limit != kakaoLimit || pl.Low {
		t.Errorf("10분 1080p: %+v %v", pl, err)
	}
	// 60분 → 360p 로 낮추고 소리 64k, 화질이 많이 떨어진다고 알림
	pl, _ = planShrink(mkProbe(1920, 1080, 30, 3600, 2_000_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "kakao"})
	if pl.W != 640 || pl.H != 360 || !pl.Scaled || pl.AKbps != 64 || pl.VKbps != 562 || !pl.Low {
		t.Errorf("60분: %+v", pl)
	}
	// 이미 300MB 안의 H.264·AAC MP4 → 줄이지 않음
	pl, _ = planShrink(mkProbe(1920, 1080, 30, 180, 100_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "kakao"})
	if pl.Skip != "fits" {
		t.Errorf("작은 MP4 는 그대로: %+v", pl)
	}
	// 작아도 아이폰 HEVC·HDR·세로 MOV(4K60) → H.264 MP4 로: 1080×1920, 60fps 그대로(넉넉), HDR → 일반 색
	p := mkProbe(2160, 3840, 60, 30, 150_000_000, "hevc", "aac", "mov")
	p.HDR = true
	pl, _ = planShrink(p, ShrinkOpt{Mode: "kakao"})
	if pl.Skip != "" || pl.W != 1080 || pl.H != 1920 || pl.FPS != 0 || !pl.Tone || !pl.Scaled {
		t.Errorf("아이폰 HEVC: %+v", pl)
	}
	// 120fps(슬로 모션) 짧은 영상 → 60fps, 59.94fps 긴 영상 → 30fps
	pl, _ = planShrink(mkProbe(1920, 1080, 120, 10, 400_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "kakao"})
	if pl.FPS != 60 {
		t.Errorf("120fps: %+v", pl)
	}
	pl, _ = planShrink(mkProbe(1920, 1080, 59.94, 1800, 3_000_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "kakao"})
	if pl.FPS != 30 {
		t.Errorf("59.94fps 30분: %+v", pl)
	}
	// 비월주사(TV 녹화 .ts)는 작아도 바꾼다
	p = mkProbe(1920, 1080, 29.97, 60, 50_000_000, "h264", "aac", "ts")
	p.Interlaced = true
	pl, _ = planShrink(p, ShrinkOpt{Mode: "kakao"})
	if pl.Skip != "" || !pl.Deint {
		t.Errorf("비월주사: %+v", pl)
	}
	// 너무 길면 못 줄임(몇 분 안쪽으로 자르라고)
	if _, err := planShrink(mkProbe(1920, 1080, 30, 36000, 9_000_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "kakao"}); err == nil || !strings.Contains(err.Error(), "너무 길어") || !strings.Contains(err.Error(), "분 안쪽") {
		t.Errorf("10시간: %v", err)
	}
	// 톡클라우드 1GB
	pl, _ = planShrink(mkProbe(1920, 1080, 30, 3600, 2_000_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "cloud"})
	if pl.Limit != cloudLimit || pl.Suffix != "_카톡1GB" || pl.H != 720 {
		t.Errorf("톡클라우드 60분: %+v", pl)
	}
}

func TestPlanSizeQuality(t *testing.T) {
	// 10MB 로 3분 1080p → 240p, 소리 64k
	pl, _ := planShrink(mkProbe(1920, 1080, 30, 180, 200_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "size", MB: 10})
	if pl.W != 426 || pl.H != 240 || pl.AKbps != 64 || pl.Suffix != "_10MB" || pl.Limit != 10_000_000 || !pl.Low {
		t.Errorf("10MB: %+v", pl)
	}
	// 소리 없는 영상은 영상에 다 쓴다
	pl, _ = planShrink(mkProbe(1280, 720, 30, 20, 50_000_000, "h264", "", "mp4"), ShrinkOpt{Mode: "size", MB: 1})
	if pl.AKbps != 0 || pl.VKbps != 376 || pl.H != 240 {
		t.Errorf("소리 없음 1MB: %+v", pl)
	}
	// 화질 정하기: 4K60 → 보통 720p·30fps, 720p 영상을 좋게(1080p 상한) → 그대로 720p
	pl, _ = planShrink(mkProbe(3840, 2160, 60, 60, 900_000_000, "hevc", "aac", "mov"), ShrinkOpt{Mode: "quality", Q: "mid"})
	if pl.W != 1280 || pl.H != 720 || pl.FPS != 30 || pl.CRF != 24 || pl.VKbps != 0 || pl.Limit != 0 || pl.Suffix != "_720p" {
		t.Errorf("보통: %+v", pl)
	}
	pl, _ = planShrink(mkProbe(1280, 720, 30, 60, 90_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "quality", Q: "high"})
	if pl.W != 1280 || pl.H != 720 || pl.Scaled || pl.CRF != 22 || pl.Suffix != "_720p" {
		t.Errorf("좋게(720p 영상): %+v", pl)
	}
	pl, _ = planShrink(mkProbe(1920, 1080, 30, 60, 90_000_000, "h264", "aac", "mp4"), ShrinkOpt{Mode: "quality", Q: "low"})
	if pl.H != 480 || pl.W != 854 || pl.AKbps != 96 || pl.CRF != 27 {
		t.Errorf("작게: %+v", pl)
	}
	// 영상이 없으면(소리만·그림)
	if _, err := planShrink(Probe{HasAudio: true, Dur: 100}, ShrinkOpt{}); err != errNoVideo {
		t.Errorf("소리만: %v", err)
	}
	// 모르는 방식·크기는 카톡·100MB·보통
	if o := (ShrinkOpt{Mode: "?", MB: -3, Q: "x"}).norm(); o.Mode != "kakao" || o.MB != 100 || o.Q != "mid" {
		t.Errorf("기본값: %+v", o)
	}
}

func TestFitDims(t *testing.T) {
	cases := [][5]int{{1920, 1080, 720, 1280, 720}, {1080, 1920, 720, 720, 1280}, {1279, 719, 0, 1278, 718}, {720, 1280, 1080, 720, 1280}, {1440, 1080, 480, 640, 480}, {3840, 1606, 1080, 2582, 1080}}
	for _, c := range cases {
		if w, h := fitDims(c[0], c[1], c[2]); w != c[3] || h != c[4] {
			t.Errorf("fitDims(%d,%d,%d) = %d×%d, 바람 %d×%d", c[0], c[1], c[2], w, h, c[3], c[4])
		}
	}
}

func TestParseProbe(t *testing.T) {
	js := `{"streams":[
	 {"index":0,"codec_name":"hevc","codec_type":"video","width":3840,"height":2160,"avg_frame_rate":"30000/1001","r_frame_rate":"30/1","field_order":"progressive","color_transfer":"arib-std-b67",
	  "side_data_list":[{"side_data_type":"Display Matrix","rotation":-90}]},
	 {"index":1,"codec_name":"aac","codec_type":"audio","channels":2},
	 {"index":2,"codec_name":"mjpeg","codec_type":"video","width":300,"height":300,"disposition":{"attached_pic":1}}],
	 "format":{"format_name":"mov,mp4,m4a,3gp,3g2,mj2","duration":"12.512000","size":"98765432"}}`
	p, err := parseProbe([]byte(js), filepath.Join("C:", "영상", "IMG_0001.MOV"))
	if err != nil || !p.HasVideo || !p.HasAudio || p.W != 2160 || p.H != 3840 || p.VCodec != "hevc" || p.ACodec != "aac" || !p.HDR || p.Interlaced || p.Ext != "mov" || p.Dur != 12.512 || p.Size != 98765432 {
		t.Errorf("아이폰 세로 HDR: %+v %v", p, err)
	}
	if p.FPS < 29.96 || p.FPS > 29.98 {
		t.Errorf("fps 30000/1001: %v", p.FPS)
	}
	// 옛 방식 회전(tags.rotate)·비월주사·표지 그림만 있는 소리 파일
	p, _ = parseProbe([]byte(`{"streams":[{"codec_type":"video","codec_name":"h264","width":1920,"height":1080,"avg_frame_rate":"0/0","r_frame_rate":"25/1","field_order":"tt","tags":{"rotate":"270"}}],"format":{"duration":"5"}}`), "/a/b.ts")
	if p.W != 1080 || p.H != 1920 || !p.Interlaced || p.FPS != 25 || p.HasAudio {
		t.Errorf("옛 회전·비월주사: %+v", p)
	}
	p, _ = parseProbe([]byte(`{"streams":[{"codec_type":"audio","codec_name":"mp3"},{"codec_type":"video","codec_name":"mjpeg","width":500,"height":500,"disposition":{"attached_pic":1}}],"format":{"duration":"200"}}`), "/a/song.mp3")
	if p.HasVideo {
		t.Error("표지 그림은 영상이 아님")
	}
}

func TestShrinkArgs(t *testing.T) {
	p := mkProbe(1920, 1080, 30, 600, 1_200_000_000, "h264", "aac", "mp4")
	pl := Plan{W: 1280, H: 720, CRF: 23, VKbps: 1800, AKbps: 96, Limit: kakaoLimit}
	a := strings.Join(shrinkArgs(p, pl, "/in/a.mp4", "/out/a_카톡.mp4.part", 0, "", false), " ")
	for _, want := range []string{"-progress pipe:1", "-i /in/a.mp4 -map 0:v:0 -map 0:a:0", "-vf scale=1280:720,format=yuv420p", "-c:v libx264 -preset veryfast -profile:v high -pix_fmt yuv420p", "-crf 23 -maxrate 1800k -bufsize 3600k", "-c:a aac -b:a 96k -ac 2", "-map_metadata 0 -movflags +faststart -f mp4 /out/a_카톡.mp4.part"} {
		if !strings.Contains(a, want) {
			t.Errorf("인자에 %q 없음:\n%s", want, a)
		}
	}
	if !strings.HasSuffix(a, "/out/a_카톡.mp4.part") {
		t.Error("출력 파일은 맨 끝")
	}
	// 2패스: 1패스는 소리 없이 버림, 2패스는 정해진 비트레이트
	p1 := strings.Join(shrinkArgs(p, pl, "/in", "/out", 1, "/tmp/pl", false), " ")
	if !strings.Contains(p1, "-b:v 1800k -maxrate 2700k -bufsize 3600k -pass 1 -passlogfile /tmp/pl") || !strings.HasSuffix(p1, "-an -f null "+nullDevice) || strings.Contains(p1, "0:a:0") {
		t.Errorf("1패스:\n%s", p1)
	}
	p2 := strings.Join(shrinkArgs(p, pl, "/in", "/out", 2, "/tmp/pl", false), " ")
	if !strings.Contains(p2, "-pass 2") || !strings.Contains(p2, "-c:a aac") || strings.Contains(p2, "-crf") {
		t.Errorf("2패스:\n%s", p2)
	}
	// 화질 기준(상한 없음)·소리 한 줄·HDR·비월주사·초당 장면 수
	q := Plan{W: 1920, H: 1080, CRF: 24, AKbps: 48, Mono: true, Tone: true, Deint: true, FPS: 30}
	hp := mkProbe(1920, 1080, 60, 10, 1, "hevc", "aac", "mov")
	s := strings.Join(shrinkArgs(hp, q, "/in", "/out", 0, "", true), " ")
	if !strings.Contains(s, "-vf yadif=0:-1:1,zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,fps=30,format=yuv420p") ||
		!strings.Contains(s, "-crf 24 -color_primaries bt709") || strings.Contains(s, "maxrate") || !strings.Contains(s, "-b:a 48k -ac 1") {
		t.Errorf("화질 기준·HDR:\n%s", s)
	}
	// zscale 이 없는 ffmpeg 면 색 바꾸기는 빼고
	if s := strings.Join(shrinkArgs(hp, q, "/in", "/out", 0, "", false), " "); strings.Contains(s, "zscale") || strings.Contains(s, "color_primaries") {
		t.Errorf("zscale 없음:\n%s", s)
	}
	// 소리 없는 영상
	if s := strings.Join(shrinkArgs(mkProbe(640, 360, 30, 5, 1, "h264", "", "mp4"), Plan{W: 640, H: 360, CRF: 23}, "/in", "/out", 0, "", false), " "); strings.Contains(s, "0:a") || strings.Contains(s, "-c:a") || strings.Contains(s, "scale=") {
		t.Errorf("소리 없음·크기 그대로:\n%s", s)
	}
	if v := retryKbps(Plan{Limit: kakaoLimit, AKbps: 128}, 600, 0); v != 3472 {
		t.Errorf("2패스 비트레이트: %d", v)
	}
	if v := retryKbps(Plan{Limit: kakaoLimit, AKbps: 128}, 600, 1); v != 3272 {
		t.Errorf("두 번째 2패스: %d", v)
	}
}

func TestFFProgress(t *testing.T) {
	var pr ffProg
	for _, l := range []string{"frame=12", "out_time_us=N/A", "speed=N/A", "progress=continue"} {
		pr.line(l)
	}
	if pr.outUs != 0 || pr.speed != 0 {
		t.Errorf("N/A: %+v", pr)
	}
	ends := 0
	for _, l := range []string{"out_time_us=1500000", "out_time_ms=1500000", "speed=2.53x", "progress=continue", "out_time_us=3000000", "speed= 3x", "progress=end"} {
		if pr.line(l) {
			ends++
		}
	}
	if pr.outUs != 3000000 || pr.speed != 3 || !pr.end || ends != 2 {
		t.Errorf("진행: %+v %d", pr, ends)
	}
}

func TestExplainFF(t *testing.T) {
	cases := map[string]string{
		"av_interleaved_write_frame(): No space left on device":                           "디스크 공간",
		"/x/y.mp4.part: Permission denied":                                                "저장할 수 없습니다",
		"[mov,mp4] moov atom not found\n/x.mp4: Invalid data found when processing input": "손상",
		"Unknown encoder 'libx264'":                                                       "H.264 인코더",
		"/x.mp4: No such file or directory":                                               "파일이 없습니다",
		"something else":                                                                  "줄이지 못했습니다",
	}
	for in, want := range cases {
		if got, _ := explainFF(in); !strings.Contains(got, want) {
			t.Errorf("%q → %q, 바람 %q", in, got, want)
		}
	}
	// 저장 위치에 쓰다 실패: ‘저장 위치 바꾸기’ 단추. 원래 동영상 폴더에 쓰다 실패: 단추 없이 다른 말
	if msg, hint := explainFFAt("No space left on device", false); hint != "folder" || !strings.Contains(msg, "저장 위치") {
		t.Error("저장 위치:", msg, hint)
	}
	if msg, hint := explainFFAt("No space left on device", true); hint != "" || !strings.Contains(msg, "원래 동영상이 있는 드라이브") {
		t.Error("원래 폴더 공간:", msg, hint)
	}
	if msg, hint := explainFFAt("Permission denied", true); hint != "" || !strings.Contains(msg, "끌어다 놓아") {
		t.Error("원래 폴더 권한:", msg, hint)
	}
	if _, hint := explainFFAt("Unknown encoder 'libx264'", true); hint != "setup" {
		t.Error("도구 문제는 그대로:", hint)
	}
}

func TestOutNames(t *testing.T) {
	d := t.TempDir()
	if p := uniquePath(d, "경기_카톡", ".mp4"); filepath.Base(p) != "경기_카톡.mp4" {
		t.Error(p)
	}
	os.WriteFile(filepath.Join(d, "경기_카톡.mp4"), []byte("x"), 0o644)
	os.WriteFile(filepath.Join(d, "경기_카톡 (2).mp4.part"), []byte("x"), 0o644)
	if p := uniquePath(d, "경기_카톡", ".mp4"); filepath.Base(p) != "경기_카톡 (3).mp4" {
		t.Error("겹치면 (2)·(3):", p)
	}
	for in, want := range map[string]string{`a/b\c:d?.mp4`: "c_d_.mp4", "  ..  ": "video.mp4", "말 영상.MOV": "말 영상.MOV", "x<y>|z*.mkv": "x_y__z_.mkv"} {
		if got := safeFileName(in); got != want {
			t.Errorf("safeFileName(%q) = %q, 바람 %q", in, got, want)
		}
	}
	for b, want := range map[int64]string{300_000_000: "286MB", 1610612736: "1.50GB", 5 << 20: "5.0MB", 1500: "2KB"} {
		if got := fmtBytes(b); got != want {
			t.Errorf("fmtBytes(%d) = %s, 바람 %s", b, got, want)
		}
	}
	if fmtLimit(kakaoLimit) != "300MB" || fmtLimit(cloudLimit) != "1GB" || fmtLimit(25_000_000) != "25MB" {
		t.Error("fmtLimit")
	}
	if fmtDurKo(3725) != "1시간 2분" || fmtDurKo(125) != "2분 5초" || fmtDurKo(9.6) != "10초" {
		t.Error("fmtDurKo")
	}
}

func TestUploadsOnly(t *testing.T) {
	a := &App{dataDir: t.TempDir()}
	p, err := a.saveUpload(`C:\fake\경기 영상.mp4`, strings.NewReader("abc"))
	if err != nil || filepath.Base(p) != "경기 영상.mp4" || !a.isUpload(p) {
		t.Fatalf("가져오기: %v %v", p, err)
	}
	other := filepath.Join(t.TempDir(), "keep.mp4")
	os.WriteFile(other, []byte("x"), 0o644)
	a.dropUpload(other) // 가져온 파일이 아니면 지우지 않는다
	if !fileExists(other) || a.isUpload(other) || a.isUpload(a.uploadsDir()) {
		t.Error("다른 파일·uploads 폴더 자체를 가져온 파일로 보면 안 됨")
	}
	a.dropUpload(p)
	if fileExists(p) {
		t.Error("가져온 파일 지우기")
	}
}

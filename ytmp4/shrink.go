package main

// 동영상 줄이기(v1.2): 고른 동영상(MP4·MOV·MKV·AVI…)을 ffmpeg 로 H.264 영상 + AAC 소리의 MP4 로 다시 만들어 크기를 줄인다.
//
//   - 카톡: 파일 하나 300MB 까지(톡클라우드 구독자는 1GB, 2026년 기준) → 그 안에 들게. 길면 해상도·초당 장면 수도 낮춘다.
//     이미 한도 안의 H.264 MP4 면 줄이지 않는다(그대로 보내면 된다). 한도 안이어도 HEVC·MOV·MKV 면 어디서나 재생되는 MP4 로 바꾼다.
//   - 크기 정하기(MB) · 화질 정하기(좋게 1080p · 보통 720p · 작게 480p)
//   - 상한(maxrate)을 둔 CRF 한 번으로 빠르게. 그래도 한도를 넘으면 2패스(정해진 비트레이트)로 다시.
//   - HDR(아이폰 HLG 등)은 일반 화면 색(SDR)으로, 비월주사(TV 녹화)는 순차주사로, 세로 영상은 세로 그대로.
import (
	"bufio"
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	kakaoLimit int64 = 300_000_000   // 카톡 파일 하나 300MB(1000 단위로 잡아 어느 쪽으로 세도 넘지 않게)
	cloudLimit int64 = 1_000_000_000 // 톡클라우드(카톡 백업) 구독자 1GB
	budgetFill       = 0.94          // 목표 크기의 94% 를 비트로 나눈다(MP4 머리·비트레이트 흔들림 여유)
)

// 짧은 쪽 화소별로 H.264(veryfast)가 볼 만한 화질을 내는 대략의 비트레이트(30fps 기준, kbps)
var needKbps = []struct{ short, kbps int }{{1080, 3500}, {720, 1800}, {540, 1100}, {480, 800}, {360, 450}, {240, 220}}

func needFor(short int) int {
	for _, n := range needKbps {
		if short >= n.short {
			return n.kbps
		}
	}
	return 220
}

// 화질 정하기
var qualityPresets = map[string]struct {
	short, crf, fps, ak int
}{
	"high": {1080, 22, 60, 128},
	"mid":  {720, 24, 30, 128},
	"low":  {480, 27, 30, 96},
}

type ShrinkOpt struct {
	Mode string `json:"mode"` // kakao | cloud | size | quality
	MB   int    `json:"mb"`   // size: MB(1,000,000 바이트)
	Q    string `json:"q"`    // quality: high | mid | low
}

func (o ShrinkOpt) norm() ShrinkOpt {
	switch o.Mode {
	case "kakao", "cloud", "size", "quality":
	default:
		o.Mode = "kakao"
	}
	if o.MB < 1 || o.MB > 100000 {
		o.MB = 100
	}
	if _, ok := qualityPresets[o.Q]; !ok {
		o.Q = "mid"
	}
	return o
}

// 넘으면 안 되는 크기(바이트). 화질 정하기는 0
func (o ShrinkOpt) limit() int64 {
	switch o.Mode {
	case "kakao":
		return kakaoLimit
	case "cloud":
		return cloudLimit
	case "size":
		return int64(o.MB) * 1_000_000
	}
	return 0
}

// ffprobe 로 읽은 동영상 정보(가로·세로는 화면에 보이는 방향으로: 세로로 찍은 휴대폰 영상은 세로)
type Probe struct {
	Path       string  `json:"path"`
	Name       string  `json:"name"`
	Size       int64   `json:"size"`
	Mtime      int64   `json:"mtime"`
	Dur        float64 `json:"dur"`
	W          int     `json:"w"`
	H          int     `json:"h"`
	FPS        float64 `json:"fps"`
	VCodec     string  `json:"vcodec"`
	ACodec     string  `json:"acodec"`
	Ext        string  `json:"ext"`
	HDR        bool    `json:"hdr"`
	Interlaced bool    `json:"interlaced"`
	HasVideo   bool    `json:"hasVideo"`
	HasAudio   bool    `json:"hasAudio"`
}

type Plan struct {
	Skip   string  `json:"skip"`   // fits: 이미 한도 안의 H.264 MP4 라 줄이지 않음
	Limit  int64   `json:"limit"`  // 넘으면 안 되는 크기(바이트), 0 이면 없음
	Short  int     `json:"short"`  // 결과의 짧은 쪽 화소
	W      int     `json:"w"`      // 결과 가로(짝수)
	H      int     `json:"h"`      // 결과 세로(짝수)
	Scaled bool    `json:"scaled"` // 해상도를 낮춤
	FPS    float64 `json:"fps"`    // 초당 장면 수를 줄였으면 그 값
	CRF    int     `json:"crf"`
	VKbps  int     `json:"vkbps"` // 영상 비트레이트 상한(목표 크기), 0 이면 화질 기준
	AKbps  int     `json:"akbps"`
	Mono   bool    `json:"mono"`
	Low    bool    `json:"low"`    // 길어서 화질이 많이 떨어짐(360p 이하로)
	Tone   bool    `json:"tone"`   // HDR → 일반 화면 색
	Deint  bool    `json:"deint"`  // 비월주사 → 순차주사
	Suffix string  `json:"suffix"` // 파일 이름 뒤에 붙일 말
}

var errNoVideo = errors.New("영상이 없는 파일입니다(소리만 있는 파일·그림은 줄이지 않습니다)")

// 어떻게 줄일지 정한다
func planShrink(p Probe, o ShrinkOpt) (Plan, error) {
	o = o.norm()
	if !p.HasVideo || p.W <= 0 || p.H <= 0 {
		return Plan{}, errNoVideo
	}
	if p.Dur < 0.1 {
		return Plan{}, errors.New("길이를 알 수 없는 영상입니다(손상됐거나 아직 다 받지 못한 파일)")
	}
	short := p.W
	if p.H < short {
		short = p.H
	}
	pl := Plan{Tone: p.HDR, Deint: p.Interlaced}
	if o.Mode == "quality" {
		q := qualityPresets[o.Q]
		pl.Short = min(short, q.short)
		pl.CRF = q.crf
		if p.FPS > float64(q.fps)+0.5 {
			pl.FPS = float64(q.fps)
		}
		if p.HasAudio {
			pl.AKbps = q.ak
		}
	} else {
		limit := o.limit()
		pl.Limit = limit
		compatible := isH264(p.VCodec) && (!p.HasAudio || p.ACodec == "aac") && (p.Ext == "mp4" || p.Ext == "m4v") && !p.HDR && !p.Interlaced
		if p.Size > 0 && p.Size <= limit && compatible {
			pl.Skip = "fits"
			return pl, nil
		}
		budget := float64(limit) * 8 * budgetFill / p.Dur / 1000 // kbps
		ak := 0
		if p.HasAudio {
			switch {
			case budget >= 2000:
				ak = 128
			case budget >= 800:
				ak = 96
			case budget >= 300:
				ak = 64
			default:
				ak, pl.Mono = 48, true
			}
		}
		vk := int(budget) - ak
		if vk < 100 {
			maxMin := int(float64(limit) * 8 * budgetFill / 1000 / float64(100+ak) / 60)
			return pl, fmt.Errorf("영상이 너무 길어(%s) %s 안으로 줄이면 알아볼 수 없습니다. %d분 안쪽으로 잘라서 줄이세요", fmtDurKo(p.Dur), fmtLimit(limit), maxMin)
		}
		pick := 240
		for _, n := range needKbps {
			if n.kbps <= vk {
				pick = n.short
				break
			}
		}
		pl.Short = min(short, pick)
		pl.Low = pick <= 360 && short > 360
		// 30fps 가 넘는 영상: 비트레이트가 넉넉할 때만 그대로(60까지), 아니면 30으로
		if p.FPS > 30.5 {
			generous := vk >= 2*needFor(pl.Short)
			switch {
			case generous && p.FPS <= 60.5:
			case generous:
				pl.FPS = 60
			default:
				pl.FPS = 30
			}
		}
		pl.CRF, pl.VKbps, pl.AKbps = 23, vk, ak
		switch o.Mode {
		case "kakao":
			pl.Suffix = "_카톡"
		case "cloud":
			pl.Suffix = "_카톡1GB"
		default:
			pl.Suffix = fmt.Sprintf("_%dMB", o.MB)
		}
	}
	pl.W, pl.H = fitDims(p.W, p.H, pl.Short)
	pl.Scaled = min(pl.W, pl.H) < short-1
	if o.Mode == "quality" {
		pl.Suffix = fmt.Sprintf("_%dp", min(pl.W, pl.H))
	}
	return pl, nil
}

// 짧은 쪽을 short 로 맞춘 크기(짝수, 키우지는 않음)
func fitDims(w, h, short int) (int, int) {
	even := func(x float64) int {
		n := int(math.Round(x/2)) * 2
		if n < 2 {
			n = 2
		}
		return n
	}
	if short <= 0 || min(w, h) <= short {
		return w &^ 1, h &^ 1
	}
	if w <= h {
		return even(float64(short)), even(float64(h) * float64(short) / float64(w))
	}
	return even(float64(w) * float64(short) / float64(h)), even(float64(short))
}

func isH264(c string) bool { return c == "h264" }

// ── ffprobe ──
type ffStream struct {
	CodecType     string `json:"codec_type"`
	CodecName     string `json:"codec_name"`
	Width         int    `json:"width"`
	Height        int    `json:"height"`
	AvgFrameRate  string `json:"avg_frame_rate"`
	RFrameRate    string `json:"r_frame_rate"`
	FieldOrder    string `json:"field_order"`
	ColorTransfer string `json:"color_transfer"`
	Duration      string `json:"duration"`
	Disposition   struct {
		AttachedPic int `json:"attached_pic"`
	} `json:"disposition"`
	Tags struct {
		Rotate string `json:"rotate"`
	} `json:"tags"`
	SideData []struct {
		Type     string  `json:"side_data_type"`
		Rotation float64 `json:"rotation"`
	} `json:"side_data_list"`
}

type ffProbeOut struct {
	Streams []ffStream `json:"streams"`
	Format  struct {
		Duration string `json:"duration"`
		Size     string `json:"size"`
	} `json:"format"`
}

func parseProbe(b []byte, path string) (Probe, error) {
	var o ffProbeOut
	if err := json.Unmarshal(b, &o); err != nil {
		return Probe{}, err
	}
	p := Probe{Path: path, Name: filepath.Base(path), Ext: strings.TrimPrefix(strings.ToLower(filepath.Ext(path)), ".")}
	p.Dur, _ = strconv.ParseFloat(o.Format.Duration, 64)
	p.Size, _ = strconv.ParseInt(o.Format.Size, 10, 64)
	for _, s := range o.Streams {
		switch s.CodecType {
		case "video":
			if p.HasVideo || s.Disposition.AttachedPic == 1 {
				continue // 음악 파일의 표지 그림은 영상이 아니다
			}
			p.HasVideo = true
			p.VCodec = s.CodecName
			p.W, p.H = s.Width, s.Height
			rot := 0.0
			for _, sd := range s.SideData {
				if sd.Type == "Display Matrix" {
					rot = sd.Rotation
				}
			}
			if rot == 0 && s.Tags.Rotate != "" {
				rot, _ = strconv.ParseFloat(s.Tags.Rotate, 64)
			}
			if r := int(math.Abs(math.Round(rot))) % 180; r == 90 {
				p.W, p.H = p.H, p.W
			}
			p.FPS = parseRate(s.AvgFrameRate)
			if p.FPS <= 0 || p.FPS > 1000 {
				p.FPS = parseRate(s.RFrameRate)
			}
			switch s.FieldOrder {
			case "tt", "bb", "tb", "bt":
				p.Interlaced = true
			}
			p.HDR = s.ColorTransfer == "smpte2084" || s.ColorTransfer == "arib-std-b67"
			if p.Dur <= 0 {
				p.Dur, _ = strconv.ParseFloat(s.Duration, 64)
			}
		case "audio":
			if !p.HasAudio {
				p.HasAudio, p.ACodec = true, s.CodecName
			}
		}
	}
	return p, nil
}

func parseRate(s string) float64 {
	n, d, ok := strings.Cut(s, "/")
	if !ok {
		f, _ := strconv.ParseFloat(s, 64)
		return f
	}
	a, _ := strconv.ParseFloat(n, 64)
	b, _ := strconv.ParseFloat(d, 64)
	if b == 0 {
		return 0
	}
	return a / b
}

// 같은 파일(경로·크기·고친 때)은 다시 읽지 않는다
var probeCache sync.Map

func (a *App) probe(path string) (Probe, error) {
	st, err := os.Stat(path)
	if err != nil || st.IsDir() {
		return Probe{Path: path, Name: filepath.Base(path)}, errors.New("파일이 없습니다. 옮기거나 지웠는지 확인하세요")
	}
	key := fmt.Sprintf("%s|%d|%d", path, st.Size(), st.ModTime().UnixNano())
	if v, ok := probeCache.Load(key); ok {
		return v.(Probe), nil
	}
	out, err := runQuiet(30*time.Second, filepath.Join(a.binDir, "ffprobe"+exeExt), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", "-i", path)
	if err != nil {
		return Probe{Path: path, Name: filepath.Base(path), Size: st.Size()}, errors.New("동영상으로 읽을 수 없는 파일입니다(손상됐거나 동영상이 아닌 파일)")
	}
	// ffprobe 는 경고를 같은 출력에 섞을 수 있다: JSON 부분만
	if i := strings.IndexByte(out, '{'); i > 0 {
		out = out[i:]
	}
	p, err := parseProbe([]byte(out), path)
	if err != nil {
		return Probe{Path: path, Name: filepath.Base(path), Size: st.Size()}, errors.New("동영상 정보를 읽지 못했습니다")
	}
	p.Size, p.Mtime = st.Size(), st.ModTime().UnixMilli()
	probeCache.Store(key, p)
	return p, nil
}

// ── ffmpeg 인자 ──
var nullDevice = func() string {
	if exeExt != "" {
		return "NUL"
	}
	return "/dev/null"
}()

func kb(n int) string { return strconv.Itoa(n) + "k" }

func shrinkFilters(p Probe, pl Plan, zscale bool) []string {
	var f []string
	if pl.Deint {
		f = append(f, "yadif=0:-1:1")
	}
	if pl.Tone && zscale {
		f = append(f, "zscale=t=linear:npl=100", "format=gbrpf32le", "zscale=p=bt709", "tonemap=tonemap=hable:desat=0", "zscale=t=bt709:m=bt709:r=tv")
	}
	if pl.W > 0 && (pl.W != p.W || pl.H != p.H) {
		f = append(f, fmt.Sprintf("scale=%d:%d", pl.W, pl.H))
	}
	if pl.FPS > 0 {
		f = append(f, "fps="+strconv.FormatFloat(pl.FPS, 'f', -1, 64))
	}
	return append(f, "format=yuv420p")
}

// pass: 0 = 한 번(상한 있는 CRF), 1·2 = 2패스
func shrinkArgs(p Probe, pl Plan, in, out string, pass int, passlog string, zscale bool) []string {
	a := []string{"-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-progress", "pipe:1", "-nostats", "-i", in, "-map", "0:v:0"}
	if pass != 1 && p.HasAudio {
		a = append(a, "-map", "0:a:0")
	}
	a = append(a, "-vf", strings.Join(shrinkFilters(p, pl, zscale), ","),
		"-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-pix_fmt", "yuv420p")
	switch {
	case pass > 0:
		a = append(a, "-b:v", kb(pl.VKbps), "-maxrate", kb(pl.VKbps*3/2), "-bufsize", kb(pl.VKbps*2), "-pass", strconv.Itoa(pass), "-passlogfile", passlog)
	case pl.VKbps > 0:
		a = append(a, "-crf", strconv.Itoa(pl.CRF), "-maxrate", kb(pl.VKbps), "-bufsize", kb(pl.VKbps*2))
	default:
		a = append(a, "-crf", strconv.Itoa(pl.CRF))
	}
	if pl.Tone && zscale {
		a = append(a, "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709")
	}
	if pass == 1 {
		return append(a, "-an", "-f", "null", nullDevice)
	}
	if p.HasAudio {
		ch := "2"
		if pl.Mono {
			ch = "1"
		}
		a = append(a, "-c:a", "aac", "-b:a", kb(pl.AKbps), "-ac", ch)
	}
	return append(a, "-map_metadata", "0", "-movflags", "+faststart", "-f", "mp4", out)
}

// 한도를 넘었을 때(드묾) 2패스로 다시 할 영상 비트레이트: 한도의 90%, 두 번째는 85% 를 나눈다
func retryKbps(pl Plan, dur float64, try int) int {
	total := float64(pl.Limit) * 8 * (0.90 - 0.05*float64(try)) / dur / 1000
	return max(int(total)-pl.AKbps, 60)
}

// ffmpeg -progress 한 줄: 한 덩어리가 끝나는 줄(progress=…)에서 true
type ffProg struct {
	outUs int64
	speed float64
	end   bool
}

func (pr *ffProg) line(s string) bool {
	k, v, ok := strings.Cut(strings.TrimSpace(s), "=")
	if !ok {
		return false
	}
	switch k {
	case "out_time_us", "out_time_ms": // out_time_ms 도 실은 마이크로초
		if n, err := strconv.ParseInt(v, 10, 64); err == nil && n >= 0 {
			pr.outUs = n
		}
	case "speed":
		if f, err := strconv.ParseFloat(strings.TrimSuffix(strings.TrimSpace(v), "x"), 64); err == nil {
			pr.speed = f
		}
	case "progress":
		pr.end = v == "end"
		return true
	}
	return false
}

// ffmpeg 오류를 알아듣기 쉬운 말로(두 번째 값은 화면에 붙일 단추)
func explainFF(stderr string) (string, string) {
	s := strings.ToLower(stderr)
	has := func(keys ...string) bool {
		for _, k := range keys {
			if strings.Contains(s, k) {
				return true
			}
		}
		return false
	}
	switch {
	case has("no space left", "disk full", "not enough space"):
		return "저장할 곳의 디스크 공간이 모자랍니다. 공간을 비우거나 저장 위치를 바꾸세요.", "folder"
	case has("permission denied", "access is denied", "operation not permitted"):
		return "그 폴더에 저장할 수 없습니다. 저장 위치를 바꾸거나 동영상을 다른 폴더에 옮긴 뒤 해 보세요.", "folder"
	case has("unknown encoder", "encoder not found", "libx264") && has("not found", "unknown"):
		return "도구(FFmpeg)에 H.264 인코더가 없습니다. 도구를 다시 받으세요.", "setup"
	case has("invalid data found", "moov atom not found", "could not find codec parameters", "error while decoding", "corrupt"):
		return "동영상 파일이 손상됐거나 아직 다 받지 못한 파일입니다.", ""
	case has("no such file"):
		return "파일이 없습니다. 옮기거나 지웠는지 확인하세요.", ""
	}
	return "줄이지 못했습니다. 다른 동영상으로 해 보거나 도구를 다시 받아 보세요.", ""
}

// 원래 동영상 폴더에 저장하다 실패했으면 ‘저장 위치 바꾸기’는 소용없다(그 폴더에 쓸 수 있으면 늘 거기에 저장하므로)
func explainFFAt(stderr string, inSrc bool) (string, string) {
	msg, hint := explainFF(stderr)
	if hint != "folder" || !inSrc {
		return msg, hint
	}
	if strings.Contains(msg, "공간") {
		return "원래 동영상이 있는 드라이브의 공간이 모자랍니다. 공간을 비운 뒤 ‘다시 줄이기’를 누르세요.", ""
	}
	return "원래 동영상이 있는 폴더에 저장할 수 없습니다. 동영상을 다른 폴더로 옮기거나 화면에 끌어다 놓아 보세요.", ""
}

// 까닭을 모르는 실패면 FFmpeg 가 망가지지 않았는지 보고, 그렇다면 그렇게 알린다
func (a *App) blameFF(msg, hint string) (string, string) {
	if hint == "" && !a.tools.runs("ffmpeg") {
		return ffBroken + " ‘도구 다시 받기’를 누른 뒤 다시 해 보세요.", "setup"
	}
	return msg, hint
}

const ffBroken = "도구(FFmpeg)가 망가져 실행되지 않습니다."

// ── 줄이기 작업 ──
func (a *App) runShrink(j *Job) {
	ff, fp := filepath.Join(a.binDir, "ffmpeg"+exeExt), filepath.Join(a.binDir, "ffprobe"+exeExt)
	if !fileExists(ff) || !fileExists(fp) {
		a.finishShrink(j, "도구(FFmpeg)가 없습니다. 도구를 다시 받으세요.", "", "setup")
		return
	}
	p, err := a.probe(j.Src)
	if err != nil {
		msg, hint := a.blameFF(err.Error(), "")
		a.finishShrink(j, msg, "", hint)
		return
	}
	a.mu.Lock()
	opt := j.Opt
	a.mu.Unlock()
	pl, err := planShrink(p, opt)
	a.mu.Lock()
	j.Info, j.SrcSize, j.Duration, j.Height = &p, p.Size, p.Dur, min(p.W, p.H)
	if err == nil {
		j.Plan = &pl
	}
	a.mu.Unlock()
	if err != nil {
		a.finishShrink(j, err.Error(), "", "")
		return
	}
	if pl.Skip != "" {
		a.mu.Lock()
		j.Note = fmt.Sprintf("이미 %s 안의 MP4(H.264)라 줄이지 않았습니다. 그대로 보내면 됩니다.", fmtLimit(pl.Limit))
		a.mu.Unlock()
		a.finishShrink(j, "", "", "")
		return
	}
	zscale := pl.Tone && a.hasFilter(ff, "zscale") && a.hasFilter(ff, "tonemap")
	dir := a.shrinkDir(j)
	inSrc := !j.Upload && dir == filepath.Dir(j.Src)
	base := strings.TrimSuffix(p.Name, filepath.Ext(p.Name))
	out := uniquePath(dir, base+pl.Suffix, ".mp4")
	tmp := out + ".part"
	passlog := filepath.Join(os.TempDir(), fmt.Sprintf("ytmp4-pass-%d-%d", os.Getpid(), j.ID))
	cleanup := func() {
		os.Remove(tmp)
		for _, s := range []string{"-0.log", "-0.log.mbtree", "-0.log.temp", "-0.log.mbtree.temp"} {
			os.Remove(passlog + s)
		}
	}
	defer cleanup()
	log.Printf("줄이기 %d: %s → %s (%+v)", j.ID, j.Src, out, pl)
	a.setStage(j, "encode")
	stderr, err := a.ffRun(j, ff, shrinkArgs(p, pl, j.Src, tmp, 0, "", zscale), p.Dur, 0, 100)
	if a.wasCanceled(j) {
		a.finishShrink(j, "", "", "")
		return
	}
	if err != nil {
		msg, hint := a.blameFF(explainFFAt(stderr, inSrc))
		a.finishShrink(j, msg, lastLines(stderr, 3), hint)
		return
	}
	got := fileSize(tmp)
	// 한도를 넘으면(아주 드묾) 2패스로 다시, 두 번까지. (시험: 첫 결과를 넘은 것으로 칠 수 있다)
	forceOver := a.testMode && testFlag("YTMP4_TEST_SHRINK_OVER_FILE")
	for try := 0; pl.Limit > 0 && (got > pl.Limit || forceOver && try == 0) && try < 2; try++ {
		pl.VKbps = retryKbps(pl, p.Dur, try)
		log.Printf("줄이기 %d: %d바이트 > 한도 %d → 2패스 %dk", j.ID, got, pl.Limit, pl.VKbps)
		a.mu.Lock()
		j.Pct, j.encStart, j.ETA, j.XSpeed = 0, time.Time{}, 0, 0
		a.mu.Unlock()
		a.setStage(j, "pass1")
		stderr, err = a.ffRun(j, ff, shrinkArgs(p, pl, j.Src, tmp, 1, passlog, zscale), p.Dur, 0, 45)
		if err == nil && !a.wasCanceled(j) {
			a.setStage(j, "pass2")
			stderr, err = a.ffRun(j, ff, shrinkArgs(p, pl, j.Src, tmp, 2, passlog, zscale), p.Dur, 45, 100)
		}
		if a.wasCanceled(j) {
			a.finishShrink(j, "", "", "")
			return
		}
		if err != nil {
			msg, hint := a.blameFF(explainFFAt(stderr, inSrc))
			a.finishShrink(j, msg, lastLines(stderr, 3), hint)
			return
		}
		got = fileSize(tmp)
	}
	if pl.Limit > 0 && got > pl.Limit {
		a.finishShrink(j, fmt.Sprintf("%s 안으로 줄이지 못했습니다(%s). ‘크기 정하기’로 더 작게 해 보세요.", fmtLimit(pl.Limit), fmtBytes(got)), "", "")
		return
	}
	if opt.norm().Mode == "quality" && got >= p.Size {
		a.mu.Lock()
		j.Note = fmt.Sprintf("다시 만들어도 원래 파일(%s)보다 작아지지 않아 새 파일을 만들지 않았습니다. 더 작은 화질을 골라 보세요.", fmtBytes(p.Size))
		a.mu.Unlock()
		a.finishShrink(j, "", "", "")
		return
	}
	if err := os.Rename(tmp, out); err != nil {
		hint := "folder"
		if inSrc {
			hint = ""
		}
		a.finishShrink(j, "줄인 파일을 저장하지 못했습니다.", err.Error(), hint)
		return
	}
	a.mu.Lock()
	j.Files, j.OutSize = []string{out}, got
	j.Folder = dir
	if !zscale && pl.Tone {
		j.Note = "HDR 영상의 색을 그대로 옮기지 못해 색이 조금 옅을 수 있습니다."
	}
	a.mu.Unlock()
	a.finishShrink(j, "", "", "")
}

// 시험용 스위치: 환경 변수가 가리키는 파일에 1 이 적혀 있으면 켜짐
func testFlag(env string) bool {
	b, err := os.ReadFile(os.Getenv(env))
	return err == nil && strings.TrimSpace(string(b)) == "1"
}

func (a *App) setStage(j *Job, s string) {
	a.mu.Lock()
	j.Stage = s
	a.mu.Unlock()
}

func (a *App) wasCanceled(j *Job) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return j.canceled
}

// ffmpeg 를 창 없이·낮은 우선순위로 돌리며 진행률을 from~to 사이로 옮긴다. 오류 출력 끝부분을 돌려준다
func (a *App) ffRun(j *Job, bin string, args []string, dur, from, to float64) (string, error) {
	cmd := exec.Command(bin, args...)
	hideWindow(cmd)
	lowPriority(cmd)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return "", err
	}
	var errBuf tailBuffer
	cmd.Stderr = &errBuf
	if err := cmd.Start(); err != nil {
		return err.Error(), err
	}
	a.mu.Lock()
	j.cmd = cmd
	if j.encStart.IsZero() {
		j.encStart = time.Now()
	}
	canceled := j.canceled
	a.mu.Unlock()
	if canceled {
		killTree(cmd)
	}
	var pr ffProg
	sc := bufio.NewScanner(stdout)
	for sc.Scan() {
		if !pr.line(sc.Text()) {
			continue
		}
		frac := clamp(float64(pr.outUs)/1e6/dur, 0, 1)
		if pr.end {
			frac = 1
		}
		a.mu.Lock()
		j.Pct = clamp(from+(to-from)*frac, 0, 99.5)
		j.XSpeed = pr.speed
		if el := time.Since(j.encStart).Seconds(); j.Pct > 1.5 && el > 1 {
			j.ETA = el * (100 - j.Pct) / j.Pct
		}
		a.mu.Unlock()
	}
	err = cmd.Wait()
	a.mu.Lock()
	j.cmd = nil
	a.mu.Unlock()
	return errBuf.String(), err
}

// 오류 출력은 끝부분 8KB 만
type tailBuffer struct{ b []byte }

func (t *tailBuffer) Write(p []byte) (int, error) {
	t.b = append(t.b, p...)
	if len(t.b) > 8192 {
		t.b = t.b[len(t.b)-8192:]
	}
	return len(p), nil
}
func (t *tailBuffer) String() string { return string(t.b) }

func lastLines(s string, n int) string {
	ls := strings.Split(strings.TrimSpace(s), "\n")
	return strings.Join(lastN(ls, n), "\n")
}

func (a *App) finishShrink(j *Job, msg, detail, hint string) {
	a.mu.Lock()
	j.cmd = nil
	j.XSpeed, j.ETA = 0, 0
	switch {
	case j.canceled:
		j.State, j.Stage = "cancel", ""
	case msg != "":
		j.State, j.Err, j.Detail, j.Hint = "error", msg, detail, hint
	default:
		j.State, j.Stage, j.Pct = "done", "done", 100
	}
	state, up, src := j.State, j.Upload, j.Src
	a.mu.Unlock()
	log.Printf("줄이기 %d 끝: %s %s %s", j.ID, state, msg, detail)
	if up && state == "done" {
		a.dropUpload(src) // 끌어다 놓아 가져온 원본: 다 줄였으면 지운다
	}
}

// 저장할 폴더: 원래 파일과 같은 폴더(쓸 수 없거나 끌어다 놓은 파일이면 저장 위치)
func (a *App) shrinkDir(j *Job) string {
	if !j.Upload {
		d := filepath.Dir(j.Src)
		if writable(d) {
			return d
		}
	}
	a.mu.Lock()
	d := a.settings.Folder
	a.mu.Unlock()
	os.MkdirAll(d, 0o755)
	return d
}

func writable(dir string) bool {
	f, err := os.CreateTemp(dir, ".ytmp4-w-*")
	if err != nil {
		return false
	}
	name := f.Name()
	f.Close()
	os.Remove(name)
	return true
}

// 같은 이름이 있으면 ‘이름 (2).mp4’ 처럼
func uniquePath(dir, base, ext string) string {
	p := filepath.Join(dir, base+ext)
	for i := 2; fileExists(p) || fileExists(p+".part"); i++ {
		p = filepath.Join(dir, fmt.Sprintf("%s (%d)%s", base, i, ext))
	}
	return p
}

func fileSize(p string) int64 {
	st, err := os.Stat(p)
	if err != nil {
		return 0
	}
	return st.Size()
}

// ffmpeg 에 그 필터가 있는가(HDR 색 바꾸기에 zscale·tonemap)
var filterCache sync.Map

func (a *App) hasFilter(ff, name string) bool {
	v, ok := filterCache.Load(ff)
	if !ok {
		out, _ := runQuiet(15*time.Second, ff, "-hide_banner", "-filters")
		v = out
		filterCache.Store(ff, out)
	}
	for _, ln := range strings.Split(v.(string), "\n") {
		f := strings.Fields(ln)
		if len(f) >= 2 && f[1] == name {
			return true
		}
	}
	return false
}

// ── 미리 보기 그림(목록·카드에 쓰는 작은 JPEG) ──
func (a *App) thumbFor(path string) (string, error) {
	st, err := os.Stat(path)
	if err != nil {
		return "", err
	}
	h := sha1.Sum([]byte(fmt.Sprintf("%s|%d|%d", path, st.Size(), st.ModTime().UnixNano())))
	dir := filepath.Join(a.dataDir, "thumbs")
	os.MkdirAll(dir, 0o755)
	out := filepath.Join(dir, hex.EncodeToString(h[:10])+".jpg")
	// 같은 그림을 동시에 두 번 만들지 않게(목록과 카드가 함께 부를 때)
	mu, _ := thumbLocks.LoadOrStore(out, &sync.Mutex{})
	mu.(*sync.Mutex).Lock()
	defer mu.(*sync.Mutex).Unlock()
	if fileExists(out) {
		return out, nil
	}
	p, err := a.probe(path)
	if err != nil || !p.HasVideo {
		return "", errNoVideo
	}
	ss := math.Min(1, p.Dur/3)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	tmp := out + ".tmp.jpg"
	cmd := exec.CommandContext(ctx, filepath.Join(a.binDir, "ffmpeg"+exeExt), "-hide_banner", "-nostdin", "-loglevel", "error", "-y",
		"-ss", strconv.FormatFloat(ss, 'f', 2, 64), "-i", path, "-frames:v", "1", "-vf", "scale=320:-2", "-q:v", "5", tmp)
	hideWindow(cmd)
	if err := cmd.Run(); err != nil || fileSize(tmp) == 0 {
		os.Remove(tmp)
		if err == nil {
			err = errors.New("그림 없음")
		}
		return "", err
	}
	return out, os.Rename(tmp, out)
}

var thumbLocks sync.Map

// ── 끌어다 놓은 파일 가져오기(브라우저는 파일 경로를 알려 주지 않아 내용을 받아 둔다) ──
func (a *App) uploadsDir() string { return filepath.Join(a.dataDir, "uploads") }

func (a *App) saveUpload(name string, r io.Reader) (string, error) {
	name = safeFileName(name)
	dir, err := os.MkdirTemp(a.uploadsDir(), "u")
	if err != nil {
		if os.MkdirAll(a.uploadsDir(), 0o755) != nil {
			return "", err
		}
		if dir, err = os.MkdirTemp(a.uploadsDir(), "u"); err != nil {
			return "", err
		}
	}
	p := filepath.Join(dir, name)
	f, err := os.Create(p)
	if err != nil {
		return "", err
	}
	_, err = io.Copy(f, r)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		os.RemoveAll(dir)
		return "", err
	}
	return p, nil
}

// 가져온 파일만 지운다(프로그램 폴더 uploads 안의 것)
func (a *App) dropUpload(p string) {
	up, _ := filepath.Abs(a.uploadsDir())
	ap, _ := filepath.Abs(p)
	if rel, err := filepath.Rel(up, ap); err != nil || strings.HasPrefix(rel, "..") || !strings.Contains(rel, string(filepath.Separator)) {
		return
	}
	a.mu.Lock()
	for _, j := range a.jobs { // 아직 그 파일을 쓸 작업이 있으면 남긴다
		if j.Src == p && (j.State == "wait" || j.State == "run") {
			a.mu.Unlock()
			return
		}
	}
	a.mu.Unlock()
	os.RemoveAll(filepath.Dir(ap))
}

func (a *App) isUpload(p string) bool {
	up, _ := filepath.Abs(a.uploadsDir())
	ap, _ := filepath.Abs(p)
	rel, err := filepath.Rel(up, ap)
	return err == nil && !strings.HasPrefix(rel, "..") && strings.Contains(rel, string(filepath.Separator))
}

// 윈도우 파일 이름에 못 쓰는 글자 바꾸기
func safeFileName(n string) string {
	n = filepath.Base(strings.ReplaceAll(n, "\\", "/"))
	n = strings.Map(func(r rune) rune {
		if r < 32 || strings.ContainsRune(`<>:"/\|?*`, r) {
			return '_'
		}
		return r
	}, n)
	n = strings.TrimRight(strings.TrimSpace(n), ". ")
	if n == "" || n == "." || n == ".." {
		n = "video.mp4"
	}
	if len(n) > 180 {
		ext := filepath.Ext(n)
		n = n[:180-len(ext)] + ext
	}
	return n
}

// ── 사람이 읽는 말 ──
func fmtBytes(b int64) string {
	switch {
	case b >= 1<<30:
		return strconv.FormatFloat(float64(b)/(1<<30), 'f', 2, 64) + "GB"
	case b >= 10<<20:
		return strconv.FormatFloat(float64(b)/(1<<20), 'f', 0, 64) + "MB"
	case b >= 1<<20:
		return strconv.FormatFloat(float64(b)/(1<<20), 'f', 1, 64) + "MB"
	}
	return strconv.FormatInt((b+1023)/1024, 10) + "KB"
}

// 한도는 정한 그대로(300MB·1GB·정한 MB)
func fmtLimit(b int64) string {
	if b >= 1_000_000_000 && b%1_000_000_000 == 0 {
		return strconv.FormatInt(b/1_000_000_000, 10) + "GB"
	}
	return strconv.FormatInt(b/1_000_000, 10) + "MB"
}

func fmtDurKo(s float64) string {
	t := int(math.Round(s))
	switch {
	case t >= 3600:
		return fmt.Sprintf("%d시간 %d분", t/3600, t%3600/60)
	case t >= 60:
		return fmt.Sprintf("%d분 %d초", t/60, t%60)
	}
	return fmt.Sprintf("%d초", t)
}

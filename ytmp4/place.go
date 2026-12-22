package main

// 받은 파일을 제자리에 두기(v1.3)
//
// yt-dlp 는 파일 이름(제목)만 보고 ‘이미 받은 것’으로 여긴다. 그래서 저장 폴더에서 바로 받으면
//   - 제목이 같은 다른 영상이나 같은 영상의 다른 화질을 받지 않고,
//   - MP3 로 받을 때는 이미 있던 파일의 채널·표지를 새 영상 것으로 바꾸거나, MP4 를 MP3 로 바꾸고 지우기도 한다.
//
// 그래서 저장 폴더 안의 빈 임시 폴더(.ytmp4-xxxxxx)에서 받게 하고(이미 있는 파일은 yt-dlp 가 보지 못한다),
// 다 받으면 이 프로그램이 영상 번호와 화질을 견줘 이름을 정해 옮긴다. 정말 같은 것이 이미 있으면 받기 전에 멈춘다.
// 재생목록·채널은 전과 같이 저장 폴더에서 바로 받는다(많게는 수백 개라, 다시 받을 때 이미 있는 것을 건너뛰어야 하므로).
import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
)

// 어느 영상의 어느 화질인가
type Media struct {
	ID    string  `json:"id,omitempty"`    // 영상 번호, 유튜브가 아니면 영상 주소(모르면 빈 값)
	Dur   float64 `json:"dur,omitempty"`   // 길이(초)
	P     int     `json:"p,omitempty"`     // MP4: 짧은 쪽 화소(1080p 의 1080)
	Codec string  `json:"codec,omitempty"` // MP4: h264 · vp9 · av1
	Kbps  int     `json:"kbps,omitempty"`  // MP3: 음질
	Size  int64   `json:"size,omitempty"`  // 기록한 때의 파일 크기(바뀌었으면 기록을 믿지 않는다)
	At    int64   `json:"at,omitempty"`    // 기록한 때
}

// 지금 받는 것
func (j *Job) media() Media {
	m := Media{ID: j.vid, Dur: max(j.Duration, 0)}
	if j.Format == "mp3" {
		q := j.Quality
		if !aqualities[q] {
			q = "192"
		}
		m.Kbps, _ = strconv.Atoi(q)
		return m
	}
	m.P, m.Codec = shortSide(j.width, j.Height), codecOf(j.VCodec)
	return m
}

func shortSide(w, h int) int {
	if w > 0 && w < h {
		return w // 세로 영상(쇼츠)
	}
	return max(h, 0)
}

func codecOf(s string) string {
	s = strings.ToLower(s)
	switch {
	case strings.HasPrefix(s, "avc1"), strings.HasPrefix(s, "h264"):
		return "h264"
	case strings.HasPrefix(s, "vp9"), strings.HasPrefix(s, "vp09"):
		return "vp9"
	case strings.HasPrefix(s, "av01"), strings.HasPrefix(s, "av1"):
		return "av1"
	}
	return ""
}

// 같은 영상인가: 영상 번호로. 번호를 모르는 파일(v1.2 까지 받은 MP4)은 길이로(유튜브는 초 단위로 알려 준다)
func sameVideo(want, have Media) bool {
	if want.ID != "" && have.ID != "" {
		return want.ID == have.ID
	}
	return want.Dur > 0 && have.Dur > 0 && math.Abs(want.Dur-have.Dur) <= 2
}

// 같은 화질(음질)인가. 어느 한쪽을 모르면 같은 것으로 본다
func sameQuality(want, have Media) bool {
	if want.Kbps > 0 {
		return have.Kbps == 0 || max(want.Kbps, have.Kbps)-min(want.Kbps, have.Kbps) <= 8
	}
	if want.P == 0 || have.P == 0 {
		return true
	}
	return want.P == have.P && (want.Codec == "" || have.Codec == "" || want.Codec == have.Codec)
}

// 이름 뒤에 붙일 화질 표시: 320kbps · 720p, 해상도가 같으면 영상 형식(VP9 등)
func qualityMark(want, have Media) string {
	if want.Kbps > 0 {
		return fmt.Sprintf("%dkbps", want.Kbps)
	}
	if want.P == have.P {
		return map[string]string{"h264": "H.264", "vp9": "VP9", "av1": "AV1"}[want.Codec]
	}
	return fmt.Sprintf("%dp", want.P)
}

// 저장할 이름을 정한다.
//   - 그 이름이 비어 있으면 그대로
//   - 같은 영상·같은 화질이 이미 있으면 그 파일과 have=true
//   - 제목만 같은 다른 영상이면 ‘제목 (2)’, 같은 영상의 다른 화질이면 ‘제목 (720p)’. note 는 화면에 보일 까닭
func (a *App) placeFor(dir, base, ext string, want Media) (p string, have bool, note string) {
	p = filepath.Join(dir, base+ext)
	if !taken(p) {
		return p, false, ""
	}
	mark, first := "", a.mediaOf(p)
	switch {
	case !sameVideo(want, first):
		note = "제목이 같은 다른 영상이 있어 이름 뒤에 번호를 붙였습니다"
	case sameQuality(want, first):
		return p, true, ""
	default:
		mark = " (" + qualityMark(want, first) + ")"
		note = "같은 영상을 다른 화질로 받아 둔 파일이 있어 이름 뒤에 화질을 붙였습니다"
		if want.Kbps > 0 {
			note = "같은 영상을 다른 음질로 받아 둔 파일이 있어 이름 뒤에 음질을 붙였습니다"
		}
	}
	for i := 1; ; i++ {
		name := base + mark
		if i > 1 {
			name += fmt.Sprintf(" (%d)", i)
		} else if mark == "" {
			continue
		}
		p = filepath.Join(dir, name+ext)
		if !taken(p) {
			return p, false, note
		}
		if m := a.mediaOf(p); sameVideo(want, m) && sameQuality(want, m) {
			return p, true, ""
		}
	}
}

func taken(p string) bool {
	_, err := os.Lstat(p)
	return err == nil
}

// 받기 직전(제목·화질을 안 때): 같은 영상을 같은 화질로 이미 받아 두었으면 그 파일을 적고 true
func (a *App) alreadyHave(j *Job) bool {
	a.mu.Lock()
	skip := j.stage == "" || j.name == "" || j.canceled || j.multi // 여럿이면 하나 때문에 멈추지 않는다
	want, dir, name, mp3 := j.media(), j.Folder, j.name, j.Format == "mp3"
	a.mu.Unlock()
	if skip {
		return false
	}
	ext := ".mp4"
	if mp3 {
		ext = ".mp3"
	}
	p, have, _ := a.placeFor(dir, strings.TrimSuffix(name, filepath.Ext(name)), ext, want)
	if have {
		a.mu.Lock()
		j.have = p
		a.mu.Unlock()
	}
	return have
}

// 이미 있는 파일이 어느 영상의 어느 화질인지: 받을 때 적어 둔 기록, 없으면 파일을 읽어서
func (a *App) mediaOf(p string) Media {
	st, err := os.Stat(p)
	if err != nil || st.IsDir() {
		return Media{}
	}
	a.histMu.Lock()
	m, ok := a.hist[pathKey(p)]
	a.histMu.Unlock()
	if ok && m.Size == st.Size() {
		return m
	}
	out, err := runQuiet(15*time.Second, filepath.Join(a.binDir, "ffprobe"+exeExt), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", "-i", p)
	if err != nil {
		return Media{}
	}
	return parseMedia(out, strings.EqualFold(filepath.Ext(p), ".mp3"))
}

func parseMedia(out string, mp3 bool) Media {
	if i := strings.IndexByte(out, '{'); i > 0 { // 경고가 앞에 섞일 수 있다
		out = out[i:]
	}
	var o struct {
		Streams []struct {
			CodecType string `json:"codec_type"`
			BitRate   string `json:"bit_rate"`
		} `json:"streams"`
		Format struct {
			Tags map[string]string `json:"tags"`
		} `json:"format"`
	}
	pr, err := parseProbe([]byte(out), "")
	if err != nil || json.Unmarshal([]byte(out), &o) != nil {
		return Media{}
	}
	m := Media{Dur: pr.Dur}
	if !mp3 {
		m.P, m.Codec = shortSide(pr.W, pr.H), codecOf(pr.VCodec)
		return m
	}
	for _, s := range o.Streams {
		if s.CodecType == "audio" {
			b, _ := strconv.Atoi(s.BitRate)
			m.Kbps = (b + 500) / 1000
			break
		}
	}
	tag := map[string]string{} // MP3 에는 받을 때 넣은 영상 주소가 있다(purl·comment)
	for k, v := range o.Format.Tags {
		tag[strings.ToLower(k)] = strings.TrimSpace(v)
	}
	if m.ID = videoID(tag["purl"]); m.ID == "" {
		m.ID = videoID(tag["comment"])
	}
	if m.ID == "" && strings.HasPrefix(tag["purl"], "http") {
		m.ID = tag["purl"]
	}
	return m
}

// 유튜브 주소에서 영상 번호
func videoID(s string) string {
	u, err := url.Parse(strings.TrimSpace(s))
	if err != nil {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	switch {
	case host == "youtu.be":
		return strings.Trim(u.Path, "/")
	case host != "youtube.com" && !strings.HasSuffix(host, ".youtube.com"):
		return ""
	case u.Query().Get("v") != "":
		return u.Query().Get("v")
	}
	if part := strings.Split(strings.Trim(u.Path, "/"), "/"); len(part) == 2 && (part[0] == "shorts" || part[0] == "live" || part[0] == "embed") {
		return part[1]
	}
	return ""
}

// ── 받은 기록(downloads.json): 파일 → 영상 번호·화질 ──
const maxHistory = 3000

func pathKey(p string) string {
	p = filepath.Clean(p)
	if runtime.GOOS == "windows" {
		return strings.ToLower(p) // 윈도우는 대소문자를 가리지 않는다
	}
	return p
}

func (a *App) historyFile() string { return filepath.Join(a.dataDir, "downloads.json") }

func (a *App) loadHistory() {
	h := map[string]Media{}
	if b, err := os.ReadFile(a.historyFile()); err == nil {
		json.Unmarshal(b, &h)
	}
	if h == nil {
		h = map[string]Media{}
	}
	a.histMu.Lock()
	a.hist = h
	a.histMu.Unlock()
}

func (a *App) remember(p string, m Media) {
	st, err := os.Stat(p)
	if err != nil {
		return
	}
	m.Size, m.At = st.Size(), time.Now().Unix()
	a.histMu.Lock()
	defer a.histMu.Unlock()
	if a.hist == nil {
		a.hist = map[string]Media{}
	}
	a.hist[pathKey(p)] = m
	if len(a.hist) > maxHistory { // 오래된 것부터 버린다
		keys := make([]string, 0, len(a.hist))
		for k := range a.hist {
			keys = append(keys, k)
		}
		sort.Slice(keys, func(i, k int) bool { return a.hist[keys[i]].At < a.hist[keys[k]].At })
		for _, k := range keys[:len(keys)-maxHistory*9/10] {
			delete(a.hist, k)
		}
	}
	b, _ := json.Marshal(a.hist)
	tmp := a.historyFile() + ".tmp"
	if os.WriteFile(tmp, b, 0o644) == nil {
		os.Rename(tmp, a.historyFile())
	}
}

// ── 임시 폴더 ──
var stageRe = regexp.MustCompile(`^\.ytmp4-[0-9a-f]{6}$`)

// 임시 폴더에서 받을 주소인가: 영상 하나를 가리키는 유튜브 주소와 다른 사이트의 주소.
// 유튜브의 채널·검색 주소는 재생목록처럼 바로 받는다
func oneVideo(s string) bool {
	u, err := url.Parse(s)
	if err != nil {
		return true
	}
	if host := strings.ToLower(u.Hostname()); host != "youtube.com" && !strings.HasSuffix(host, ".youtube.com") {
		return true
	}
	return u.Query().Get("v") != "" || oneVideoRe.MatchString(u.Path)
}

var oneVideoRe = regexp.MustCompile(`^/(shorts|live|embed|clip|v|e)/[^/]`)

// 저장 폴더 안에 만든다(같은 드라이브라 큰 파일도 바로 옮겨진다). 어디에 만들었는지 적어 두어,
// 받는 중에 컴퓨터가 꺼지면 다음에 켤 때 지운다
func (a *App) makeStage(j *Job) error {
	var err error
	for i := 0; i < 5; i++ {
		dir := filepath.Join(j.Folder, ".ytmp4-"+randHex(3))
		if err = os.Mkdir(dir, 0o755); err == nil {
			a.mu.Lock()
			j.stage = dir
			a.mu.Unlock()
			os.WriteFile(a.stageFile(), []byte(dir), 0o644)
			return nil
		}
		if !os.IsExist(err) {
			break
		}
	}
	return err
}

func (a *App) stageFile() string { return filepath.Join(a.dataDir, "work.txt") }

func (a *App) dropStage(j *Job) {
	a.mu.Lock()
	dir, keep := j.stage, j.keep
	j.stage = ""
	a.mu.Unlock()
	if dir != "" && (keep || removeStage(dir)) {
		os.Remove(a.stageFile())
	}
}

// 지난번에 끝까지 못 지운 임시 폴더(적어 둔 것만)
func (a *App) tidyStage() {
	b, err := os.ReadFile(a.stageFile())
	if err != nil {
		return
	}
	if removeStage(strings.TrimSpace(string(b))) {
		os.Remove(a.stageFile())
	}
}

func removeStage(dir string) bool {
	if !filepath.IsAbs(dir) || !stageRe.MatchString(filepath.Base(dir)) {
		return true // 우리가 만든 이름이 아니면 건드리지 않는다
	}
	var err error
	for i := 0; i < 20; i++ {
		if err = os.RemoveAll(dir); err == nil {
			return true
		}
		time.Sleep(150 * time.Millisecond) // 막 멈춘 프로그램이 파일을 놓을 때까지(윈도우)
	}
	log.Printf("임시 폴더를 지우지 못함: %v", err)
	return false
}

// ── 받은 뒤 ──

// yt-dlp 가 파일 하나를 다 받을 때마다([done]) 곧바로 저장 폴더로 옮긴다. 여럿을 받다 멈춰도 다 받은 것은 남는다
func (a *App) placeDone(j *Job) {
	a.mu.Lock()
	n, stage, fresh, m := len(j.Files)-1, j.stage, j.sawDL, j.media()
	a.mu.Unlock()
	if n < 0 || !fileExists(j.Files[n]) { // 파일이 없으면 합치지 못한 것 → settle 에서 알린다
		return
	}
	if stage == "" { // 바로 받은 것은 어느 영상인지 적어만 둔다(있어서 건너뛴 것은 정말 그 영상인지 모르므로 빼고)
		if fresh {
			a.remember(j.Files[n], m)
		}
		return
	}
	p, existed, note := a.place(j, j.Files[n])
	a.mu.Lock()
	j.Files[n], j.Existed, j.placed = p, existed && !j.multi, true
	if note != "" {
		j.Note = note
	}
	a.mu.Unlock()
}

// 이름을 정해 옮긴다. existed 는 받는 사이에 같은 것이 생겨 그것을 쓴다는 뜻
func (a *App) place(j *Job, got string) (p string, existed bool, note string) {
	a.mu.Lock()
	want, dir, stage := j.media(), j.Folder, j.stage
	a.mu.Unlock()
	ext := filepath.Ext(got)
	p, existed, note = a.placeFor(dir, strings.TrimSuffix(filepath.Base(got), ext), ext, want)
	if existed {
		return p, true, ""
	}
	if err := moveFile(got, p); err != nil { // 받은 파일을 버리지 않고 그 자리에 둔다
		log.Printf("받기 %d: 옮기지 못함: %v", j.ID, err)
		a.mu.Lock()
		j.keep = true
		a.mu.Unlock()
		return got, false, "저장 폴더로 옮기지 못해 그 안의 ‘" + filepath.Base(stage) + "’ 폴더에 두었습니다. ‘폴더에서 보기’로 확인하세요"
	}
	a.remember(p, want)
	return p, false, note
}

// yt-dlp 가 끝난 뒤. 돌려주는 글이 비어 있으면 finish 가 yt-dlp 의 오류 글로 정한다
func (a *App) settle(j *Job, code int) (rc int, msg, detail, hint string) {
	a.mu.Lock()
	canceled, have, placed, many := j.canceled, j.have, j.placed, j.direct || j.multi
	dir, name, ext := j.dir, j.name, ".mp4"
	if j.Format == "mp3" {
		ext = ".mp3"
	}
	files, errs := append([]string(nil), j.Files...), append([]string(nil), j.errLines...)
	warns := strings.Join(lastN(j.warnLines, 2), "\n")
	a.mu.Unlock()
	broken := func() bool { return code != 0 && len(errs) == 0 && len(files) == 0 && !a.tools.runs("ytdlp") }
	switch {
	case have != "": // 같은 것이 이미 있어 받기 전에 멈췄다
		a.settled(j, have, true, "")
		return 0, "", "", ""
	case placed && !many: // 파일이 제자리에 있으니 마지막 순간의 취소·오류는 없던 것으로
		a.settled(j, files[len(files)-1], j.Existed, j.Note)
		return 0, "", "", ""
	case canceled:
		return code, "", "", ""
	case broken():
		a.mu.Lock()
		j.Tool = "ytdlp"
		a.mu.Unlock()
		return code, "yt-dlp 가 망가져 실행되지 않습니다. ‘도구 다시 받기’를 누르세요.", "yt-dlp 종료 코드 " + strconv.Itoa(code), "setup"
	case many:
		a.dropUnmerged(j, files)
		return code, "", "", ""
	case code != 0 || len(errs) > 0:
		// 결과 파일은 다 만들어졌는데 마무리(표지·태그 넣기)에서 난 오류면 그 파일을 쓴다
		got := a.finishedFile(dir, name, ext)
		if got == "" {
			return code, "", "", ""
		}
		log.Printf("받기 %d: 마무리 오류지만 파일은 다 받음: %s", j.ID, strings.Join(errs, " / "))
		p, existed, note := a.place(j, got)
		if note == "" && !existed {
			note = "마무리하다 오류가 났지만 영상은 끝까지 받았습니다"
			if ext == ".mp3" {
				note = "소리는 끝까지 받았지만 표지 그림이나 제목 태그를 넣지 못했습니다"
			}
		}
		a.settled(j, p, existed, note)
		return 0, "", "", ""
	case hasParts(dir):
		return -1, "영상과 소리를 하나로 합치지 못했습니다. 도구(FFmpeg)가 망가진 것 같습니다. ‘도구 다시 받기’를 누른 뒤 다시 받으세요.", warns, "setup"
	}
	return -1, "받은 파일을 찾지 못했습니다. 보안 프로그램이 지웠는지 확인하고 다시 받아 보세요.", strings.Join(files, "\n"), ""
}

func (a *App) settled(j *Job, p string, existed bool, note string) {
	a.mu.Lock()
	j.Files, j.Existed, j.Note = []string{p}, existed, note
	j.errLines, j.warnLines, j.canceled = nil, nil, false
	a.mu.Unlock()
}

// 오류로 끝났어도 결과 파일이 온전히 있으면 그 경로. 원본이나 조각이 함께 남아 있으면 바꾸다 만 것이라 쓰지 않는다
func (a *App) finishedFile(dir, name, ext string) string {
	if dir == "" || name == "" {
		return ""
	}
	want := strings.TrimSuffix(name, filepath.Ext(name)) + ext
	ents, err := os.ReadDir(dir)
	if err != nil {
		return ""
	}
	for _, e := range ents {
		n := strings.ToLower(e.Name())
		switch filepath.Ext(n) {
		case ".jpg", ".jpeg", ".png", ".webp": // 표지 그림
			continue
		}
		if e.Name() != want && !strings.HasSuffix(n, ".temp"+ext) { // .temp.mp3: 태그를 넣다 만 것
			return ""
		}
	}
	p := filepath.Join(dir, want)
	if fileSize(p) == 0 || a.mediaOf(p).Dur <= 0 {
		return ""
	}
	return p
}

var partRe = regexp.MustCompile(`(?i)\.f\d+[a-z0-9-]*\.(mp4|m4a|webm|mkv)$`)

// 합치기 전의 영상·소리 조각이 남아 있는가
func hasParts(dir string) bool {
	ents, _ := os.ReadDir(dir)
	for _, e := range ents {
		if partRe.MatchString(e.Name()) {
			return true
		}
	}
	return false
}

// 여럿을 받을 때: 합치지 못해 파일이 없는 것은 받지 못한 것으로 센다
func (a *App) dropUnmerged(j *Job, files []string) {
	var kept []string
	for _, f := range files {
		if fileExists(f) {
			kept = append(kept, f)
		}
	}
	if len(kept) == len(files) {
		return
	}
	a.mu.Lock()
	for range len(files) - len(kept) {
		j.errLines = append(j.errLines, "Postprocessing: ffmpeg not found")
	}
	j.Files, j.sweep = kept, true
	a.mu.Unlock()
}

func moveFile(src, dst string) error {
	var err error
	for i := 0; i < 24; i++ { // 백신·동기화 프로그램이 새 파일을 잠깐 붙들 수 있다(윈도우). 길어도 6초
		if err = os.Rename(src, dst); err == nil || os.IsNotExist(err) {
			return err
		}
		time.Sleep(250 * time.Millisecond)
	}
	return err
}

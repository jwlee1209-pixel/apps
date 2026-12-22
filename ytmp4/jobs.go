package main

import (
	"bufio"
	"encoding/json"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

type Job struct {
	ID       int      `json:"id"`
	URL      string   `json:"url"`
	Format   string   `json:"format"`  // mp4 | mp3
	Quality  string   `json:"quality"` // MP4: 1080·720·480·360·best, MP3: 320·192·128(kbps)
	Playlist bool     `json:"playlist"`
	Folder   string   `json:"folder"`
	State    string   `json:"state"` // wait | run | done | error | cancel
	Stage    string   `json:"stage"` // start | video | audio | single | merge
	Title    string   `json:"title"`
	Uploader string   `json:"uploader"`
	Thumb    string   `json:"thumb"`
	Duration float64  `json:"duration"`
	Height   int      `json:"height"`
	VCodec   string   `json:"vcodec"`
	PlTitle  string   `json:"plTitle"`
	Index    int      `json:"index"` // 재생목록: 지금 몇 번째
	Count    int      `json:"count"` // 재생목록: 모두 몇 개
	Pct      float64  `json:"pct"`
	Speed    float64  `json:"speed"` // 바이트/초
	ETA      float64  `json:"eta"`   // 초
	Files    []string `json:"files"`
	Existed  bool     `json:"existed"` // 이미 받아 둔 파일
	Failed   int      `json:"failed"`  // 재생목록: 못 받은 영상 수
	Err      string   `json:"err"`
	Detail   string   `json:"detail"`
	Hint     string   `json:"hint"` // update | setup | folder
	Tool     string   `json:"tool"` // hint 가 setup 일 때 다시 받을 도구(비면 ffmpeg)
	Had      int      `json:"had"`  // 재생목록: 이미 있어 건너뛴 영상 수
	// 동영상 줄이기(Kind == "shrink")
	Kind    string    `json:"kind"`    // "" 유튜브 받기 | shrink 줄이기
	Src     string    `json:"src"`     // 줄일 파일
	SrcSize int64     `json:"srcSize"` // 원래 크기
	Opt     ShrinkOpt `json:"opt"`
	Plan    *Plan     `json:"plan"`
	Info    *Probe    `json:"info"`
	OutSize int64     `json:"outSize"`
	Note    string    `json:"note"`   // 줄이지 않은 까닭, 이름을 바꿔 저장한 까닭 등
	Upload  bool      `json:"upload"` // 끌어다 놓아 프로그램 폴더로 가져온 원본(다 줄이면 지움)
	XSpeed  float64   `json:"xspeed"` // 줄이는 빠르기(배속)

	started  time.Time
	encStart time.Time
	cmd      *exec.Cmd
	canceled bool
	// 제자리에 두기(place.go)
	direct bool   // 저장 폴더에서 바로 받는다(재생목록·채널)
	stage  string // 받는 동안 쓰는 임시 폴더
	dir    string // 그 안에서 지금 영상을 받는 폴더
	name   string // yt-dlp 가 정한 파일 이름
	vid    string // 영상 번호(유튜브가 아니면 영상 주소)
	width  int
	multi  bool   // 재생목록 주소가 아닌데 영상이 여럿
	have   string // 같은 영상·같은 화질이 이미 있으면 그 파일
	placed bool   // 다 받은 파일을 제자리에 두었다
	keep   bool   // 옮기지 못한 파일이 있어 임시 폴더를 지우지 않는다
	sweep  bool   // 바로 받을 때: 합치지 못한 조각을 지울 것
	// 영상 하나의 진행 상황
	vfmt, afmt          string
	vTot, aTot          float64
	vDone, aDone        float64
	sawDL               bool
	itemPct             float64
	errLines, warnLines []string
}

// 화질 → yt-dlp 정렬 기준(-S). 해상도를 먼저 맞추고, 같은 해상도면 어느 프로그램에서나 열리는 H.264·AAC.
// 최고 화질은 4K까지 VP9(윈도우 10·11 기본 지원). HDR 보다 SDR(+hdr): 일반 화면에서 색이 바래지 않게
var sortFor = map[string]string{
	"1080": "lang,res:1080,vcodec:h264,quality,fps,+hdr,acodec:aac",
	"720":  "lang,res:720,vcodec:h264,quality,fps,+hdr,acodec:aac",
	"480":  "lang,res:480,vcodec:h264,quality,fps,+hdr,acodec:aac",
	"360":  "lang,res:360,vcodec:h264,quality,fps,+hdr,acodec:aac",
	"best": "lang,res,vcodec:vp9,quality,fps,+hdr,acodec:aac",
}

const progressTpl = "download:[dl]%(info.id)s|%(info.format_id)s|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s"
const nameTpl = "before_dl:[name]%(filename)j"
const infoTpl = "before_dl:[info]%(.{id,extractor_key,webpage_url,title,uploader,channel,duration,thumbnail,width,height,vcodec,acodec,format_id,playlist_index,playlist_count,n_entries,playlist_title})j"

func buildArgs(j *Job, binDir string, haveDeno bool) []string {
	dir, name := j.Folder, "%(title).150B.%(ext)s"
	if j.stage != "" {
		dir, name = j.stage, "%(autonumber)d/"+name // 주소 하나에 영상이 여럿이어도 저마다 빈 폴더에
	}
	args := []string{
		"--ignore-config", "--newline", "--no-colors", "--encoding", "utf-8",
		"--no-mtime", "--progress", "--progress-delta", "0.5",
		"--progress-template", progressTpl,
		"--print", nameTpl, // info 보다 먼저: 이름을 알고 나서 이미 있는지 본다
		"--print", infoTpl,
		"--print", "after_move:[done]%(filepath)j",
		"--ffmpeg-location", binDir,
	}
	if haveDeno {
		args = append(args, "--js-runtimes", "deno:"+filepath.Join(binDir, "deno"+exeExt))
	}
	if j.Format == "mp3" {
		// 가장 좋은 소리만 받아 MP3 로 바꾸고, 음악 앱에서 보이게 제목·채널(태그)과 썸네일(표지 그림)을 넣는다.
		// 썸네일을 못 받아도 경고만 하고 MP3 는 만든다
		q := j.Quality
		if !aqualities[q] {
			q = "192"
		}
		f := "ba/b"
		if j.stage == "" {
			// 소리만 따로 없으면 영상(b)을 받아 바꾸는데, 저장 폴더에서 바로 받으면(재생목록·채널)
			// 전에 받아 둔 같은 이름의 MP4 를 제 것으로 알고 바꾼 뒤 지울 수 있다 → 소리만
			f = "ba"
		}
		args = append(args, "-f", f, "-x", "--audio-format", "mp3", "--audio-quality", q+"K",
			"--embed-metadata", "--embed-thumbnail")
	} else {
		sort := sortFor[j.Quality]
		if sort == "" {
			sort = sortFor["1080"]
		}
		args = append(args, "--merge-output-format", "mp4", "--remux-video", "mp4", "-S", sort, "-f", "bv*+ba/b")
	}
	args = append(args, "-P", dir, "--windows-filenames")
	if j.Playlist {
		args = append(args, "--yes-playlist", "--ignore-errors",
			"-o", "%(playlist_title,playlist_id|재생목록).80B/%(playlist_index&{:03d} |)s%(title).120B.%(ext)s")
	} else {
		args = append(args, "--no-playlist", "-o", name)
	}
	return append(args, "--", j.URL)
}

// ── 대기열: 한 번에 하나씩 ──
func (a *App) kick() {
	select {
	case a.wake <- struct{}{}:
	default:
	}
}

func (a *App) worker() {
	t := time.NewTicker(time.Second)
	defer t.Stop()
	for {
		select {
		case <-a.quit:
			return
		case <-a.wake:
		case <-t.C:
		}
		for {
			if !a.tools.ready() || a.tools.busy() {
				break // 도구가 준비되거나 업데이트가 끝나면 다시
			}
			a.mu.Lock()
			var next *Job
			for _, j := range a.jobs {
				if j.State == "wait" {
					next = j
					break
				}
			}
			if next != nil {
				next.State, next.Stage, next.started = "run", "start", time.Now()
			}
			a.mu.Unlock()
			if next == nil {
				break
			}
			if next.Kind == "shrink" {
				a.runShrink(next)
			} else {
				a.runJob(next)
			}
		}
	}
}

func (a *App) activeJobLocked() bool {
	for _, j := range a.jobs {
		if j.State == "run" {
			return true
		}
	}
	return false
}

func (a *App) runJob(j *Job) {
	code, msg, detail, hint := a.download(j)
	a.dropStage(j)
	a.finish(j, code, msg, detail, hint)
}

func (a *App) download(j *Job) (code int, msg, detail, hint string) {
	if err := os.MkdirAll(j.Folder, 0o755); err != nil {
		return -1, "저장 폴더를 만들 수 없습니다: " + j.Folder, err.Error(), "folder"
	}
	if j.direct = j.Playlist || !oneVideo(j.URL); !j.direct {
		if err := a.makeStage(j); err != nil {
			return -1, "저장 폴더에 쓸 수 없습니다. 다른 폴더를 고르세요.", err.Error(), "folder"
		}
	}
	haveDeno := fileExists(filepath.Join(a.binDir, "deno"+exeExt))
	cmd := exec.Command(filepath.Join(a.binDir, "yt-dlp"+exeExt), buildArgs(j, a.binDir, haveDeno)...)
	hideWindow(cmd)
	cmd.Env = append(os.Environ(), "PYTHONIOENCODING=utf-8", "PYTHONUTF8=1")
	cmd.Dir = j.Folder
	stdout, _ := cmd.StdoutPipe()
	stderr, _ := cmd.StderrPipe()
	log.Printf("받기 %d: %s (%s)", j.ID, j.URL, j.Quality)
	if err := cmd.Start(); err != nil {
		a.mu.Lock()
		j.Tool = "ytdlp"
		a.mu.Unlock()
		return -1, "yt-dlp 를 실행하지 못했습니다. ‘도구 다시 받기’를 누르세요.", err.Error(), "setup"
	}
	a.mu.Lock()
	j.cmd = cmd
	canceled := j.canceled
	a.mu.Unlock()
	if canceled {
		killTree(cmd)
	}
	var wg sync.WaitGroup
	wg.Add(2)
	go func() { defer wg.Done(); a.readLines(j, stdout, false) }()
	go func() { defer wg.Done(); a.readLines(j, stderr, true) }()
	wg.Wait()
	err := cmd.Wait()
	a.mu.Lock()
	j.cmd = nil // 끝난 프로그램을 뒤늦게 멈추려 하지 않게
	a.mu.Unlock()
	if err != nil {
		code = 1
		if ee, ok := err.(*exec.ExitError); ok {
			code = ee.ExitCode()
		}
	}
	return a.settle(j, code)
}

func (a *App) readLines(j *Job, r io.ReadCloser, isErr bool) {
	sc := bufio.NewScanner(r)
	sc.Buffer(make([]byte, 64*1024), 4<<20)
	for sc.Scan() {
		line := strings.TrimRight(sc.Text(), "\r")
		a.mu.Lock()
		if isErr {
			j.onErrLine(line)
		} else {
			j.onLine(line)
		}
		a.mu.Unlock()
		if !isErr && strings.HasPrefix(line, "[done]") {
			a.placeDone(j)
		}
		if !isErr && strings.HasPrefix(line, "[info]") && a.alreadyHave(j) {
			// 같은 것이 이미 있으니 받지 않는다. 출력 통로를 닫으면 yt-dlp 가 스스로 끝난다(안 끝나면 6초 뒤 강제로)
			r.Close()
			a.killLater(j, 6*time.Second)
			return
		}
	}
}

func (a *App) killLater(j *Job, d time.Duration) {
	a.mu.Lock()
	cmd := j.cmd
	a.mu.Unlock()
	time.AfterFunc(d, func() {
		a.mu.Lock()
		alive := cmd != nil && j.cmd == cmd
		a.mu.Unlock()
		if alive {
			killTree(cmd)
		}
	})
}

// 출력 한 줄 반영(잠금 안에서)
func (j *Job) onLine(line string) {
	switch {
	case strings.HasPrefix(line, "[name]"):
		var p string
		if json.Unmarshal([]byte(line[6:]), &p) == nil {
			j.dir, j.name = filepath.Split(p)
		}
	case strings.HasPrefix(line, "[info]"):
		var m map[string]any
		if json.Unmarshal([]byte(line[6:]), &m) != nil {
			return
		}
		j.Title, j.Uploader = str(m["title"]), str(m["uploader"])
		if j.Uploader == "" {
			j.Uploader = str(m["channel"])
		}
		j.Thumb = str(m["thumbnail"])
		j.Duration = num(m["duration"])
		j.vid = str(m["id"])
		if k, u := str(m["extractor_key"]), str(m["webpage_url"]); u != "" && !strings.EqualFold(k, "Youtube") {
			j.vid = u // 다른 사이트는 다른 영상이 같은 번호를 쓰기도 해 영상 주소로
		}
		j.width, j.Height = int(num(m["width"])), int(num(m["height"]))
		j.VCodec = str(m["vcodec"])
		if pt := str(m["playlist_title"]); pt != "" {
			j.PlTitle = pt
		}
		if i := int(num(m["playlist_index"])); i > 0 {
			j.Index = i
			j.multi = !j.Playlist && num(m["n_entries"]) != 1
		}
		for _, k := range []string{"playlist_count", "n_entries"} {
			if c := int(num(m[k])); c > j.Count {
				j.Count = c
			}
		}
		parts := strings.Split(str(m["format_id"]), "+")
		j.vfmt, j.afmt = parts[0], ""
		if len(parts) > 1 {
			j.afmt = parts[len(parts)-1]
		}
		j.vTot, j.aTot, j.vDone, j.aDone, j.sawDL, j.itemPct = 0, 0, 0, 0, false, 0
		j.Stage, j.Speed, j.ETA = "start", 0, 0
		j.updatePct()
	case strings.HasPrefix(line, "[dl]"):
		f := strings.Split(line[4:], "|")
		if len(f) < 8 {
			return
		}
		fmtID, status := f[1], f[2]
		done, tot, est := num(f[3]), num(f[4]), num(f[5])
		if tot <= 0 {
			tot = est
		}
		if status == "finished" && tot <= 0 {
			tot = done
		}
		j.sawDL = true
		audio := j.afmt != "" && fmtID == j.afmt
		if audio {
			j.aDone = done
			if tot > 0 {
				j.aTot = tot
			}
			j.Stage = "audio"
		} else {
			j.vDone = done
			if tot > 0 {
				j.vTot = tot
			}
			if j.afmt != "" {
				j.Stage = "video"
			} else {
				j.Stage = "single"
			}
		}
		if status == "finished" {
			if audio {
				j.aDone = j.aTot
			} else {
				j.vDone = j.vTot
			}
			if audio || j.afmt == "" {
				j.Stage = "merge" // 다 받았으면 합치기(또는 마무리)
			}
		}
		if sp := num(f[6]); sp >= 0 {
			j.Speed = sp
		}
		j.ETA = num(f[7])
		j.updatePct()
	case strings.HasPrefix(line, "[done]"):
		var p string
		if json.Unmarshal([]byte(line[6:]), &p) != nil || p == "" {
			return
		}
		j.Files = append(j.Files, p)
		if !j.sawDL {
			j.Existed = true
			j.Had++
		}
		j.itemPct, j.Stage, j.Speed, j.ETA = 100, "done", 0, 0
		j.updatePct()
	}
}

func (j *Job) onErrLine(line string) {
	if strings.HasPrefix(line, "ERROR:") {
		j.errLines = append(j.errLines, strings.TrimSpace(line[6:]))
	} else if strings.HasPrefix(line, "WARNING:") {
		j.warnLines = append(j.warnLines, strings.TrimSpace(line[8:]))
		if len(j.warnLines) > 20 {
			j.warnLines = j.warnLines[1:]
		}
	}
}

// 진행률: 영상(앞)·소리(뒤)를 받은 바이트로 나누고 합치기에 조금 남겨 둔다
func (j *Job) updatePct() {
	if j.Stage != "done" {
		p := 0.0
		if j.afmt != "" {
			aT := j.aTot
			if aT <= 0 {
				aT = j.vTot * 0.12 // 소리 크기를 모르면 영상의 12% 로 어림
			}
			if j.vTot+aT > 0 {
				p = (j.vDone + j.aDone) / (j.vTot + aT) * 97
			}
		} else if j.vTot > 0 {
			p = j.vDone / j.vTot * 98
		}
		if j.Stage == "merge" {
			p = 98
		}
		if p > j.itemPct || j.Stage == "start" {
			j.itemPct = clamp(p, 0, 99)
		}
	}
	if j.Playlist && j.Count > 0 && j.Index > 0 {
		j.Pct = clamp((float64(j.Index-1)+j.itemPct/100)/float64(j.Count)*100, 0, 100)
	} else {
		j.Pct = j.itemPct
	}
}

func (a *App) finish(j *Job, code int, msg, detail, hint string) {
	a.mu.Lock()
	j.cmd = nil
	switch {
	case j.canceled:
		j.State, j.Stage = "cancel", ""
	case msg != "":
		j.State, j.Err, j.Detail, j.Hint = "error", msg, detail, hint
	case code == 0 && len(j.errLines) == 0:
		j.State, j.Stage, j.Pct = "done", "done", 100
	case j.Playlist && len(j.Files) > 0:
		j.State, j.Stage, j.Pct, j.Failed = "done", "done", 100, len(j.errLines)
		j.Err, _ = explainError(j.errLines, j.warnLines)
		j.Detail = strings.Join(lastN(j.errLines, 3), "\n")
	default:
		j.State = "error"
		j.Err, j.Hint = explainError(j.errLines, j.warnLines)
		if j.Format == "mp3" && strings.HasPrefix(j.Err, "고른 화질로") {
			j.Err = "소리만 따로 받을 수 없는 영상입니다."
			if j.Playlist {
				j.Err += " 재생목록 대신 그 영상 주소를 하나씩 넣어 받아 보세요."
			}
		}
		d := lastN(j.errLines, 2)
		if len(d) == 0 {
			d = lastN(j.warnLines, 2)
		}
		j.Detail = strings.Join(d, "\n")
		if j.Detail == "" {
			j.Detail = "yt-dlp 종료 코드 " + strconv.Itoa(code)
		}
	}
	state, folder, started, canceled, sweep := j.State, j.Folder, j.started, j.canceled, j.sweep
	a.mu.Unlock()
	log.Printf("받기 %d 끝: %s %s", j.ID, state, j.Detail)
	if j.direct && (canceled || state == "error" || sweep) { // 임시 폴더에서 받은 것은 폴더째 지웠다
		cleanupTemp(folder, started)
	}
}

// yt-dlp 오류를 알아듣기 쉬운 말로. 두 번째 값은 화면에 붙일 단추(update·setup·folder)
func explainError(errs, warns []string) (string, string) {
	all := strings.ToLower(strings.Join(errs, "\n") + "\n" + strings.Join(warns, "\n"))
	last := ""
	if len(errs) > 0 {
		last = strings.ToLower(errs[len(errs)-1])
	}
	has := func(s string, keys ...string) bool {
		for _, k := range keys {
			if strings.Contains(s, k) {
				return true
			}
		}
		return false
	}
	switch {
	case has(last, "not a bot", "sign in to confirm you’re", "sign in to confirm you're"):
		return "유튜브가 자동 접속으로 의심해 막았습니다. 몇 시간 뒤 다시 하거나 다른 인터넷(휴대폰 핫스팟 등)에서 해 보세요.", ""
	case has(last, "private video"):
		return "비공개 영상이라 받을 수 없습니다.", ""
	case has(last, "confirm your age", "age-restricted", "inappropriate for some users"):
		return "연령 제한 영상은 로그인이 필요해 받을 수 없습니다.", ""
	case has(last, "members-only", "members only", "join this channel"):
		return "채널 멤버십 전용 영상은 받을 수 없습니다.", ""
	case has(last, "live event will begin", "premieres in", "is upcoming"):
		return "아직 시작하지 않은 영상(라이브·최초 공개)입니다. 공개된 뒤 받으세요.", ""
	case has(last, "unsupported url", "is not a valid url"):
		return "받을 수 있는 영상 주소가 아닙니다. 유튜브 영상 주소를 확인하세요.", ""
	case has(last, "video unavailable", "this video is unavailable", "has been removed", "not available in your country", "no longer available", "account associated with this video has been terminated"):
		return "볼 수 없는 영상입니다(삭제·비공개·지역 제한).", ""
	case has(all, "challenge", "signature", "nsig", "javascript runtime", "po token", "some formats may be missing"):
		return "유튜브가 바뀌어 받지 못했습니다. ‘yt-dlp 업데이트’를 누른 뒤 다시 해 보세요.", "update"
	case has(last, "requested format is not available"):
		return "고른 화질로 받을 수 없습니다. 다른 화질을 골라 다시 해 보세요.", ""
	case has(last, "audio conversion failed", "conversion failed", "encoder not found", "unknown encoder"):
		return "MP3 로 바꾸지 못했습니다. 도구(FFmpeg)를 다시 받은 뒤 해 보세요.", "setup"
	case has(all, "ffmpeg") && has(all, "not found", "not installed", "could not find"):
		return "영상과 소리를 합치는 도구(FFmpeg)가 없습니다. 도구를 다시 받으세요.", "setup"
	case has(last, "no space left", "errno 28", "not enough space"):
		return "저장할 곳의 디스크 공간이 모자랍니다.", "folder"
	case has(last, "permission denied", "errno 13", "access is denied"):
		return "저장 폴더에 쓸 수 없습니다. 다른 폴더를 고르세요.", "folder"
	case has(last, "getaddrinfo", "name or service not known", "timed out", "connection", "unable to connect", "network is unreachable", "urlopen error"):
		return "인터넷에 연결하지 못했습니다. 인터넷(회사 보안망)을 확인하고 다시 해 보세요.", ""
	case has(last, "http error 403", "forbidden", "unable to extract"):
		return "유튜브가 바뀌어 받지 못했습니다. ‘yt-dlp 업데이트’를 누른 뒤 다시 해 보세요.", "update"
	}
	return "받지 못했습니다. 잠시 뒤 다시 해 보거나 ‘yt-dlp 업데이트’를 눌러 보세요.", "update"
}

// 취소·실패 뒤 남은 임시 파일(.part 등) 지우기: 이번 작업이 시작된 뒤 생긴 것만
var tempRe = regexp.MustCompile(`(?i)(\.part(-frag\d+)?|\.ytdl|\.temp\.(mp4|m4a|webm|mkv)|\.f\d+[a-z0-9-]*\.(mp4|m4a|webm|mkv)(\.part)?)$`)

func cleanupTemp(folder string, since time.Time) {
	dirs := []string{folder}
	if ents, err := os.ReadDir(folder); err == nil {
		for _, e := range ents {
			if e.IsDir() {
				dirs = append(dirs, filepath.Join(folder, e.Name()))
			}
		}
	}
	for _, d := range dirs {
		ents, err := os.ReadDir(d)
		if err != nil {
			continue
		}
		for _, e := range ents {
			if e.IsDir() || !tempRe.MatchString(e.Name()) {
				continue
			}
			if info, err := e.Info(); err == nil && !info.ModTime().Before(since.Add(-2*time.Second)) {
				os.Remove(filepath.Join(d, e.Name()))
			}
		}
	}
}

func (a *App) stopAllJobs() {
	a.mu.Lock()
	defer a.mu.Unlock()
	for _, j := range a.jobs {
		if j.State == "wait" {
			j.State = "cancel"
		}
		if j.State == "run" {
			j.canceled = true
			if j.cmd != nil {
				killTree(j.cmd)
			}
		}
	}
}

// ── 작은 도우미 ──
func str(v any) string {
	s, _ := v.(string)
	return s
}

func num(v any) float64 {
	switch x := v.(type) {
	case float64:
		return x
	case string:
		if f, err := strconv.ParseFloat(strings.TrimSpace(x), 64); err == nil {
			return f
		}
	}
	return -1
}

func clamp(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func lastN(s []string, n int) []string {
	if len(s) <= n {
		return s
	}
	return s[len(s)-n:]
}

func fileExists(p string) bool {
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}

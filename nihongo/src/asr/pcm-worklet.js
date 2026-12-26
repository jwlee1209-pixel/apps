// 소리 받기(AudioWorklet): 들어온 소리를 한 줄로 섞어 0.13초씩 일꾼에게 바로 보낸다. 탭이 아주 조용하면(3초 넘게 0) 보내지 않고 길이만 센다
registerProcessor('nihongo-pcm', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; this.out = null; this.mute = 0; this.skip = 0; this.port.onmessage = e => { this.out = e.data; }; }
  process(ins) {
    const c = ins[0];
    if (!this.out || !c || !c.length) return true;
    for (let i = 0, k = c.length; i < c[0].length; i++) { let s = 0; for (let j = 0; j < k; j++) s += c[j][i]; this.b[this.n++] = s / k; if (this.n === 2048) this.send(); }
    return true;
  }
  send() {
    const b = this.b;
    let quiet = true;
    for (let i = 0; i < b.length; i++) if (b[i] > 1e-5 || b[i] < -1e-5) { quiet = false; break; }
    if (!quiet && this.skip) { this.out.postMessage({ skip: this.skip }); this.skip = 0; }
    this.mute = quiet ? this.mute + b.length : 0;
    if (this.mute > sampleRate * 3) this.skip += b.length; else { this.out.postMessage(b, [b.buffer]); this.b = new Float32Array(2048); }
    this.n = 0;
  }
});

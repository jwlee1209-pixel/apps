#!/usr/bin/env python3
"""시험 문장(test/said.txt)을 소리로 만든다: python3 tools/say.py [낼 폴더] [--one 글 파일.wav] [--lines 글파일]
  · 목소리: Kokoro-82M v1.1-zh(Apache 2.0, 중국어 여러 사람)를 sherpa-onnx 로 돌린다. pip install sherpa-onnx numpy
    모형: https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_1.tar.bz2 를 풀어 둔 폴더를 KOKORO 에
  · 문장마다 두 벌: 번호-a.s16 또렷한 소리, 번호-b.s16 조금 빠르고 멀고 시끄러운 소리(울림, 잡음, 작은 크기). 16kHz, 16비트"""
import os, sys, zlib
import numpy as np
import sherpa_onnx as so
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = os.environ.get('KOKORO', '/home/claude/lab/kokoro-int8-multi-lang-v1_1')
VOICES = [3, 60, 18, 72, 33, 81, 45, 95]          # 여·남 번갈아(zf_…, zm_…)
def engine():
    c = so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(model=K + '/model.int8.onnx', voices=K + '/voices.bin', tokens=K + '/tokens.txt',
        data_dir=K + '/espeak-ng-data', lexicon=f'{K}/lexicon-us-en.txt,{K}/lexicon-zh.txt', dict_dir=K + '/dict'), num_threads=2), rule_fsts=f'{K}/date-zh.fst,{K}/number-zh.fst', max_num_sentences=1)
    return so.OfflineTts(c)
def to16(x, rate):
    if rate == 16000: return x
    n = int(len(x) * 16000 / rate); f = np.fft.rfft(x); m = n // 2 + 1; g = np.zeros(m, complex); k = min(m, len(f)); g[:k] = f[:k]
    return np.fft.irfft(g, n) * (n / len(x))
def far(x, seed):
    """1.5m 떨어진 마이크를 흉내: 짧은 울림, 바탕 잡음, 작은 크기"""
    r = np.random.default_rng(seed); n = 4800; h = r.normal(size=n) * np.exp(-np.arange(n) / 900.0); h[0] = 6.0; h /= np.sqrt((h ** 2).sum())
    y = np.convolve(x, h)[:len(x) + 1600]; noise = np.convolve(r.normal(size=len(y) + 64), np.ones(6) / 6, 'same')[:len(y)]
    p = np.sqrt((y ** 2).mean()); noise *= p * 10 ** (-14 / 20) / np.sqrt((noise ** 2).mean())
    y = y + noise; return y / np.abs(y).max() * 0.05
def save(f, x): (np.clip(x, -1, 1) * 32767).astype('<i2').tofile(f)
def main():
    a = sys.argv[1:]; tts = engine()
    if '--one' in a:
        i = a.index('--one'); r = tts.generate(a[i + 1], sid=int(os.environ.get('SID', VOICES[0])), speed=float(os.environ.get('SPEED', 1.0)))
        x = to16(np.array(r.samples), r.sample_rate); x = x / np.abs(x).max() * 0.6; import wave
        w = wave.open(a[i + 2], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((x * 32767).astype('<i2').tobytes()); w.close(); print(len(x) / 16000); return
    out = a[0] if a and not a[0].startswith('--') else '/tmp/kouyi-say'; os.makedirs(out, exist_ok=True)
    src = a[a.index('--lines') + 1] if '--lines' in a else os.path.join(ROOT, 'test', 'said.txt')
    rows = [l.rstrip('\n') for l in open(src, encoding='utf8') if l.strip() and l[0] != '#']
    for i, l in enumerate(rows):
        c = l.split('|'); t = (c[3] or c[2]) if len(c) > 3 else c[0]
        v = VOICES[i % len(VOICES)]
        if os.path.exists(f'{out}/{i}-b.s16') and '--again' not in a: continue
        for k, sp in (('a', 1.0), ('b', 1.18)):
            r = tts.generate(t, sid=v, speed=sp); x = to16(np.array(r.samples), r.sample_rate); x = x / max(np.abs(x).max(), 1e-6) * 0.6
            save(f'{out}/{i}-{k}.s16', x if k == 'a' else far(x, zlib.crc32(t.encode())))
        if i % 40 == 0: print(i, len(rows), t, flush=True)
if __name__ == '__main__': main()

// AR 로 재기(WebXR immersive-ar: 안드로이드 크롬 + Google Play 서비스 AR).
// ① 화면 가운데 시선이 닿는 바닥(hit-test)을 가까운 앞발굽 발끝 앞에서 찍는다 → 바닥 점 F.
//    F 를 휴대폰에서 먼 쪽으로 SET.arOffsetCm 옮긴 점(몸 중심선 아래) 위에 세로 눈금 막대를 세운다.
// ② 휴대폰을 기갑 높이에서 수평으로 들고 십자선 가로줄을 기갑 꼭대기에 맞춘다. 매 장면마다 화면 가운데 시선이
//    세로 막대를 지나는 높이(Geom.heightOnVertical)를 읽고, 찍기를 누르기 직전 0.6초(누르는 흔들림 0.08초 제외)의
//    중앙값을 한 번의 측정으로 삼는다. 정한 횟수(SET.repeats)만큼 재서 평균을 저장한다.
const AR = (() => {
  let session = null, gl = null, prog = null, mesh = null, refSpace = null, viewerSpace = null;
  let hitSource = null, centerDir = null, st = null, noOverlay = false, supported = null, why = '', short = '';
  let opening = null, abandon = false, slowTimer = 0;   // 세션을 여는 중(두 번 누르기 막기)
  const SLOW_MS = 8000;
  const env = (() => {
    const ua = navigator.userAgent || '';
    const android = /Android/.test(ua);
    const samsung = /SamsungBrowser/i.test(ua);
    const inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua);
    const chrome = android && /Chrome\//.test(ua) && !samsung && !inApp && !/EdgA|OPR\/|YaBrowser|Whale|; wv\)/.test(ua);
    return { ua, android, samsung, inApp, chrome, ios: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) };
  })();
  const RED = [1, 0.25, 0.25, 1], WHITE = [1, 1, 1, 0.95], SHADE = [0, 0, 0, 0.38], AMBER = [0.98, 0.76, 0.25, 0.95];

  // 쓸 수 있는지와, 못 쓰면 그 까닭(첫 화면 안내)
  async function check() {
    if (supported != null) return { ok: supported, why, short, env };
    const { ios, android, inApp } = env;
    let ok = false;
    try { ok = !!(window.isSecureContext && navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch (e) { ok = false; }
    supported = ok;
    // 삼성 인터넷은 AR 을 지원한다고 답하지만 AR 화면이 멈추거나 카메라가 안 켜지는 일이 알려져 있다 → 크롬을 권함
    if (ok && env.samsung) { short = '삼성 인터넷은 AR이 멈출 수 있어 크롬을 권합니다'; why = '삼성 인터넷에서는 AR 화면이 멈추거나 카메라가 켜지지 않는 일이 많습니다. 크롬에서 여는 것을 권합니다.'; }
    else if (ok) why = short = '';
    else if (!window.isSecureContext || !/^https?:$/.test(location.protocol)) { short = '웹 주소(https)로 열어야 됩니다'; why = 'AR은 웹 주소(https)로 열었을 때만 됩니다. 사진으로 재기는 여기서도 됩니다.'; }
    else if (ios) { short = '아이폰에서는 쓸 수 없습니다'; why = '아이폰·아이패드의 브라우저는 AR 측정을 지원하지 않습니다. 사진으로 재세요.'; }
    else if (android && inApp) { short = '크롬으로 열어야 됩니다'; why = '앱 안의 브라우저에서는 AR을 쓸 수 없습니다. 메뉴에서 ‘다른 브라우저로 열기’를 눌러 크롬으로 여세요.'; }
    else if (android) { short = '이 휴대폰에서는 쓸 수 없습니다'; why = '이 휴대폰(브라우저)은 AR을 쓸 수 없습니다. 크롬에서 열고 ‘Google Play 서비스 AR’을 설치·업데이트하면 됩니다. 사진으로 재기는 됩니다.'; }
    else { short = '안드로이드 휴대폰 크롬에서 됩니다'; why = 'AR은 안드로이드 휴대폰의 크롬에서 됩니다. 여기서는 사진으로 재세요.'; }
    return { ok, why, short, env };
  }
  const fresh = () => ({ hit: null, hitPos: null, hitObj: null, hitAt: 0, cam: null, dir: null, F: null, Fc: null, shift: [0, 0, 0], anchor: null, buf: [], samples: [], reading: null, lost: false, lastUi: 0, ask: true });

  // 여는 중 안내: 권한 창을 기다리거나, 브라우저가 멈추면 8초 뒤 크롬으로 열기를 권한다
  function waitUi(on) {
    const ov = $('#arOverlay');
    ov.classList.toggle('starting', on);
    clearTimeout(slowTimer);
    if (!on) return;
    $('#arWaitMsg').textContent = 'AR을 여는 중입니다. 카메라나 주변 인식을 허용할지 묻는 창이 뜨면 ‘허용’을 누르세요.';
    $('#arWaitChrome').hidden = true;
    slowTimer = setTimeout(() => {
      $('#arWaitMsg').textContent = env.chrome
        ? 'AR이 열리지 않고 있습니다. ‘Google Play 서비스 AR’을 설치·업데이트한 뒤 다시 해 보세요. 안 되면 사진으로 재세요.'
        : 'AR이 열리지 않고 있습니다. 이 브라우저에서는 AR 화면이 멈출 수 있습니다. 크롬에서 여세요.';
      $('#arWaitChrome').hidden = env.chrome || !env.android;
    }, SLOW_MS);
  }
  function closeWait() {
    abandon = true;                 // 나중에 세션이 열리면 곧바로 닫는다
    waitUi(false);
    $('#arOverlay').hidden = true;
    st = null;
  }
  async function start() {
    if (session) return;
    if (opening) { toast(env.chrome || !env.android ? 'AR을 여는 중입니다. 잠시 기다려 주세요' : 'AR이 아직 열리는 중입니다. 멈춘 것 같으면 크롬으로 여세요', 3500); return; }
    const overlay = $('#arOverlay');
    overlay.hidden = false;                 // dom-overlay 뿌리는 보이는 상태여야 한다
    waitUi(true);                           // 세션이 열리기 전에는 조작판 대신 ‘여는 중’ 안내
    abandon = false;
    st = fresh();
    renderSamples();
    updateUi();
    let s;
    try {
      opening = navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay', 'anchors'],
        domOverlay: { root: overlay },
      });
      s = await opening;
    } catch (e) {
      opening = null;
      waitUi(false);
      if (!abandon) { overlay.hidden = true; st = null; }
      if (abandon) return;
      throw e;
    }
    opening = null;
    if (abandon) { s.end().catch(() => {}); return; }
    session = s;
    waitUi(false);
    try {
      noOverlay = !s.domOverlayState;
      s.addEventListener('end', onEnd);
      s.addEventListener('select', () => { if (noOverlay) shot(); });
      const canvas = document.createElement('canvas');
      const opt = { xrCompatible: true, alpha: true, antialias: true, depth: false };
      gl = canvas.getContext('webgl2', opt) || canvas.getContext('webgl', opt);
      if (gl.makeXRCompatible) await gl.makeXRCompatible();
      initGL();
      s.updateRenderState({ baseLayer: new XRWebGLLayer(s, gl) });
      refSpace = await s.requestReferenceSpace('local');
      viewerSpace = await s.requestReferenceSpace('viewer');
      hitSource = await s.requestHitTestSource({ space: viewerSpace });
      s.requestAnimationFrame(onFrame);
    } catch (e) { s.end().catch(() => {}); throw e; }
  }
  // 투영이 화면 가운데에서 어긋난 기기: 바닥 찾기 광선도 화면 가운데를 지나게 다시 만든다
  async function centerHitSource(d) {
    try {
      const src = await session.requestHitTestSource({ space: viewerSpace, offsetRay: new XRRay({ x: 0, y: 0, z: 0, w: 1 }, { x: d[0], y: d[1], z: d[2], w: 0 }) });
      if (hitSource) hitSource.cancel();
      hitSource = src;
    } catch (e) { /* 기본 광선 그대로 */ }
  }
  function onFrame(time, frame) {
    const s = frame.session;
    if (s !== session || !st) return;
    s.requestAnimationFrame(onFrame);
    const layer = s.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pose = frame.getViewerPose(refSpace);
    const now = performance.now();
    if (!pose) { st.lost = true; tick(now); return; }
    st.lost = !!pose.emulatedPosition;
    const view = pose.views[0];
    // 화면 가운데 시선(휴대폰을 가로로 돌리면 투영이 바뀌므로 매번 확인)
    const dc = Geom.viewDir(view.projectionMatrix);
    if (!centerDir || Geom.v3.dot(dc, centerDir) < Math.cos(0.05 * Math.PI / 180)) {
      centerDir = dc;
      if (-dc[2] < Math.cos(0.05 * Math.PI / 180)) centerHitSource(dc);
    }
    const ray = Geom.worldRay(view.transform.matrix, centerDir);
    st.cam = ray.o; st.dir = ray.d;
    if (!st.F && hitSource) {
      const hits = frame.getHitTestResults(hitSource);
      const hp = hits.length ? hits[0].getPose(refSpace) : null;
      if (hp) {
        const p = hp.transform.position;
        st.hit = hp.transform.matrix; st.hitPos = [p.x, p.y, p.z]; st.hitObj = hits[0]; st.hitAt = now;
      } else if (now - st.hitAt > 400) { st.hit = null; st.hitObj = null; }
    }
    if (st.anchor && frame.trackedAnchors && frame.trackedAnchors.has(st.anchor)) {
      const ap = frame.getPose(st.anchor.anchorSpace, refSpace);
      if (ap) { const p = ap.transform.position; st.F = [p.x, p.y, p.z]; st.Fc = Geom.v3.add(st.F, st.shift); }
    }
    st.reading = null;
    if (st.Fc && !st.lost) {
      const r = Geom.heightOnVertical(ray.o, ray.d, st.Fc);
      if (r && r.h > 0.3 && r.h < 3) { st.reading = r; st.buf.push({ t: now, h: r.h }); }
    }
    while (st.buf.length && st.buf[0].t < now - 1500) st.buf.shift();
    for (const v of pose.views) {
      const vp = layer.getViewport(v);
      gl.viewport(vp.x, vp.y, vp.width, vp.height);
      draw(v.projectionMatrix, v.transform.inverse.matrix);
    }
    tick(now);
  }
  function tick(now) { if (now - st.lastUi > 80) { st.lastUi = now; updateUi(); } }

  function shot() {
    if (!session || !st) return;
    if (st.lost) { toast('휴대폰 위치를 놓쳤습니다. 천천히 움직여 주세요'); return; }
    if (!st.F) {
      if (!st.hit) { toast('바닥이 아직 잡히지 않았습니다'); return; }
      st.F = st.hitPos.slice();
      st.Fc = Geom.shiftAway(st.F, st.cam, SET.arOffsetCm / 100);
      st.shift = Geom.v3.sub(st.Fc, st.F);
      st.buf = [];
      const ho = st.hitObj;
      if (ho && ho.createAnchor) ho.createAnchor().then(a => { if (st && st.F && !st.anchor) st.anchor = a; else if (a.delete) a.delete(); }).catch(() => {});
      vibrate(25);
      updateUi();
      return;
    }
    const now = performance.now();
    let win = st.buf.filter(e => e.t >= now - 680 && e.t <= now - 80).map(e => e.h);
    if (win.length < 5) win = st.buf.filter(e => e.t >= now - 680).map(e => e.h);
    if (!win.length) { toast('십자선 가로줄을 기갑 꼭대기에 맞춰 주세요'); return; }
    const cm = Geom.round1(Geom.median(win) * 100);
    if (cm < 60 || cm > 230) { toast(`${fmtCm(cm)} cm는 체고로 보기 어렵습니다. 다시 맞춰 주세요`); return; }
    st.samples.push(cm);
    vibrate(35);
    renderSamples();
    updateUi();
    if (noOverlay && st.samples.length >= SET.repeats) { st.ask = false; session.end(); }
  }
  function redoFloor() {
    if (!st) return;
    if (st.anchor && st.anchor.delete) st.anchor.delete();
    const had = st.samples.length;
    Object.assign(st, { F: null, Fc: null, anchor: null, buf: [], samples: [], shift: [0, 0, 0] });
    renderSamples();
    updateUi();
    toast(had ? '바닥 점과 잰 값을 지웠습니다. 바닥을 다시 찍으세요' : '바닥을 다시 찍으세요');
  }
  function finish(save) {
    if (!session) return;
    if (st) st.ask = !save;
    if (st && save) st.save = true;
    session.end();
  }
  async function onEnd() {
    const samples = st ? st.samples.slice() : [];
    const save = st && st.save, askFirst = st && st.ask;
    if (hitSource) { try { hitSource.cancel(); } catch (e) { /* 이미 끝남 */ } }
    session = null; hitSource = null; centerDir = null; refSpace = null; viewerSpace = null;
    if (gl) { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    gl = null; prog = null; mesh = null; st = null;
    $('#arOverlay').hidden = true;
    if (!samples.length) return;
    if (!save && askFirst) {
      const v = await choose(`잰 값 ${samples.map(fmtCm).join(', ')} cm를 저장할까요?`, [['save', '저장', 'primary']], '버리기');
      if (v !== 'save') return;
    }
    UI.openSave({ method: 'ar', cm: Geom.round1(Geom.mean(samples)), samples, meta: { offsetCm: SET.arOffsetCm } });
  }

  // ── 화면 글자(조작판) ──
  function updateUi() {
    if (!st) return;
    const aim = !!st.F;
    const n = st.samples.length;
    let msg;
    if (st.lost) msg = '휴대폰 위치를 놓쳤습니다. 천천히 움직여 주세요';
    else if (!aim) msg = st.hit ? '흰 동그라미를 가까운 쪽 앞발굽의 발끝 바로 앞 바닥에 맞추고 찍으세요' : '바닥을 찾는 중입니다. 휴대폰을 바닥 쪽으로 천천히 움직이세요';
    else if (st.reading && st.reading.miss > 0.8) msg = '기갑이 세로 막대에서 너무 멉니다. 바닥 점을 기갑 아래 가까이 다시 찍으세요';
    else if (n >= SET.repeats) msg = `${n}번 잰 평균입니다. 저장하거나 더 재세요`;
    else msg = `휴대폰을 기갑 높이에서 수평으로 들고, 십자선 가로줄을 기갑 꼭대기에 맞춰 찍으세요 (${n + 1}/${SET.repeats})`;
    $('#arStep').textContent = msg;
    const chip = (id, text, cls) => { const e = $(id); e.textContent = text || ''; e.className = 'chip' + (cls ? ' ' + cls : ''); };
    const base = st.Fc || st.hitPos;
    chip('#arDist', base && st.cam ? `거리 ${Math.hypot(base[0] - st.cam[0], base[2] - st.cam[2]).toFixed(1)} m` : '');
    if (aim && st.dir) {
      const e = Geom.elevDeg(st.dir), a = Math.abs(e);
      chip('#arTilt', a < 3 ? '기울기 수평' : `기울기 ${e > 0 ? '위로' : '아래로'} ${Math.round(a)}°`, a < 3 ? 'ok' : a < 8 ? 'warn' : 'bad');
      chip('#arCamH', st.cam ? `휴대폰 높이 ${(st.cam[1] - st.F[1]).toFixed(2)} m` : '');
    } else { chip('#arTilt', ''); chip('#arCamH', ''); }
    const read = $('#arRead');
    read.hidden = !aim;
    $('#arVal').textContent = aim && st.reading ? fmtCm(st.reading.h * 100) : '–';
    const cross = $('#arCross');
    cross.classList.toggle('aim', aim);
    cross.classList.toggle('floor', !aim);
    $('#arShot').disabled = st.lost || (!aim && !st.hit) || (aim && !st.reading);
    $('#arShot').setAttribute('aria-label', aim ? '기갑 찍기' : '바닥 찍기');
    $('#arRedo').hidden = !aim;
    $('#arSave').hidden = !n;
    $('#arSave').textContent = n ? `평균 ${fmtCm(Geom.mean(st.samples))} cm 저장` : '저장';
  }
  function renderSamples() {
    const ol = $('#arSamples');
    ol.textContent = '';
    if (!st) return;
    for (const v of st.samples) ol.append(h('li', { text: fmtCm(v) }));
    if (st.samples.length > 1) ol.append(h('li', { class: 'avg' }, '평균 ' + fmtCm(Geom.mean(st.samples)), h('small', { text: `차이 ${fmtCm(Geom.spread(st.samples))}` })));
  }

  // ── WebGL: 바닥 동그라미·세로 눈금 막대·읽는 자리(빨강)·잰 자리(노랑) ──
  function initGL() {
    const vs = 'attribute vec3 p;uniform mat4 P,V,M;void main(){gl_Position=P*V*M*vec4(p,1.0);}';
    const fs = 'precision mediump float;uniform vec4 C;void main(){gl_FragColor=C;}';
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    prog = { p, a: gl.getAttribLocation(p, 'p'), P: gl.getUniformLocation(p, 'P'), V: gl.getUniformLocation(p, 'V'), M: gl.getUniformLocation(p, 'M'), C: gl.getUniformLocation(p, 'C') };
    const buf = (arr, mode) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return { b, n: arr.length / 3, mode }; };
    const ring = (r0, r1, n = 64) => { const a = []; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); a.push(c * r0, 0, s * r0, c * r1, 0, s * r1); } return buf(a, gl.TRIANGLE_STRIP); };
    const disc = (r, n = 32) => { const a = [0, 0, 0]; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; a.push(Math.cos(t) * r, 0, Math.sin(t) * r); } return buf(a, gl.TRIANGLE_FAN); };
    // 서로 직각인 두 세로 판(어느 쪽에서 봐도 보임): x·z −0.5~0.5, y −0.5~0.5
    const cross = buf([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
      0, -0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, -0.5], gl.TRIANGLES);
    mesh = { reticle: ring(0.085, 0.105), reticleShade: ring(0.075, 0.115), dot: disc(0.012), floorRing: ring(0.05, 0.07), floorShade: ring(0.04, 0.08), cross };
  }
  const TS = (t, sx, sy, sz) => [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, t[0], t[1], t[2], 1];
  function drawMesh(m, M, color) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
    gl.vertexAttribPointer(prog.a, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(prog.M, false, M);
    gl.uniform4fv(prog.C, color);
    gl.drawArrays(m.mode, 0, m.n);
  }
  // 굵은 그림자 위에 가는 선: 밝은 바닥·어두운 털 어디서나 보이게
  function bar(center, w, hgt, color, shade = true) {
    if (shade) drawMesh(mesh.cross, TS(center, w + 0.012, hgt + 0.012, w + 0.012), SHADE);
    drawMesh(mesh.cross, TS(center, w, hgt, w), color);
  }
  function draw(P, V) {
    gl.useProgram(prog.p);
    gl.enableVertexAttribArray(prog.a);
    gl.uniformMatrix4fv(prog.P, false, P);
    gl.uniformMatrix4fv(prog.V, false, V);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (!st.F && st.hit) {
      drawMesh(mesh.reticleShade, st.hit, SHADE);
      drawMesh(mesh.reticle, st.hit, WHITE);
      drawMesh(mesh.dot, st.hit, WHITE);
      return;
    }
    if (!st.F) return;
    drawMesh(mesh.floorShade, TS(st.F, 1, 1, 1), SHADE);
    drawMesh(mesh.floorRing, TS(st.F, 1, 1, 1), AMBER);
    const c = st.Fc, top = 2.2;
    bar([c[0], c[1] + top / 2, c[2]], 0.01, top, WHITE);
    for (let i = 1; i <= 22; i++) {
      const y = i / 10, len = i % 10 === 0 ? 0.16 : i % 5 === 0 ? 0.11 : 0.06;
      bar([c[0], c[1] + y, c[2]], len, 0.008, WHITE);
    }
    for (const v of st.samples) bar([c[0], c[1] + v / 100, c[2]], 0.2, 0.01, AMBER);
    if (st.reading) bar([c[0], c[1] + st.reading.h, c[2]], 0.34, 0.014, RED);
  }

  function initUi() {
    const ov = $('#arOverlay');
    ov.addEventListener('beforexrselect', e => e.preventDefault());
    $('#arWaitClose').onclick = closeWait;
    $('#arWaitChrome').onclick = () => { closeWait(); openInChrome(); };
    $('#arShot').onclick = shot;
    $('#arRedo').onclick = redoFloor;
    $('#arClose').onclick = () => finish(false);
    $('#arSave').onclick = () => finish(true);
  }
  return { check, start, initUi, env, get active() { return !!session; }, get opening() { return !!opening; }, get state() { return st; } };
})();

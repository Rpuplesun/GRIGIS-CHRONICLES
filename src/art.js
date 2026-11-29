// 아틀라스(사용자 제공 아트, tools/slice_art.py 산출물)에서 프레임을 꺼낸다.
(function () {
  const DD = window.DD, A = DD.ATLAS, img = new Image();
  const LMS = ['watch', 'lava', 'wind', 'root', 'vortex', 'rift'], lmImgs = {}, pushImgs = [null, null], wyvImgs = [null, null];
  let ready = false, left = 1 + LMS.length + 4; const cbs = [];
  const done = () => { if (--left <= 0 && !ready) { ready = true; cbs.splice(0).forEach((f) => f()); } };
  img.onload = done;
  img.src = A.img;
  LMS.forEach((id) => {
    const im = new Image();
    im.onload = () => { if (im.naturalWidth > 0) lmImgs[id] = im; done(); };
    im.onerror = done;
    im.src = 'art/lm_' + id + '.png';
  });
  [0, 1].forEach((i) => {
    const im = new Image();
    im.onload = () => { if (im.naturalWidth > 0) pushImgs[i] = im; done(); };
    im.onerror = done;
    im.src = 'art/trap_push_' + i + '.png';
    const wm = new Image();
    wm.onload = () => { if (wm.naturalWidth > 0) wyvImgs[i] = wm; done(); };
    wm.onerror = done;
    wm.src = 'art/d_wyvern_' + i + '.png';
  });
  DD.artReady = (f) => (ready ? f() : cbs.push(f));
  DD.lmImg = (id) => lmImgs[id] || null;
  const BIDX = { b_unlock1: 0, b_unlock2: 1, b_tower: 2, b_wall: 3, b_special: 4 };
  const keyOf = (id) => { if (id.indexOf('@') < 0) return id; const [s, r] = id.split('@'); return 'b_' + r + '_' + BIDX[s]; };
  // 색을 입힌 변종: 'd_brute~ember'처럼 ~ 뒤에 색 이름을 붙이면 원본 프레임에 색을 입혀 그린다. 땅별 고유 악마는 이제 전용 그림(d_sapper 등)을 쓰므로 지금은 쓰는 곳이 없다(새 악마의 임시 그림용)
  // 값은 (r, g, b) → [r, g, b]. 원본과 색상이 겹치는 것(임프·지옥견)은 채널을 섞어 색상 자체를 돌린다
  const VARIANT = {
    sapper: (r, g, b) => [r * 1.15, r * 0.78 + g * 0.3, b * 0.25], // 누런 주황
    ember: (r, g, b) => [r * 1.35, g * 0.7, b * 0.35],
    stalker: (r, g, b) => [r * 0.95 + 20, r * 0.8 + g * 0.2 + 10, r * 0.55 + b * 0.2], // 바랜 뼈색
    shaman: (r, g, b) => [r * 0.6, g * 1.25, b * 0.6],
    tide: (r, g, b) => [r * 0.5, g * 0.95, b * 1.4],
    knight: (r, g, b) => [r * 0.55, g * 0.5, b * 0.8],
  };
  const baseOf = (id) => { const i = id.indexOf('~'); return i < 0 ? id : id.slice(0, i); };
  // 땅별 고유 악마 시트에는 쓰러지는 그림(9~11번 프레임)이 없다 → 첫 프레임을 눌러 만든다(기울어짐 → 주저앉음 → 납작)
  const FALL = { d_sapper: 1, d_ember: 1, d_stalker: 1, d_shaman: 1, d_tide: 1, d_knight: 1 }, SQUASH = [0.78, 0.52, 0.3], DARK = [0.9, 0.75, 0.6];
  // 그림별 색 보정. 심연 기사는 검보라라 악마성 바닥에 묻힌다 → 갑옷을 밝히고 보랏빛을 올린다(외곽선은 그대로)
  const ADJ = { d_knight: (r, g, b) => (r + g + b < 90 ? [r, g, b] : [r * 1.28 + 10, g * 1.15 + 5, b * 1.35 + 20]) };
  const rawFrames = (id0) => { const id = baseOf(id0); return (id === 'trap_push' ? [[0, 0, 24, 24, 12], [0, 0, 24, 24, 12]] : id === 'd_wyvern' ? [[0, 0, 28, 28, 14], [0, 0, 28, 28, 14]] : A.frames[keyOf(id)] || A.frames.t_void); };
  DD.frames = (id) => { const fr = rawFrames(id); return FALL[id] && fr.length === 9 ? fr.concat([fr[0], fr[0], fr[0]]) : fr; };
  const cache = {};
  function makePushTrap(i, mode) {
    const c = document.createElement('canvas'); c.width = 24; c.height = 24;
    const x = c.getContext('2d'), up = i > 0;
    const r = (px, py, w, h, col) => { x.fillStyle = col; x.fillRect(px, py, w, h); };
    r(2, 4, 20, 17, '#07050a'); r(3, 5, 18, 15, '#3a2c4b'); r(4, 6, 16, 13, up ? '#5b4b73' : '#4a3d5f');
    r(4, 17, 16, 2, '#1c1526');
    r(3, 5, 2, 2, '#9aa5be'); r(19, 5, 2, 2, '#9aa5be'); r(3, 18, 2, 2, '#9aa5be'); r(19, 18, 2, 2, '#9aa5be');
    const glow = up ? '#fff3b0' : '#7cc4ff', mid = up ? '#ffd66b' : '#4895ef', dy = up ? -2 : 0;
    r(11, 7 + dy, 2, 2, glow); r(9, 9 + dy, 6, 2, glow); r(7, 11 + dy, 10, 2, mid);
    r(9, 14 + dy, 6, 2, mid); r(11, 12 + dy, 2, 5, glow);
    if (mode & 2) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, 24, 24); }
    c.ax = 12;
    return c;
  }
  // mode: 0 그대로, 1 좌우 반전, 2 흰 실루엣, 3 흰 실루엣 반전
  DD.frame = function (id, i, mode) {
    const k = id + '|' + i + '|' + (mode || 0);
    if (cache[k]) return cache[k];
    if (id === 'trap_push' || id === 'd_wyvern') {
      const sz = id === 'd_wyvern' ? 28 : 24;
      const pi = (id === 'd_wyvern' ? wyvImgs : pushImgs)[i ? 1 : 0];
      if (!pi) return id === 'trap_push' ? makePushTrap(i, mode) : DD.frame('d_bat', 0, mode);
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = sz; c.height = sz; x.imageSmoothingEnabled = false;
      if (mode & 1) { x.translate(sz, 0); x.scale(-1, 1); }
      x.drawImage(pi, 0, 0, sz, sz);
      if (mode & 2) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, sz, sz); }
      c.ax = sz >> 1;
      return (cache[k] = c);
    }
    if (id.indexOf('~') > 0) { // 변종: 원본 프레임을 복사해 색을 곱한다(흰 실루엣은 그대로)
      const src = DD.frame(baseOf(id), i, mode), c = document.createElement('canvas'), x = c.getContext('2d'), t = VARIANT[id.slice(id.indexOf('~') + 1)];
      c.width = src.width; c.height = src.height; x.drawImage(src, 0, 0); c.ax = src.ax;
      if (t && !(mode & 2)) { const im = x.getImageData(0, 0, c.width, c.height), p = im.data; for (let k2 = 0; k2 < p.length; k2 += 4) { if (!p[k2 + 3]) continue; const v = t(p[k2], p[k2 + 1], p[k2 + 2]); for (let j = 0; j < 3; j++) p[k2 + j] = Math.max(0, Math.min(255, v[j])); } x.putImageData(im, 0, 0); }
      return (cache[k] = c);
    }
    if (FALL[id] && i >= 9 && rawFrames(id).length === 9) { // 쓰러지는 프레임: 서 있는 그림을 발밑 기준으로 누르고 어둡게
      const src = DD.frame(id, 0, mode), k2 = Math.min(2, i - 9), c = document.createElement('canvas'), x = c.getContext('2d'), h = Math.max(3, Math.round(src.height * SQUASH[k2])), wd = Math.round(src.width * (1 + 0.18 * (k2 + 1)));
      c.width = wd; c.height = src.height; x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, src.width, src.height, 0, src.height - h, wd, h);
      if (!(mode & 2)) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(10,6,14,' + (1 - DARK[k2]) + ')'; x.fillRect(0, 0, wd, src.height); }
      c.ax = Math.round(src.ax * wd / src.width);
      return (cache[k] = c);
    }
    const fr = DD.frames(id), f = fr[Math.min(i, fr.length - 1)], c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = f[2]; c.height = f[3];
    if (mode & 1) { x.translate(f[2], 0); x.scale(-1, 1); }
    x.drawImage(img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
    if (mode & 2) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, f[2], f[3]); }
    if (ADJ[id] && rawFrames(id).length === 9 && !(mode & 2)) { // 12프레임 시트(다시 그린 그림)가 들어오면 보정하지 않는다
      const im = x.getImageData(0, 0, c.width, c.height), p = im.data; for (let q = 0; q < p.length; q += 4) { if (!p[q + 3]) continue; const v = ADJ[id](p[q], p[q + 1], p[q + 2]); for (let j = 0; j < 3; j++) p[q + j] = Math.max(0, Math.min(255, v[j])); } x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(im, 0, 0); }
    c.ax = mode & 1 ? f[2] - f[4] : f[4];
    return (cache[k] = c);
  };
  // 발 기준점(x, y)에 맞춰 그린다
  DD.blit = function (ctx, id, i, x, y, flip, white) {
    const c = DD.frame(id, i, (flip ? 1 : 0) | (white ? 2 : 0));
    ctx.drawImage(c, Math.round(x - c.ax), Math.round(y - c.height));
    return c;
  };
  const icons = {};
  // 낱장 PNG로 불러온 그림(심연 비룡)은 파일 주소를 그대로 쓴다: file://(Electron·로컬 실행)에서는 그 그림을 그린 캔버스가 오염되어 toDataURL이 막힌다
  const FILE_ICON = { d_wyvern: 'art/d_wyvern_0.png' };
  DD.icon = (id) => FILE_ICON[id] || icons[id] || (icons[id] = DD.frame(id, 0, 0).toDataURL());
  // 스테이지 색조를 입힌 타일
  const TINT = { cave: [1, 1, 1.06], fire: [1.3, 0.78, 0.74], water: [0.72, 0.96, 1.3], forest: [0.78, 1.12, 0.82], wild: [1.18, 0.98, 0.72], abyss: [1.08, 0.74, 1.26] };
  const BASE = { floor: [0.5, 0.5, 0.72], road: [1.32, 1.2, 1.02], wall: [0.98, 0.96, 1.1], void: [0.6, 0.55, 0.8] }; // 바닥은 어둡고 차갑게, 길은 밝고 따뜻하게
  // 스테이지 타일셋(바닥·길·소품). 바닥은 어둡게, 길은 밝게 해서 길이 또렷이 보이게 한다
  const LIGHT = { floor: 0.7, road: 1.12, prop: 0.78 }, WILD = [1.16, 1.0, 0.78];
  DD.stageTiles = (stage, kind) => (A.frames['t_' + stage + '_' + kind] || []).length;
  DD.stageTile = function (stage, kind, i) {
    const k = 'st|' + stage + '|' + kind + '|' + i;
    if (cache[k]) return cache[k];
    const src = DD.frame('t_' + stage + '_' + kind, i, 0), c = document.createElement('canvas'), l = LIGHT[kind], t = stage === 'wild' ? WILD : [1, 1, 1];
    c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    for (let p = 0; p < d.data.length; p += 4) for (let j = 0; j < 3; j++) d.data[p + j] = Math.min(255, d.data[p + j] * l * t[j]);
    x.putImageData(d, 0, 0);
    return (cache[k] = c);
  };
  DD.tile = function (name, stage) {
    const k = 'tile|' + name + '|' + stage;
    if (cache[k]) return cache[k];
    const src = DD.frame('t_' + name, 0, 0), b = BASE[name] || [1, 1, 1], t = (TINT[stage] || [1, 1, 1]).map((v, i) => v * b[i]);
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) for (let j = 0; j < 3; j++) d.data[i + j] = Math.min(255, d.data[i + j] * t[j]);
    x.putImageData(d, 0, 0);
    return (cache[k] = c);
  };
})();

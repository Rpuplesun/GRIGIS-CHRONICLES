// 화면(UI)·입력·저장. 게임 규칙은 sim.js, 수치는 data.js.
(function () {
  const DD = window.DD, C = DD.C, $ = (s) => document.querySelector(s);
  const DESK = window.DD_DESKTOP || null;
  const SAVE_KEY = 'dungeon_dep_save_v1', RUN_KEY = 'dungeon_dep_run_v1';
  let save;
  try {
    const deskRaw = DESK && DESK.loadSaveSync ? DESK.loadSaveSync() : null;
    const lsRaw = localStorage.getItem(SAVE_KEY);
    save = JSON.parse(deskRaw || lsRaw || 'null');
    if (DESK && !deskRaw && lsRaw && save && save.races) DESK.writeSave(lsRaw);
  } catch (e) { /* 저장 불가 환경 */ }
  if (!save || !save.races) save = { races: {} };
  DD.RACE_IDS.forEach((r) => (save.races[r] = save.races[r] || { meta: {}, stage: 0 }));
  // 영혼석은 모든 종족이 함께 쓴다(강화 레벨은 종족마다 따로). 예전 저장은 종족별 영혼석을 한데 합친다
  if (!save.shardsShared) { save.shards = DD.RACE_IDS.reduce((n, r) => n + (+save.races[r].shards || 0), 0); save.shardsShared = 1; }
  DD.RACE_IDS.forEach((r) => { const rs = save.races[r]; delete rs.shards; Object.defineProperty(rs, 'shards', { get: () => save.shards || 0, set: (v) => { save.shards = v; }, enumerable: false, configurable: true }); });
  save.seen = save.seen || {};
  save.ach = save.ach || {};
  save.codex = save.codex || { demons: {}, bosses: {}, heroes: {}, legends: {} };
  save.history = Array.isArray(save.history) ? save.history : [];
  save.opt = Object.assign({ vol: 0.6, bgm: 0.5, flash: true, sharp: true, nums: true }, save.opt); // vol = 효과음, bgm = 배경음악
  DD.Audio.setVol(save.opt.vol); DD.Music.setVol(save.opt.bgm);
  const persist = () => { const raw = JSON.stringify(save); try { localStorage.setItem(SAVE_KEY, raw); } catch (e) { /* 무시 */ } if (DESK && DESK.writeSave) DESK.writeSave(raw); };
  const loadRunSnap = () => { try { const raw = (DESK && DESK.loadRunSync ? DESK.loadRunSync() : null) || localStorage.getItem(RUN_KEY); const s = JSON.parse(raw); return s && s.v === 1 && Array.isArray(s.dungeons) && s.dungeons.length ? s : null; } catch (e) { return null; } };
  const saveRunSnap = (sync) => { if (!G || G.tutorial || G.over) return; try { const s = DD.saveSnapshot(G); if (s) { const raw = JSON.stringify(s); localStorage.setItem(RUN_KEY, raw); if (DESK) { if (sync && DESK.writeRunSync) DESK.writeRunSync(raw); else if (DESK.writeRun) DESK.writeRun(raw); } } } catch (e) { /* 저장 불가 환경 */ } };
  const clearRunSnap = () => { try { localStorage.removeItem(RUN_KEY); } catch (e) { /* 무시 */ } if (DESK && DESK.clearRun) DESK.clearRun(); };
  if (DESK && DESK.syncAchievements) { const doneAchs = Object.keys(save.ach).filter((k) => save.ach[k]); if (doneAchs.length) DESK.syncAchievements(doneAchs); }
  window.addEventListener('beforeunload', () => saveRunSnap(true));
  const icon = (id, m) => { const f = DD.frames(id)[0]; return `<img class="px" src="${DD.icon(id)}" style="width:${f[2] * m}px;height:${f[3] * m}px">`; };
  const ic = (id) => `<img class="px ic" src="${DD.icon(id)}" alt="">`; // UI 시트의 아이콘(글자 높이에 맞춘다)
  const pct = (v) => Math.round(v * 100);
  const anyCleared = () => DD.RACE_IDS.some((r) => { const rs = save.races[r]; return rs && (rs.stage > 0 || (rs.rec && Object.keys(rs.rec).length > 0)); });

  // ───────── 메뉴 ─────────
  const menu = Object.assign({ race: 'human', mode: 'solo', allies: 3, diff: 1, ally: null, doctrines: {}, oaths: [] }, save.menu); menu.endless = false;
  menu.doctrines = menu.doctrines || {};
  menu.oaths = (menu.oaths || []).filter((id) => DD.OATHS.some((o) => o.id === id)).slice(0, 3);
  if (menu.ally === menu.race) menu.ally = null;
  if (!DD.DIFFS[menu.diff]) menu.diff = 1; // 마지막으로 고른 종족·방식을 기억한다
  if (!DD.RACES[menu.race]) menu.race = 'human';
  const topStage = (race) => (DD.DEMO ? 0 : Math.min(5, save.races[race].stage)); // 열린 스테이지 중 가장 뒤
  menu.stage = topStage(menu.race);
  function modText(st, race) {
    const m = st.mods[race]; if (!m) return '보정 없음';
    const n = { atk: '공격', hp: '체력', spd: '이동' };
    return Object.keys(m).map((k) => `<span class="${m[k] > 1 ? 'good' : 'bad'}">${n[k]} ${m[k] > 1 ? '+' : ''}${pct(m[k] - 1)}%</span>`).join(' ');
  }
  const fmtMeta = (m) => (lv) => '+' + (m.unit === '%' ? pct(m.per * lv) + '%' : m.per * lv);
  function drawMenu() {
    const rs = save.races[menu.race], R = DD.RACES[menu.race], best = rs.best || {}, rec = rs.rec || {}, endl = rs.endless || {}, DF = DD.DIFFS[menu.diff];
    const xm = (v) => '×' + v, cleared = !!rec[menu.stage], advOn = anyCleared();
    if (!cleared) menu.endless = false; // 무한 침공은 깬 스테이지에서만
    if (!advOn) { menu.oaths = []; menu.doctrines[menu.race] = 0; } // 첫 승리 전에는 교리·맹약을 잠가 초반 피로도를 줄인다
    if (menu.stage > rs.stage) menu.stage = rs.stage;
    const rSnap = loadRunSnap(), rD = rSnap && rSnap.dungeons[rSnap.human || 0];
    const resumeBtn = rD && DD.RACES[rD.race] ? `<button class="on resume" data-m="resume:1">이어하기 · ${DD.RACES[rD.race].name} W${rSnap.wave || 0}</button>` : '';
    const endBtn = save.endingSeen ? '<button data-m="ending:1">엔딩</button>' : '';
    const exitBtn = DESK ? '<button data-m="exit:1">종료</button>' : '';
    $('#menu').innerHTML = `
      <header><h1>${DD.TITLE.name}</h1><p class="sub">${DD.TITLE.sub}${DD.DEMO ? ' · 데모' : ''}${save.bonusGold ? ` · <span class="gold">전쟁 자금 ●${save.bonusGold} (다음 출전에 지급)</span>` : ''}</p></header>
      <section class="races"><h2>종족 <span class="row">
        <button class="${menu.mode === 'solo' ? 'on' : ''}" data-m="mode:solo">솔로</button><button class="${menu.mode === 'multi' ? 'on' : ''}" data-m="mode:multi">멀티 (AI 동맹)</button>
        ${menu.mode === 'multi' ? `<span class="lbl">요새</span>` + [2, 3, 4, 5].map((n) => `<button class="${menu.allies === n ? 'on' : ''}" data-m="allies:${n}">${n}</button>`).join('') : ''}</span></h2>
        <div class="cards">${DD.RACE_IDS.map((id) => { const r = DD.RACES[id]; return `
        <button class="card ${menu.race === id ? 'on' : ''}" data-m="race:${id}">
          <div class="icons">${r.units.map((u) => icon(u.spr, 3)).join('')}</div>
          <b class="rname"><img class="px crest" src="art/crest_${id}.png" alt="">${r.name}</b><small>${r.trait}</small><small class="gold">스테이지 ${save.races[id].stage + 1}</small>
        </button>`; }).join('')}</div>
        ${(() => {
          const docs = DD.DOCTRINES[menu.race], di = advOn ? (menu.doctrines[menu.race] || 0) : 0;
          const allyRow = menu.mode === 'solo' ? `<div class="grp2"><span class="lbl">동맹 원정</span><button class="${!menu.ally ? 'on' : ''}" data-m="ally:">없음</button>${DD.RACE_IDS.filter((id) => id !== menu.race).map((id) => `<button class="${menu.ally === id ? 'on' : ''}" data-m="ally:${id}">${DD.RACES[id].name}</button>`).join('')}${menu.ally ? `<small>${DD.ALLY_PERK[menu.ally]}</small>` : '<small>지원 부대 선택</small>'}</div>` : '';
          return `<div class="subpick"><div class="grp2"><span class="lbl">교리</span>${docs.map((dc, i) => `<button class="${di === i ? 'on' : ''}" ${!advOn && i > 0 ? 'disabled' : ''} data-m="doc:${i}">${dc.name}</button>`).join('')}<small>${advOn ? docs[di].desc : '첫 승리 후 추가 교리 해금'}</small></div>${allyRow}</div>`;
        })()}</section>
      ${(() => {
        const stId = DD.stageOrder(menu.race)[menu.stage], noHaz = !DD.HAZ[stId], effOaths = advOn ? menu.oaths.filter((id) => id !== 'wildhaz' || !noHaz) : [];
        const oathBox = advOn
          ? `<div class="oathrow"><span class="lbl">시련의 맹약</span>${DD.OATHS.map((o) => { const dis = o.id === 'wildhaz' && noHaz; return `<button class="${!dis && menu.oaths.includes(o.id) ? 'on' : ''}" ${dis ? 'disabled' : ''} data-m="oath:${o.id}" title="${dis ? '이 스테이지에는 지형 현상이 없다' : `${o.desc} (영혼석 +${Math.round(o.sh * 100)}%)`}"><img class="px ic" src="art/oath_${o.id}.png" alt="">${o.name}</button>`; }).join('')}<small>${effOaths.length ? effOaths.map((id) => DD.OATHS.find((o) => o.id === id).desc).join(' · ') : '최대 3개 선택 · 난이도와 영혼석 보상 상승'}</small></div>`
          : `<div class="oathrow locked"><span class="lbl">시련의 맹약</span><small>첫 승리 후 해금 · 최대 3개 선택 시 영혼석 보상 상승</small></div>`;
        return `<section><h2>스테이지 <span class="row"><span class="lbl">난이도</span>${DD.DIFFS.map((x, i) => `<button class="${menu.diff === i ? 'on' : ''}" data-m="diff:${i}">${x.name}</button>`).join('')}</span></h2>
        <p class="diffnote"><span class="dn">악마 체력 ${xm(DF.hp)} · 공격 ${xm(DF.atk)} · 골드 ${xm(DF.gold)} · <span class="gold">영혼석 ${xm(DF.shard)}${effOaths.length ? ` ×${DD.oathShardMul(effOaths).toFixed(2)}` : ''}</span></span> <button class="endl ${menu.endless ? 'on' : ''}" ${cleared && !DD.DEMO ? '' : 'disabled'} data-m="endless:1" title="">∞ 무한 침공${cleared ? '' : ' · 클리어 후'}</button></p>
        ${oathBox}`; })()}<div class="cards c3">${DD.stageOrder(menu.race).map((id, i) => { const st = DD.stageOf(menu.race, i), lock = i > rs.stage, demo = DD.DEMO && i > 0, ec = DD.entCount(i, menu.diff, false, advOn && menu.oaths.includes('extraent')); return `
        <button class="card ${menu.stage === i ? 'on' : ''}" ${lock || demo ? 'disabled' : ''} data-m="stage:${i}">
          <b>${i + 1}. ${st.name}</b><small>${demo ? '정식 버전에서' : lock ? '잠김' : st.desc} · 악마 ×${st.mul}</small><small>${[st.mods[menu.race] || !(ec > 1) ? modText(st, menu.race) : '', ec > 1 ? `입구 ${ec}` : '', DD.layoutOf(i) === 'center' ? '심장 중앙' : ''].filter(Boolean).join(' · ')}</small>${rec[i] ? `<small class="rec"><span class="stars">${'★'.repeat(rec[i].s)}${'☆'.repeat(3 - rec[i].s)}</span> ${DD.DIFFS[rec[i].d].name}${endl[i] ? ` · ∞ ${endl[i]}` : ''}</small>` : best[i] ? `<small class="rec">${best[i] > C.WAVES ? '✔ 클리어' : `최고 웨이브 ${best[i]}/${C.WAVES}`}</small>` : ''}
        </button>`; }).join('')}</div></section>
      <section><h2>영구 강화 <span class="gold">${ic('ui_shard')} ${rs.shards}</span></h2><div class="cards c3">${DD.META.map((m) => { const fmt = fmtMeta(m), lv = rs.meta[m.k] || 0, cost = DD.metaCost(lv), max = lv >= DD.META_MAX; return `
        <button class="card" ${max || rs.shards < cost ? 'disabled' : ''} data-m="meta:${m.k}">
          <b>${m.name}</b><small>Lv.${lv}/${DD.META_MAX} · ${fmt(lv)}${max ? '' : ` → <span class="good">${fmt(lv + 1)}</span>`}</small><small class="gold">${max ? '최대' : ic('ui_shard') + ' ' + cost}</small>
        </button>`; }).join('')}</div>${(() => {
        const stObj = DD.stageOf(menu.race, menu.stage), di = advOn ? (menu.doctrines[menu.race] || 0) : 0, dc = DD.DOCTRINES[menu.race][di];
        const stId = DD.stageOrder(menu.race)[menu.stage], effO = advOn ? menu.oaths.filter((id) => id !== 'wildhaz' || DD.HAZ[stId]) : [];
        const modeTxt = menu.mode === 'multi' ? `멀티 · 요새 ${menu.allies}` : menu.ally ? `솔로 · 동맹 ${DD.RACES[menu.ally].name}` : '솔로';
        return `<div class="brief"><h3>출전 편성</h3><div><b>종족</b>${R.name} · ${dc.name}</div><div><b>방식</b>${modeTxt}</div><div><b>전장</b>${stObj.name} (${DF.name}${menu.endless ? ' · 무한' : ''})</div><div><b>보상</b><span class="gold">${ic('ui_shard')} ×${(DF.shard * DD.oathShardMul(effO)).toFixed(2)}</span>${effO.length ? ` · 맹약 ${effO.length}` : ''}</div></div>`;
      })()}</section>
      <footer><button class="start" data-m="start:1">출전</button>${resumeBtn}<button data-m="story:1">이야기</button>${endBtn}<button data-m="tutorial:1">튜토리얼</button><button data-m="codex:1">연대기</button><button data-m="ach:1">업적 ${DD.ACH.filter((a) => save.ach[a.id]).length}/${DD.ACH.length}</button><button data-m="settings:1">설정</button>${exitBtn}
        <details class="help"><summary>조작법</summary><div class="helpbox">
        <p><b>유닛</b> 클릭·드래그 선택(더블클릭 같은 유닛, Ctrl+A 전체) → 바닥 클릭 배치 · Shift+F1~F3 부대 지정(F1~F3 선택) · Z⁠ 위치 고수 · Q⁠ W⁠ R⁠ Y⁠ 소환 · T⁠ 영웅 · X⁠ 영웅 기술 · B⁠ V⁠ 승급 · C⁠ 각인 · K⁠ 동맹 원군 · Shift+2~5 멀티 긴급 파병 · 소환소나 제단을 누르면 집결지 지정</p>
        <p><b>건물</b> A⁠ S⁠ D⁠ F⁠ G⁠ → 칸 클릭(Shift 연속) · 건물은 바닥, 방벽은 길 위 · H⁠ J⁠ L⁠ 함정 · 거점 위는 체력 +25% · 고른 탑 표적 전환 · U⁠ 강화 (Lv.2 탑 U⁠→1/2 특화) · P⁠ 심장 공명 · Del 철거</p>
        <p><b>길 편집</b> E⁠ (Z⁠ 길, X⁠ 벽, C⁠ 지우기, 우클릭 지우기, Ctrl+Z 되돌리기) · 길 최대 ${C.ROAD_MAX}, 벽 최대 ${C.WALL_MAX} · 입구↔심장 연결 필수</p>
        <p><b>기타</b> 1 2 3 속도 · Space 일시정지 · N⁠ 다음 웨이브(보너스 골드) · Tab 지도 · Esc 취소 · 한글 입력 상태에서도 단축키가 듣는다</p></div></details></footer>`;
    fitMenu(); setTimeout(fitMenu, 0); // 번역이 끝난 뒤의 길이로 한 번 더 맞춘다
  }
  $('#menu').addEventListener('click', (ev) => {
    const openHelp = $('#menu .help[open]');
    if (openHelp && !ev.target.closest('.help')) openHelp.removeAttribute('open');
    const b = ev.target.closest('[data-m]'); if (!b || b.disabled) return;
    DD.Audio.play('click'); b.blur();
    const [k, v] = b.dataset.m.split(':');
    if (k === 'mode') menu.mode = v;
    else if (k === 'race') { menu.race = v; menu.stage = topStage(v); if (menu.ally === v) menu.ally = null; }
    else if (k === 'doc') menu.doctrines[menu.race] = +v;
    else if (k === 'ally') menu.ally = v || null;
    else if (k === 'oath') { const i = menu.oaths.indexOf(v); if (i >= 0) menu.oaths.splice(i, 1); else if (menu.oaths.length < 3) menu.oaths.push(v); }
    else if (k === 'allies' || k === 'stage' || k === 'diff') menu[k] = +v;
    else if (k === 'endless') menu.endless = !menu.endless;
    else if (k === 'meta') { const rs = save.races[menu.race], lv = rs.meta[v] || 0, c = DD.metaCost(lv); if (rs.shards >= c) { rs.shards -= c; rs.meta[v] = lv + 1; persist(); } }
    else if (k === 'start') { save.menu = { race: menu.race, mode: menu.mode, allies: menu.allies, diff: menu.diff, ally: menu.ally, doctrines: menu.doctrines, oaths: menu.oaths }; persist(); return startGame(); }
    else if (k === 'resume') return resumeGame();
    else if (k === 'story') return showStory(showMenu);
    else if (k === 'ending') return showEnding(showMenu);
    else if (k === 'exit') return askConfirm('게임 종료', '그리기스 연대기를 종료할까요?', '종료', () => { if (DESK) DESK.quit(); });
    else if (k === 'settings') return openSettings();
    else if (k === 'codex') return showCodex('races');
    else if (k === 'ach') return showAch();
    else if (k === 'tutorial') return startGame(true);
    drawMenu();
  });

  // ───────── 게임 ─────────
  let G = null, ui = null, speed = 1, paused = false, acc = 0, last = 0, lastHtml = {};
  const cv = $('#cv'), ctx = cv.getContext('2d');
  const me = () => G.dungeons[G.human];

  function bootGame(isResume) {
    ui = { sel: new Set(), selB: null, specPick: null, ghost: null, box: null, view: G.human || 0, build: -1, veil: 16, flash: save.opt.flash, nums: save.opt.nums !== false, edit: false, tool: 1, hover: null, rally: null, insp: null, seenD: new Set(), heroReady: false, busy: false, hitstop: 0, showDps: false, groups: [[], [], []] };
    DD.Audio.ambience(G.st.id); DD.Audio.preload(); DD.Music.play(G.st.id); DD.Music.preload(['boss', 'victory', 'defeat']); ui.music = G.st.id;
    speed = 1; paused = false; acc = 0; lastHtml = {}; dlg = null; drawDlg(); setGoal('');
    for (const id of ['#title', '#story', '#menu', '#result']) $(id).hidden = true;
    $('#game').hidden = false; $('#feed').innerHTML = ''; $('#herocard').innerHTML = ''; $('#banner').innerHTML = '';
    if (isResume) {
      const d0 = me();
      for (let w = 1; w <= G.wave; w++) DD.waveList(w, G.tutorial ? null : G.st.id).forEach((t) => ui.seenD.add(t));
      ui.lastHp = d0.heart.hp; ui.heroReady = d0.heroT <= 0; ui.low = d0.heart.hp < d0.heart.mhp * 0.3; ui.busy = !!(d0.demons.length || d0.queue.length);
      script = { steps: [], i: 0, goal: null, el: 0 };
      toast('저장된 전투를 이어갑니다', 'good');
    } else {
      buildScript();
      if (!script.steps.length || script.steps[0].when) banner(G.st.name, `${C.FIRST_WAVE}초 뒤 첫 침공` + (G.nEnt > 1 ? ` · 입구 ${G.nEnt}곳` : '') + (G.layout === 'center' ? ' · 심장이 한가운데' : '') + (G.endless ? ' · 무한 침공' : ''));
    }
    resize(); last = performance.now(); requestAnimationFrame(loop);
  }
  function startGame(tutorial) {
    const race = tutorial ? 'human' : menu.race, others = DD.RACE_IDS.filter((r) => r !== race);
    const advOn = anyCleared();
    const effOaths = tutorial || !advOn ? [] : menu.oaths.filter((id) => id !== 'wildhaz' || DD.HAZ[DD.stageOrder(race)[menu.stage]]);
    const players = [{ race, meta: save.races[race].meta, doctrine: tutorial || !advOn ? 0 : (menu.doctrines[race] || 0), ally: tutorial || menu.mode !== 'solo' ? null : menu.ally, layout: tutorial ? null : (save.lay || {})[DD.layoutOf(menu.stage) + DD.entCount(menu.stage, menu.diff, false, effOaths.includes('extraent'))], bonusGold: tutorial ? 0 : save.bonusGold || 0 }];
    if (!tutorial && menu.mode === 'multi') for (let i = 0; i < menu.allies - 1; i++) players.push({ race: others[i], bot: true });
    if (!tutorial && save.bonusGold) { save.bonusGold = 0; persist(); }
    if (!tutorial) clearRunSnap();
    G = DD.newGame({ players, stage: tutorial ? 0 : menu.stage, diff: menu.diff, endless: !tutorial && menu.endless, oaths: effOaths, tutorial: !!tutorial, seed: (Date.now() & 0xffff) + 1 });
    bootGame(false);
  }
  function resumeGame() {
    const snap = loadRunSnap();
    if (!snap) { drawMenu(); return; }
    const loaded = DD.loadSnapshot(snap);
    if (!loaded) { clearRunSnap(); drawMenu(); return; }
    G = loaded;
    bootGame(true);
  }

  // ───────── 참모 대화·대본 ─────────
  let dlg = null, script = { steps: [], i: 0, goal: null, el: 0 };
  function say(adv, lines, onEnd) { dlg = { adv, lines, i: 0, onEnd }; drawDlg(); }
  function drawDlg() {
    const el = $('#dialog'); el.hidden = !dlg; $('#info').style.visibility = dlg ? 'hidden' : ''; if (!dlg) return;
    const a = DD.ADVISORS[dlg.adv];
    el.innerHTML = `<img src="art/adv_${dlg.adv}_${(dlg.i % 2) + 1}.webp" alt=""><div class="box"><b>${a.name}</b><small>${a.title}</small><p>${dlg.lines[dlg.i]}</p><span class="next">${dlg.i + 1}/${dlg.lines.length} · 클릭 또는 Space ▸</span>${G && G.tutorial ? '<button class="skiptut" data-a="skiptut:1">안내 끄기</button>' : ''}</div>`;
  }
  function advance() { if (!dlg) return; DD.Audio.play('click'); if (++dlg.i >= dlg.lines.length) { const f = dlg.onEnd; dlg = null; drawDlg(); if (f) f(); } else drawDlg(); }
  $('#dialog').addEventListener('click', (ev) => { if (!ev.target.closest('[data-a]')) advance(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && !G.over) paused = true; }); // 창을 떠나면 멈춘다
  // 데스크톱 판: 다른 창으로 넘어가면(Alt+Tab·오버레이 밖 클릭) 멈춘다. 설정 → 화면에서 끌 수 있다
  window.addEventListener('blur', () => { if (DESK && save.opt.bgPause !== false && G && !G.over && !paused && !ui.edit) { paused = true; lastHtml = {}; } });
  function setGoal(t) { const el = $('#goal'); el.hidden = !t; el.innerHTML = t ? `<small>목표</small>${t}` : ''; }
  function buildScript() {
    const d = me(), race = d.race, land = G.st, steps = [];
    if (G.tutorial) DD.TUTORIAL.forEach((st) => steps.push(Object.assign({ adv: 'human' }, st)));
    else {
      const m = land.mods[race] ? [`<span class="fx">${d.R.name} · ${modText(land, race)}</span>`] : [];
      if (!save.seen['race_' + race]) steps.push({ adv: race, say: DD.RACE_INTRO[race].concat(land.home === race ? m : []), mark: 'race_' + race });
      if (land.id === 'abyss') { if (!save.seen['abyss_' + race]) steps.push({ adv: race, say: [DD.TIPS.final].concat(m), mark: 'abyss_' + race }); }
      else if (land.home !== race && !save.seen['land_' + race + land.id]) steps.push({ adv: land.home, say: [DD.LAND_HOST[land.id]].concat(m), mark: 'land_' + race + land.id });
    }
    // 상황 팁(한 번씩): 비행 악마 첫 등장, 임프·지옥견의 첫 지름길, 심장 위기
    if (!save.seen.tip_fly) steps.push({ tip: 1, adv: race, when: (g, x) => x.demons.some((e) => e.def.fly), say: DD.TIPS.fly, mark: 'tip_fly' });
    if (!save.seen.tip_gap) steps.push({ tip: 1, adv: race, when: (g, x) => x.demons.some((e) => e.jump), say: DD.TIPS.gap, mark: 'tip_gap' });
    if (!save.seen.tip_heart) steps.push({ tip: 1, adv: race, when: (g, x) => x.heart.hp < x.heart.mhp * 0.5, say: [DD.TIPS.heart], mark: 'tip_heart' });
    script = { steps, i: 0, goal: null, el: 0 };
  }
  function runScript(dt) { // 조건이 되면 참모가 말하고, 목표가 있으면 달성(또는 제한 시간)까지 기다린다
    let st = script.steps[script.i]; if (!st || dlg || G.over) return;
    const d = me();
    if (st.tip && !script.goal && !st.when(G, d, ui)) { // 상황 팁은 순서 없이: 조건이 먼저 된 것을 앞으로 당긴다
      const j = script.steps.findIndex((x, k) => k > script.i && x.tip && x.when(G, d, ui));
      if (j > 0) { st = script.steps.splice(j, 1)[0]; script.steps.splice(script.i, 0, st); }
    }
    if (script.goal) { if (!paused) script.el += dt; if (st.done(G, d, ui) || (st.limit && script.el >= st.limit)) { script.goal = null; script.i++; setGoal(''); } return; }
    if (!st.when || st.when(G, d, ui)) say(st.adv, st.say, () => { if (st.mark) { save.seen[st.mark] = 1; persist(); } if (st.goal) { script.goal = st.goal; script.el = 0; setGoal(st.goal); } else script.i++; });
  }

  // ───────── 타이틀·이야기 ─────────
  // 글이 긴 언어에서는 메뉴가 화면보다 길어진다. 넘치면 통째로 줄여 한 화면에 담는다
  function fitMenu() { const m = $('#menu'); m.style.zoom = 1; if (m.hidden) return; const f = m.querySelector('footer'); if (!f) return; const need = Math.max(m.scrollHeight, f.offsetTop + f.offsetHeight + 12); if (need > 1440) m.style.zoom = Math.max(0.75, 1440 / need); }
  function showMenu() { $('#menu').hidden = false; drawMenu(); fitMenu(); DD.Music.play('menu'); }
  // 언어 버튼(타이틀·설정). 누르면 화면의 글이 그 자리에서 바뀐다
  const langRow = () => Object.keys(DD.LANGS).map((l) => `<button class="${DD.lang === l ? 'on' : ''}" data-lang="${l}" data-no-i18n>${DD.LANGS[l]}</button>`).join('');
  document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-lang]'); if (!b) return; DD.Audio.play('click'); DD.setLang(b.dataset.lang); document.querySelectorAll('[data-lang]').forEach((x) => x.classList.toggle('on', x.dataset.lang === DD.lang)); setTimeout(fitMenu, 0); });
  function showTitle() {
    DD.Music.play('title'); DD.Music.preload(['menu']);
    const rs0 = document.documentElement.style; for (const k of ['panel', 'btn_gold', 'btn_dark', 'btn_blue']) rs0.setProperty('--ui-' + k.replace('_', '-'), `url(${DD.icon('ui_' + k)})`); // UI 시트의 패널·버튼을 CSS 테두리 그림으로
    $('#loading').hidden = true; $('#title').hidden = false;
    $('#title').innerHTML = `<div><h1>${DD.TITLE.name}</h1><div class="en">${DD.TITLE.ko}</div><p>${DD.TITLE.sub}${DD.DEMO ? ' · 데모' : ''}</p><div class="tacts"><button class="start" id="begin">게임 시작</button>${DESK ? '<button class="texit" id="titleexit">게임 종료</button>' : ''}</div><div class="langs">${langRow()}</div></div>`;
    $('#begin').onclick = () => { DD.Audio.play('click'); $('#title').hidden = true; if (!save.tutorialDone) showStory(() => startGame(true)); else showMenu(); };
    if ($('#titleexit')) $('#titleexit').onclick = () => { DD.Audio.play('click'); askConfirm('게임 종료', '그리기스 연대기를 종료할까요?', '종료', () => { if (DESK) DESK.quit(); }); };
  }
  function playCutscene(slides, bgm, endLabel, onEnd, markKey) {
    let i = 0, t0 = 0, raf = 0; const el = $('#story'); $('#menu').hidden = true; el.hidden = false; DD.Music.play(bgm);
    const src = (k) => (k === 'capsule' ? 'art/capsule.webp' : k === 'victory' ? 'art/victory.webp' : DD.PROLOGUE_ART[k] ? `art/prologue_${k}.webp` : null);
    slides.forEach((sl) => { const u = src(sl.art); if (u) new Image().src = u; }); // 넘길 때 빈 화면이 보이지 않게 미리 받는다
    const draw = () => {
      const sl = slides[i], u = src(sl.art); cancelAnimationFrame(raf);
      el.innerHTML = `<div class="art">${u ? `<img class="map" src="${u}">` : '<canvas class="px map" width="320" height="160"></canvas>'}</div><div class="txt">${sl.lines.map((l, n) => `<p style="animation-delay:${n * 1.1}s">${l}</p>`).join('')}</div><div class="nav"><button id="skip">건너뛰기</button><button id="next" class="on">${i === slides.length - 1 ? endLabel : '다음 ▸'}</button></div>`;
      $('#next').onclick = () => { DD.Audio.play('click'); if (++i >= slides.length) end(); else draw(); }; $('#skip').onclick = end;
      if (u) return;
      const cx = el.querySelector('canvas').getContext('2d'); t0 = performance.now();
      const tick = (now) => { DD.prologue(cx, sl.art, (now - t0) / 1000); raf = requestAnimationFrame(tick); }; tick(t0);
    };
    const end = () => { cancelAnimationFrame(raf); el.hidden = true; if (markKey) { save[markKey] = 1; persist(); } onEnd(); };
    draw();
  }
  function showStory(onEnd) { playCutscene(DD.STORY, 'title', '시작', onEnd, 'storySeen'); }
  function showEnding(onEnd) { playCutscene(DD.ENDING, 'victory', '마치기', onEnd, 'endingSeen'); }

  function toast(t, cls) { const e = document.createElement('div'); e.textContent = t; if (cls) e.className = cls; const f = $('#feed'); f.prepend(e); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => e.remove(), 4000); }
  function banner(title, sub, boss) { $('#banner').innerHTML = `<div class="${boss ? 'boss' : ''}"><b>${title}</b><span>${sub}</span></div>`; }
  function heroCard(e) { $('#herocard').innerHTML = `<div class="g${['R', 'SR', 'SSR'].indexOf(e.grade)}"><img class="px" src="${DD.icon(e.spr)}"><img class="px badge" src="${DD.icon('ui_grade' + e.grade)}"><span><b>${e.grade} · ${e.name}</b>영웅 합류</span></div>`; }
  function callWave() { const err = G.cmd(G.human, { a: 'callwave' }); if (err) { toast(err, 'bad'); DD.Audio.play('err'); } }
  function togglePause() { if (ui.edit) { if (applyEdit()) paused = false; } else paused = !paused; }
  function setSpeed(sp) { if (applyEdit()) { speed = sp; paused = false; } }
  function act(c) { if (c.a === 'move') { ui.moved = true; ui.ping = { x: c.x, y: c.y, r: performance.now() }; }
    const err = G.cmd(G.human, c); if (err) { toast(err, 'bad'); DD.Audio.play('err'); } return !err; }
  function set(id, html) { if (lastHtml[id] !== html) { lastHtml[id] = html; $(id).innerHTML = html; } }
  const cost = (c, d) => `<span class="cost"><i class="g ${d.gold < c.g ? 'no' : ''}">${ic('ui_coin')}${c.g}</i>${c.m ? `<i class="m ${d.mat < c.m ? 'no' : ''}">${ic('ui_crate')}${c.m}</i>` : ''}</span>`;
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // 핫바 칸 하나. tip은 마우스를 올리면 정보 줄에 뜬다.
  // 핫바 칸 하나. tip은 마우스를 올리면 오른쪽 설명 상자에 뜬다.
  const spotOf = () => (script.goal && script.steps[script.i] ? script.steps[script.i].hl : null);
  const slot = (act, body, tip, o) => { const key = o.key ? kl(o.key) : '', gl = body.includes('class="glyph"') && !/\bshort\b/.test(o.cls || ''); // gl: 큰 기호 + 이름 칸, klong: 긴 단축키 딱지(Esc·^Z)
    return `<button class="slot ${o.on ? 'on' : ''} ${o.cls || ''} ${gl ? 'gl' : ''} ${key.length > 1 ? 'klong' : ''} ${spotOf() === act ? 'spot' : ''}" data-a="${act}" data-tip="${tip.replace(/"/g, '&quot;')}" ${o.dim ? 'data-dim="1"' : ''}>${key ? `<kbd>${key}</kbd>` : ''}${body}</button>`; };
  const grp = (name, slots, cls) => `<div class="grp ${cls || ''}"><h3>${name}</h3><div class="slots">${slots}</div></div>`;
  const nextWave = () => { if ((!G.endless && G.wave >= C.WAVES)) return '마지막 웨이브'; const c = {}, mu = DD.MUTS[G.muts[G.wave + 1]], mu2 = G.muts2 && DD.MUTS[G.muts2[G.wave + 1]]; const bg = DD.BOSS_GIM[DD.BOSS[G.wave + 1]]; DD.waveList(G.wave + 1, G.tutorial ? null : G.st.id).forEach((t) => (c[t] = (c[t] || 0) + 1)); return Object.keys(c).map((t) => { const m = t === 'boss' && bg && !G.tutorial ? Object.assign({}, DD.DEMONS[t], bg, DD.ATLAS.frames['d_lord_' + DD.BOSS[G.wave + 1]] ? { spr: 'd_lord_' + DD.BOSS[G.wave + 1] } : {}) : DD.DEMONS[t]; const ar = Math.round(DD.armAt(t, G.wave + 1)); return `<span class="${m.fly ? 'fly' : ''}" data-tip="<b>${m.name} ×${c[t]}</b>방어 ${ar}<br>${m.desc}">${icon(m.spr, 2)}${c[t]}</span>`; }).join(' ') + (G.thrust[G.wave + 1] != null ? ` <span class="thr" data-tip="<b>주공 · ${DD.gateName(me().ents[G.thrust[G.wave + 1]])} 입구</b>다음 웨이브의 악마 열에 여섯이 이 입구로 온다">주공 ${DD.gateName(me().ents[G.thrust[G.wave + 1]])}</span>` : '') + (mu ? ` <span class="mut" data-tip="<b>변이 · ${mu.name}</b>${mu.desc}">${mu.name}</span>` : '') + (mu2 ? ` <span class="mut" data-tip="<b>이중 변이 · ${mu2.name}</b>${mu2.desc}">${mu2.name}</span>` : ''); };
  const UKEY = ['Q', 'W', 'R', 'Y'], BKEY = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'L'];
  // ───────── 조작 키 바꾸기 ─────────
  // 동작은 기본 자판 위치(ev.code)로 부르고, save.opt.keys가 { 동작: 실제 자판 }으로 바꿔 준다. 두 동작이 같은 자판을 쓰지 않게 맞바꾼다.
  const KEYACTS = [['KeyQ', '유닛 소환 1'], ['KeyW', '유닛 소환 2'], ['KeyR', '유닛 소환 3'], ['KeyY', '유닛 소환 4'], ['KeyT', '영웅 소환'], ['KeyX', '영웅 기술 · 벽 쌓기'], ['KeyB', '승급 (첫째 길)'], ['KeyV', '승급 (둘째 길)'], ['KeyC', '각인 · 지우기'], ['KeyZ', '위치 고수 · 길 깔기'], ['KeyU', '건물 강화'], ['KeyN', '다음 웨이브 부르기'],
    ['KeyA', '건물 1'], ['KeyS', '건물 2'], ['KeyD', '건물 3'], ['KeyG', '건물 4'], ['KeyF', '방벽'], ['KeyH', '함정 1'], ['KeyJ', '함정 2'], ['KeyL', '함정 3'], ['KeyE', '길 편집'], ['KeyP', '심장 공명'], ['KeyK', '동맹 호출 · 지원 요청'], ['KeyM', '대륙 지도']];
  const KEYOK = /^(Key[A-Z]|Comma|Period|Semicolon|Quote|BracketLeft|BracketRight|Slash|Backslash|Backquote|Minus|Equal)$/;
  const KEYLBL = { Comma: ',', Period: '.', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Slash: '/', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=' };
  let keyInv = null, keyWait = null, keyMsg = '', setView = 'main';
  const keyOf = (a) => (save.opt.keys && KEYOK.test(save.opt.keys[a] || '') ? save.opt.keys[a] : a); // 동작 → 실제 자판
  const keyLbl = (a) => { const c = keyOf(a); return KEYLBL[c] || c.replace(/^Key/, ''); };
  DD.keyLabel = (letter) => keyLbl('Key' + letter); // 설명 글 속 단축키 글자(i18n.js keyFix)
  const kl = (letter) => (/^[A-Z]$/.test(letter) ? keyLbl('Key' + letter) : letter); // 칸에 붙는 단축키 딱지
  function mapKey(code) { // 실제 자판 → 동작. 다른 데로 옮겨 간 기본 자판은 아무 일도 하지 않는다
    if (!keyInv) { keyInv = {}; KEYACTS.forEach(([a]) => { keyInv[a] = null; }); KEYACTS.forEach(([a]) => { keyInv[keyOf(a)] = a; }); }
    return code in keyInv ? keyInv[code] : code;
  }
  function setKey(a, code) {
    const keys = (save.opt.keys = save.opt.keys || {}), old = keyOf(a), other = KEYACTS.find(([b]) => b !== a && keyOf(b) === code);
    if (other) keys[other[0]] = old;
    keys[a] = code;
    Object.keys(keys).forEach((k) => { if (keys[k] === k) delete keys[k]; });
    keyInv = null; persist(); lastHtml = {}; DD.refreshText();
  }
  function resetKeys() { delete save.opt.keys; keyInv = null; persist(); lastHtml = {}; DD.refreshText(); }
  const escTip = (s) => String(s).replace(/"/g, '&quot;');
  function synHtml(d) {
    if (ui.world || G.tutorial) return '';
    const pills = [];
    const synN = d.race === 'human' ? d.blds.filter((b) => b.def.kind === 'tower' && DD.nearWall(d, b.cx, b.cy)).length
      : d.race === 'dragon' ? (d.bc.wall || 0)
      : d.race === 'beast' ? (d.ambushHits || 0)
      : d.race === 'spirit' ? (d.beams ? d.beams.length : 0)
      : (d.bc.pool || 0);
    pills.push(`<span class="synp" data-tip="${escTip(`<b>${d.R.name} 지형 시너지</b>${DD.RACE_MAZE_TRAIT[d.race]}`)}">지형 시너지 · ${synN}</span>`);
    const cbN = d.units.filter((u) => u.own === d.i && u.sig && u.sig.length >= 2).length;
    if (cbN > 0) pills.push(`<span class="synp gold" data-tip="${escTip('<b>각인 공명</b>각인 2개를 새긴 유닛이 추가 공명 효과를 발동 중')}">각인 공명 ${cbN}기</span>`);
    if (d.boons.length) {
      const bNames = d.boons.map((id) => DD.BOONS.find((b) => b.id === id)).filter(Boolean);
      pills.push(`<span class="synp" data-tip="${escTip(`<b>획득한 전리품 (${bNames.length})</b>${bNames.map((b) => b.name + ' — ' + b.desc).join('<br>')}`)}">전리품 ${bNames.length}</span>`);
    }
    if (G.oaths && G.oaths.length) {
      const oNames = G.oaths.map((id) => DD.OATHS.find((o) => o.id === id)).filter(Boolean);
      pills.push(`<span class="synp bad" data-tip="${escTip(`<b>활성 시련의 맹약 (×${DD.oathShardMul(G.oaths).toFixed(2)})</b>${oNames.map((o) => o.name + ' — ' + o.desc).join('<br>')}`)}">맹약 ${oNames.length} (×${DD.oathShardMul(G.oaths).toFixed(2)})</span>`);
    }
    if (G.medals > 0) pills.push(`<span class="synp good" data-tip="${escTip(`<b>연합 훈장 ${G.medals}</b>아군 요새 지원 공로 · 아군 전체 공격력 +${G.medals * 5}%`)}">연합 훈장 ${G.medals} (+${G.medals * 5}%)</span>`);
    return pills.join('');
  }
  function drawHud() {
    const d = me(), R = d.R, own = d.units.filter((u) => u.own === d.i).length, hp = d.heart.hp / d.heart.mhp;
    const next = G.nextWaveIn(), span = G.wave === 0 ? C.FIRST_WAVE : C.WAVE_T;
    set('#top', `<div class="stage"><img class="px ic" src="art/crest_${d.race}.png" alt="">${G.st.name} · ${R.name}${G.diff !== 1 ? ' · ' + G.D.name : ''}</div><div class="timer">${G.endless ? '∞' : mmss(G.endT - G.t)}</div>
      <div class="wave"><b>WAVE ${G.wave}<small style="display:inline">${G.endless ? ' 무한' : '/' + C.WAVES}</small></b><small>다음 ${mmss(next)}</small></div>${DD.canCall(G) ? `<button class="call" data-a="callwave:1"><kbd>${kl('N')}</kbd> ${(!G.endless && G.wave >= C.WAVES) ? '기다리지 않고 끝내기' : '다음 웨이브 부르기'} <span class="gold">+●${DD.callBonus(G)}</span></button>` : `<button class="call" disabled><kbd>${kl('N')}</kbd> ${(!G.endless && G.wave >= C.WAVES) ? '기다리지 않고 끝내기' : '다음 웨이브 부르기'}</button>`}
      <div class="nextw">${nextWave()}</div>
      <div class="prog"><i style="width:${Math.round(Math.max(0, 1 - next / span) * 50) * 2}%"></i></div>
      <div class="res"><span class="gold">${ic('ui_coin')} ${Math.floor(d.gold)}</span><span class="mat">${ic('ui_crate')} ${Math.floor(d.mat)}</span><span class="pop">${ic('ui_pop')} 인구 ${own}/${d.pop}</span></div>
      <div class="heart">${ic('ui_heart')} ${Math.ceil(d.heart.hp)}<i class="hpbar"><i style="width:${Math.max(0, hp * 100)}%"></i></i></div>`);
    set('#sys', `${[1, 2, 4].map((sp, i) => `<button class="${speed === sp && !paused ? 'on' : ''}" data-a="speed:${sp}" data-tip="<b>${sp}배속</b>단축키 ${i + 1}">${sp}×</button>`).join('')}<button class="${paused ? 'on' : ''}" data-a="pause:1" data-tip="<b>일시정지</b>단축키 Space · 멈춘 동안에도 소환·건설·길 편집을 할 수 있다">Ⅱ</button>
      <button class="dpsbtn ${ui.showDps ? 'on' : ''}" data-a="dps:1" data-tip="<b>실시간 피해 통계</b>전투 중 유닛·탑·영웅·함정의 피해 기여도를 본다">피해</button><button class="wide" data-a="settings:1" data-tip="<b>설정</b>배경음악·효과음 음량, 피격 번쩍임 · Esc">⚙ 설정</button><button data-a="quit:1" data-tip="<b>나가기</b>이번 판을 포기한다(보상 없음)">나가기</button>`);
    if (G.dungeons.length > 1) set('#allies', `<button class="${ui.world ? 'on' : ''}" data-a="world:1" data-tip="<b>대륙 지도</b>모든 요새의 전황을 한눈에 본다 · Tab 또는 휠">지도 <kbd>Tab</kbd></button>`
      + G.dungeons.map((x) => {
        const danger = x.alive && x.bot && (x.heart.hp < x.heart.mhp * 0.5 || x.demons.some((dm) => dm.def.spr === 'd_boss'));
        const qs = x.alive && x.bot ? `<span class="qsend" data-a="quicksend:${x.i}" data-tip="${escTip(`<b>긴급 파병 · ${x.R.name}</b>예비 병력 2기를 즉시 파견한다 · 단축키 Shift+${x.i + 1}`)}">⚡지원</span>` : '';
        return `<button class="${ui.view === x.i && !ui.world ? 'on' : ''} ${x.alive ? '' : 'dead'} ${danger ? 'danger' : ''}" data-a="view:${x.i}">${x.i + 1} ${x.i === G.human ? '나' : x.R.name} <small>${x.alive ? '♥' + pct(x.heart.hp / x.heart.mhp) + '%' : '함락'}</small>${qs}</button>`;
      }).join('')
      + (G.dungeons.some((x) => x.i !== G.human && x.alive && x.bot) ? `<button data-a="sos:1" ${d.sosCd > 0 ? 'disabled' : ''} data-tip="<b>지원 요청</b>여유 있는 동맹 요새에서 병력을 부른다 · 단축키 K⁠">지원 요청 <kbd>${kl('K')}</kbd>${d.sosCd > 0 ? ' ' + mmss(d.sosCd) : ''}</button>` : ''));
    else set('#allies', '');
    const sb = synHtml(d); set('#synbar', sb); $('#synbar').hidden = !sb;
    $('#banner').style.visibility = $('#herocard').style.visibility = $('#feed').style.visibility = ui.world ? 'hidden' : ''; // 대륙 지도에서는 전장용 알림을 가린다
    const gc = DD.gridCount(ui.draft ? ui.draft.grid : d.grid), no = (c) => d.gold < c.g || d.mat < c.m;
    const dr = ui.draft;
    const editSlot = slot('edit:1', `<b class="glyph">${ui.edit ? '✔' : '▦'}</b><em>${ui.edit ? '적용' : '길 편집'}</em><span class="cost">${gc.road}/${d.roadCap}</span>`, ui.edit ? `<b>적용하고 계속</b>${dr.err ? `<small class="bad">${dr.err}</small>` : '조건이 맞습니다'}` : `<b>길 편집</b>게임을 멈추고 길과 벽을 고친다<small>악마 경로 ${d.path.length}칸 · 길 ${gc.road}/${d.roadCap} · 벽 ${gc.wall}/${d.wallCap}</small>`, { on: ui.edit, key: 'E', dim: ui.edit && !!dr.err, cls: ui.edit ? '' : 'span2 short' });
    const hs = DD.HEART_SKILLS[d.race], he = Math.min(100, Math.floor(d.heartE || 0));
    const pulseSlot = slot('pulse:1', `<img class="px ic" src="art/pulse_${d.race}.png" alt=""><em>심장 공명</em><span class="cost">${he >= 100 ? '준비!' : he + '%'}</span>`, `<b><img class="px ic" src="art/pulse_${d.race}.png" alt="">${hs.name}</b>${hs.desc}<small>악마 처치·심장 피격으로 충전 · P⁠ 또는 클릭 발동</small>`, { key: 'P', cls: 'span2 short' + (he >= 100 ? ' ready' : ''), dim: he < 100 });
    let maze = editSlot + (ui.edit ? '' : pulseSlot);
    if (ui.edit) maze += [[1, '길 깔기', '악마가 걷는 칸을 만든다', 'Z'], [2, '벽 쌓기', '통과와 사격을 막는 칸', 'X'], [0, '지우기', '바닥으로 되돌린다 · 우클릭으로도 지운다', 'C']].map(([t, n, tip, key]) => slot('tool:' + t, `<b class="glyph">${['✕', '▤', '▣'][t]}</b><em>${n}</em>`, `<b>${n}</b>${tip}`, { on: ui.tool === t, key })).join('')
      + (d.blueprint ? slot('bp:1', `<b class="glyph">❖</b><em>청사진</em>`, '<b>청사진 적용</b>저장된 길·벽 설계를 현재 한도 안에서 이어 붙인다', {}) : '')
      + slot('resetmaze:1', `<b class="glyph">↺</b><em>기본 길</em>`, '<b>기본 길</b>처음 길로 되돌린다', {}) + slot('undo:1', `<b class="glyph">↶</b><em>되돌리기</em>`, '<b>되돌리기</b>마지막으로 칠한 것을 되돌린다 · Ctrl+Z', { key: '^Z', dim: !dr.hist.length }) + slot('editcancel:1', `<b class="glyph">✖</b><em>취소</em>`, '<b>취소</b>고친 것을 버리고 나간다', { key: 'Esc' });
    const units = R.units.map((u, i) => { const f = DD.reqFail(d, u), uc = DD.unitCost(d, u); return slot('summon:' + i, `<img class="px tier" src="${DD.icon('ui_tier' + u.tier)}" alt="">${icon(u.spr, 2)}${f ? '<span class="cost bad">잠김</span>' : cost(uc, d)}`, `<b>${u.name}</b>${ic('ui_coin')} ${uc.g}${uc.m ? ' ' + ic('ui_crate') + ' ' + uc.m : ''} · 보유 ${d.units.filter((x) => x.def === u && x.own === d.i).length}기<br>체력 ${u.hp} · 공격 ${u.atk} · 사거리 ${u.rng}${u.heal ? ' · 치유 ' + u.heal : ''}${u.splash ? ' · 범위' : ''}${u.pierce ? ' · 방어 관통' : ''}${u.shred ? ' · 방어 파쇄' : ''}${f ? `<small class="bad">${f}</small>` : ''}`, { dim: f || no(uc), key: UKEY[i], cls: f ? 'lock' : '' }); }).join('')
      + (ui.edit ? '' : slot('hero:1', `<em>영웅</em><span class="cost">${d.heroT <= 0 ? '준비!' : mmss(d.heroT)}</span>`, `<b>영웅 소환</b>${d.heroT <= 0 ? '누가 올지는 모른다' : '대기 ' + mmss(d.heroT)}`, { dim: d.heroT > 0, key: 'T', cls: 'mini' + (d.heroT <= 0 ? ' ready' : '') })
      + (() => { if (ui.edit) return ''; const mp = DD.mergePlan(d, [...ui.sel]), need = DD.mergeNeed(d.race);
        const one = (pick, key) => { const to = mp ? mp.opts[pick] : null, off = !to, mc = to ? DD.mergeCost(to, d.race, d.doc, d.mod.mergeMul) : null, blk = to ? DD.mergeBlock(d, to) : null;
          return slot('merge:' + pick, `<em>승급</em><span class="cost">${off ? (pick ? '—' : need + '기 필요') : '→ ' + to.name}</span>`, `<b>승급${off ? '' : ' → ' + to.name}</b>${off ? '' : `${ic('ui_coin')} ${mc.g}${mc.m ? ' ' + ic('ui_crate') + ' ' + mc.m : ''}<br>`}같은 유닛 ${need}기를 한 단계 위 유닛 하나로 올린다<br>${off ? (mp ? '지금 합칠 유닛은 갈 길이 하나뿐이다' : '지금은 합칠 유닛이 없다') : `${mp.def.name} ${need}기 → <span class="gold">${to.name}</span>${to.pdesc ? `<br><span class="good">${to.pdesc}</span>` : ''}`}${blk ? `<small class="bad">${blk}</small>` : ''}<small>유닛을 골라 두면 그 종류를 올린다 · 각인과 처치 수는 물려받는다<br>서로 다른 유닛 둘을 고르고 C⁠를 누르면 각인</small>`, { key, cls: 'short' + (!off && to.legend ? ' ready' : ''), dim: off || !!blk || no(mc) }); };
        const hs = d.units.filter((u) => u.hero && u.own === d.i), hn = hs.length, selHs = hs.filter((u) => ui.sel.has(u.id));
        const tgtHs = selHs.length ? selHs : hs, sk = tgtHs.some((u) => (u.skCd || 0) <= 0);
        const nextCd = tgtHs.length ? Math.min(...tgtHs.map((u) => u.skCd || 0)) : 0;
        const hrs = DD.HERO_RACE_SKILL[d.race];
        const skill = slot('skill:1', `<em>기술</em><span class="cost">${!hn ? '—' : sk ? '준비!' : mmss(nextCd)}</span>`, `<b>영웅 기술</b>고른 영웅(없으면 전원)이 기술을 쓴다 · 대기 ${DD.SKILL_CD}초<br><span class="gold">${R.name} · ${hrs.name}</span> — ${hrs.desc}<small>${Object.keys(DD.HERO_SKILL).map((r) => `${DD.HERO_ROLES[r].label} · ${DD.HERO_SKILL[r].name} — ${DD.HERO_SKILL[r].desc}`).join('<br>')}</small>`, { key: 'X', cls: 'mini' + (sk ? ' ready' : ''), dim: !sk });
        const allySlot = d.allyRace ? slot('allycall:1', `<em>동맹 · ${DD.RACES[d.allyRace].name}</em><span class="cost">${d.allyCd <= 0 ? '준비!' : mmss(d.allyCd)}</span>`, `<b>${DD.RACES[d.allyRace].name} 원정대</b>${DD.RACES[d.allyRace].units[0].name}·${DD.RACES[d.allyRace].units[1].name} 정예 소환 (각인 가능)`, { key: 'K', cls: 'allybtn' + (d.allyCd <= 0 ? ' ready' : ''), dim: d.allyCd > 0 }) : '';
        return one(0, 'B') + skill + one(1, 'V') + allySlot; })());
    const bslots = R.blds.map((b, i) => { const c = DD.bldCost(d, b), have = d.bc[b.id] || 0, blocked = d.noWall && b.kind === 'wall', full = blocked || have >= DD.bldMax(b, d.race, d.doc); const bImg = b.spr === 'trap_push' ? '<img class="px" src="art/trap_push_0.png" style="width:48px;height:48px" alt="">' : b.kind === 'trap' ? icon(b.spr, 2) : icon(b.spr + '@' + d.race, 2); return slot('build:' + i, `${bImg}${blocked ? '<span class="cost bad">금지</span>' : full ? '<span class="cost">최대</span>' : cost(c, d)}`, `<b>${b.name}</b>${ic('ui_coin')} ${c.g}${c.m ? ' ' + ic('ui_crate') + ' ' + c.m : ''} · 보유 ${have}/${blocked ? 0 : DD.bldMax(b, d.race, d.doc)}<br>${b.desc}${b.atk ? `<br>공격 ${b.atk} · 사거리 ${b.rng} · 간격 ${b.as}초${b.splash ? ' · 범위' : ''}` : ''}<small>${b.kind === 'wall' ? '길 위에만 세운다 · 악마를 붙잡아 둔다 · 골라서 U⁠로 강화' : b.kind === 'trap' ? '길 위에 깐다 · 악마는 부수지 못한다 · 골라서 U⁠로 강화' : b.kind === 'tower' ? '바닥에 세운다 · 골라서 U⁠로 강화' : b.size === 2 ? '바닥 2×2칸에 세운다' : '바닥에 세운다'}</small>`, { dim: full || no(c), on: ui.build === i, key: BKEY[i] }); });
    const blds = bslots.filter((x, i) => i !== 3 && i < 5).join('');
    maze = bslots[3] + bslots[5] + bslots[6] + bslots[7] + maze;
    const ac = DD.upCost(d, 'altar'), ap = DD.ALTAR[d.altarLv - 1].p;
    const ups = ['atk', 'hp', 'bld'].map((k) => { const u = DD.UPGRADES[k], c = DD.upCost(d, k); return slot('up:' + k, `<b class="glyph">${{ atk: '⚔', hp: '♥', bld: '▲' }[k]}<sub>${d.up[k]}</sub></b><em>${u.name.replace(' 강화', '')}</em>${c ? cost(c, d) : '<span class="cost">최대</span>'}`, `<b>${u.name} Lv.${d.up[k]}</b>${u.desc}`, { dim: !c || no(c) }); }).join('')
      + slot('up:altar', `<b class="glyph">★<sub>${d.altarLv}</sub></b><em>제단</em>${ac ? cost(ac, d) : '<span class="cost">최대</span>'}`, `<b>영웅 제단 Lv.${d.altarLv}</b>R ${pct(ap[0])}% · SR ${pct(ap[1])}% · SSR ${pct(ap[2])}%<small>강화하면 등급↑ 대기↓</small>`, { dim: !ac || no(ac) });
    set('#bar', grp('유닛 소환', units) + grp('건물 · 바닥에', blds) + grp('길 · 방벽과 함정은 길 위에', maze) + (ui.edit ? '' : grp('강화', ups))); // 편집 중에는 도구가 한 줄 더 생기므로 강화 묶음을 접는다
    const hl = spotOf(), gm = $('#game'); gm.classList.toggle('guide', !!hl); gm.classList.toggle('dimfield', !!hl && ui.build < 0 && !ui.edit); // 튜토리얼: 목표 칸만 밝게
    set('#tip', ui.tip || inspect() || '');
    const ms = d.mission; // 진행 중인 미션
    const hzd = G.hz && DD.HAZ[G.hz]; // 진행 중인 지형 현상
    const alliesEl = $('#allies'), synEl = $('#synbar');
    const topBase = Math.max(12, alliesEl.offsetHeight ? alliesEl.offsetTop + alliesEl.offsetHeight + 10 : 12, !synEl.hidden && synEl.offsetHeight ? synEl.offsetTop + synEl.offsetHeight + 10 : 12);
    set('#mission', ms ? `<small>미션</small>${DD.MISSION[ms.k].name}${ms.k === 'fast' ? ` · <b>${Math.max(0, Math.ceil(DD.MISSION.fast.t - (G.t - ms.t0)))}초</b>` : ''} <span class="gold">${ic('ui_coin')}${ms.gold}</span>` : ''); $('#mission').hidden = !ms || ui.world; $('#mission').style.top = topBase + 'px';
    set('#hazard', hzd ? `<small>지형</small>${hzd.name} · <b>${Math.max(0, Math.ceil(G.haz.left))}초</b>` : ''); $('#hazard').hidden = !hzd || ui.world; $('#hazard').style.top = (topBase + (ms ? ($('#mission').offsetHeight || 56) + 8 : 0)) + 'px';
    const bp = !dlg && d.boonPick; // 전리품 고르기: 대화·다른 모달과 겹치지 않게
    set('#boon', bp ? `<div class="box"><h2>전리품</h2><p>악마 군주를 쓰러뜨렸다. 하나를 고른다.</p><div class="cards c3">${bp.map((bi, i) => `<button class="card" data-a="boon:${i}"><kbd>${i + 1}</kbd>${DD.ATLAS.frames['boon_' + DD.BOONS[bi].id] ? icon('boon_' + DD.BOONS[bi].id, 3) : `<img class="px boonimg" src="art/boon_${DD.BOONS[bi].id}.png" alt="">`}<b>${DD.BOONS[bi].name}</b><small>${DD.BOONS[bi].desc}</small></button>`).join('')}</div></div>` : ''); $('#boon').hidden = !bp;
    const ep = !bp && !dlg && d.eventPick; // 중반 전령 사건(전리품·대화와 겹치지 않게)
    set('#event', ep ? `<div class="box"><div class="evhead"><img class="px" src="art/adv_${d.race}_1.webp" alt=""><div><h2>전령 사건</h2><b class="evtitle">${ep.title}</b><p>${ep.body}</p></div></div><div class="cards c2">${ep.opts.map((o, i) => `<button class="card" data-a="event:${i}"><kbd>${i + 1}</kbd><b>${o.name}</b><small>${o.desc}</small></button>`).join('')}</div></div>` : ''); $('#event').hidden = !ep;
    const vd = G.dungeons[ui.view], boss = !ui.world && vd.demons.find((e) => e.def.spr === 'd_boss' && e.hp > 0);
    set('#bossbar', boss ? `<b>${boss.gim && DD.BOSS_GIM[boss.gim] ? DD.BOSS_GIM[boss.gim].name : boss.def.name}</b><i><i style="width:${Math.max(0, Math.round((boss.hp / boss.mhp) * 100))}%"></i></i><span>${Math.ceil(boss.hp)}</span>` : '');
    const dpsHtml = ui.showDps && !ui.world ? dmgHtml(vd, true) : '';
    set('#dps', dpsHtml); $('#dps').hidden = !dpsHtml;
    $('#paused').hidden = !(paused && !ui.edit && !dlg && !G.over);
    // 아래 정보 줄: 편집 안내 > 선택 > 기본 안내
    let info = '유닛 선택 → 바닥 클릭으로 배치 · 더블클릭으로 같은 유닛 모두 선택 · 소환소를 누르면 집결지';
    if (ui.world) info = '<b>지도</b> · 요새를 누르면 들어간다';
    else if (ui.view !== G.human) info = `<b>${G.dungeons[ui.view].R.name}</b> 관전 중`;
    else if (ui.rally) info = `<b>${ui.rally === 'H' ? '영웅 제단' : '소환소'}</b> · 새로 오는 ${ui.rally === 'H' ? '영웅' : '유닛'}이 모일 자리를 클릭 <button data-a="rallyclear:${ui.rally}">기본 배치로</button>`;
    else if (ui.edit) info = `<b>길 편집 · 게임 멈춤</b> · ${['지우기', '길 깔기', '벽 쌓기'][ui.tool]} · 악마 경로 <b class="${dr.path.length > d.path.length ? 'good' : dr.path.length < d.path.length ? 'bad' : ''}">${dr.path.length}칸</b>(지금 ${d.path.length}) · 길 ${gc.road}/${d.roadCap} 벽 ${gc.wall}/${d.wallCap} · ${ui.draft.err ? `<span class="bad">✘ ${ui.draft.err}</span>` : '<span class="good">✔ E⁠로 적용</span>'}${dr.cuts && dr.cuts.length ? ` · <span class="bad">⚠ 지름길 ${dr.cuts.length}곳</span>` : ''}`;
    else if (ui.build >= 0) info = `<b>${R.blds[ui.build].name}</b> · <span class="good">초록 칸</span>${['wall', 'trap'].includes(R.blds[ui.build].kind) ? '(길 위)' : '(바닥)'}을 클릭 · Shift 연속 · 우클릭 취소`;
    else if (ui.sel.size) {
      const us = d.units.filter((u) => ui.sel.has(u.id)), names = {};
      us.forEach((u) => { const n = (u.hero ? `[${DD.GRADES[u.hero.grade].id}] ` : '') + u.def.name; names[n] = (names[n] || 0) + 1; });
      info = Object.keys(names).map((n) => `${n} ×${names[n]}`).join(' · ');
      if (us.length === 1) info += ` · ♥ ${Math.ceil(us[0].hp)}/${Math.ceil(us[0].mhp)} · 처치 ${us[0].kills}`;
      info += ` <button class="${us.every((u) => u.hold) ? 'on' : ''}" data-a="hold:1">위치 고수 · Z⁠</button>`;
      { const ip = DD.imprintPlan(d, [...ui.sel]); if (!ip.err) { const ncb = DD.sigCombo((ip.base.sig || []).concat(ip.sig)); info += ` <button data-a="imprint:1">각인 · ${ip.mat.def.name} → ${ip.base.def.name} <span class="gold">${DD.SIGS[ip.sig].name}${ncb ? ' (' + ncb.name + ')' : ''}</span> · C</button>`; } }
      if (us.some((u) => !u.hero && u.own === d.i)) info += ` <button data-a="dismiss:1">해산 (30% 환급)</button>`;
      G.dungeons.forEach((x) => { if (x.i !== d.i && x.alive) info += ` <button data-a="support:${x.i}">→ ${x.R.name}</button>`; });
    } else if (ui.selB) {
      const b = d.blds.find((x) => x.id === ui.selB);
      if (b) { const uc = DD.bldUpCost(d, b), lv = b.lv || 1, canUp = ['tower', 'wall', 'trap'].includes(b.def.kind), dim = uc && (d.gold < uc.g || d.mat < uc.m) ? 'data-dim="1"' : '';
        const pickOn = ui.specPick === b.id && b.def.kind === 'tower' && lv === 2;
        if (!pickOn && ui.specPick === b.id) ui.specPick = null;
        const upBtns = !uc ? (canUp ? ' <span class="gold">최대 강화</span>' : '')
          : b.def.kind === 'tower' && lv === 2 ? DD.TOWER_SPECS[d.race].map((sp, si) => ` <button class="${pickOn ? 'on' : ''}" data-a="upb:${b.id}:${si}" data-tip="<b>Lv.3 특화 · <img class=&quot;px ic&quot; src=&quot;art/spec_${sp.id}.png&quot; alt=&quot;&quot;>${sp.name}</b>${sp.desc}" ${dim}>${pickOn ? `<kbd>${si + 1}</kbd> ` : ''}<img class="px ic" src="art/spec_${sp.id}.png" alt="">${sp.name} · ${ic('ui_coin')}${uc.g}${uc.m ? ' ' + ic('ui_crate') + uc.m : ''}</button>`).join('')
          : ` <button data-a="upb:${b.id}" ${dim}>강화 Lv.${lv + 1} · ${ic('ui_coin')}${uc.g}${uc.m ? ' ' + ic('ui_crate') + uc.m : ''} · U</button>`;
        info = `<b>${b.spec ? `<img class="px ic" src="art/spec_${b.spec.id}.png" alt="">` : ''}${b.spec ? b.spec.name : b.def.name}${canUp ? ' Lv.' + lv : ''}</b>${b.sealT > 0 ? ` <span class="bad">봉인 ${Math.ceil(b.sealT)}초 (X⁠/P⁠ 해제)</span>` : ''}${b.def.kind === 'trap' ? '' : ` · ♥ ${Math.ceil(b.hp)}/${Math.ceil(b.mhp)}`} · ${b.spec ? b.spec.desc : b.def.desc}`
          + (b.def.kind === 'tower' ? ` <button data-a="tmode:${b.id}">표적 · ${DD.TARGET_MODES[b.tmode || 0].name}</button>` : '')
          + upBtns
          + ` <button data-a="sell:${b.id}">철거 (50% 환급) · Del</button>`; }
    }
    set('#info', (paused && !ui.edit ? '<b class="gold">Ⅱ 일시정지</b> · ' : '') + info); $('#info').hidden = !!ui.world;
    placeTip();
  }
  const bindTip = (sel, fixedY) => {
    $(sel).addEventListener('mouseover', (ev) => { const b = ev.target.closest('[data-tip]'); const t = b ? b.dataset.tip : null; if (ui && ui.tip !== t) { ui.tip = t; if (b) { if (fixedY != null) ui.tipY = fixedY; else tipAt(b); } if (G) drawHud(); } });
    $(sel).addEventListener('mouseleave', () => { if (ui && ui.tip) { ui.tip = null; if (G) drawHud(); } });
  };
  bindTip('#side', null);
  bindTip('#info', 1140);
  bindTip('#allies', 88);
  bindTip('#synbar', 132);
  // 설명 상자는 패널 왼쪽으로 펼쳐진다. 내용 길이에 맞춰 커지므로 글자가 잘리지 않는다
  function tipAt(b) { const r = b.getBoundingClientRect(), s = $('#side').getBoundingClientRect(); ui.tipY = (r.top - s.top) / (s.height / $('#side').offsetHeight); }
  function placeTip() {
    const t = $('#tip'), blocked = dlg || (G && (me().boonPick || me().eventPick)) || !$('#settings').hidden || !$('#confirm').hidden;
    const on = !blocked && !!lastHtml['#tip']; t.hidden = !on; if (!on) return;
    const ib = ($('#info') && !$('#info').hidden ? $('#info').offsetHeight : 76) + 24;
    const h = t.offsetHeight, y = ui.tip ? Math.min(ui.tipY, 1440 - h - Math.max(110, ib)) : ui.mouse && ui.mouse.y > 180 ? 96 : 1440 - h - Math.max(110, ib); // 전장·하단 설명은 정보 줄과 겹치지 않게
    t.style.top = Math.max(8, Math.min(y, 1440 - h - 8)) + 'px';
  }
  // 전장 위 마우스: 악마·유닛·건물 정보를 설명 상자에
  function inspect() {
    if (!ui.mouse || ui.world || ui.edit) return '';
    const q = pickAt(ui.mouse); if (!q) return '';
    if (q.k === 'lm') return `<b>지형 거점 · ${q.lm.name}</b><span class="good">${q.lm.desc}</span><small>고정 지형 · 주변으로 길을 유도해 활용하자</small>`;
    const d = G.dungeons[ui.view], e = (q.k === 'd' ? d.demons : q.k === 'u' ? d.units : d.blds).find((x) => x.id === q.id && x.hp > 0); if (!e) return '';
    const hp = `♥ ${Math.ceil(e.hp)}/${Math.ceil(e.mhp)}`;
    if (q.k === 'd') { const bg = e.gim && DD.BOSS_GIM[e.gim]; return `<b>${e.elite ? '우두머리 ' : ''}${bg ? bg.name : e.def.name}${e.tele ? ' · 시전 중!' : ''}</b>${hp} · 공격 ${Math.round(e.atk)}${e.arm ? ' · 방어 ' + Math.round(e.arm) : ''}${e.def.rng > 30 ? ' · 원거리' : ''}<small>${bg ? bg.desc + ' · 중장갑' : e.def.desc}${e.elite ? ' · 쓰러뜨리면 골드 5배' : ''}</small>`; }
    if (q.k === 'u') { const o = G.dungeons[e.own], cb = DD.sigCombo(e.sig); return `<b>${e.hero ? `[${DD.GRADES[e.hero.grade].id}] ` : ''}${e.def.name}</b>${hp} · 처치 ${e.kills}${e.hold ? ' · 위치 고수' : ''}${e.ally ? ` · ${DD.RACES[e.ally].name}` : ''}${e.sig && e.sig.length ? ` · 각인 <span class="gold">${e.sig.map((x) => DD.SIGS[x].name).join(' · ')}</span>` : ''}${cb ? `<br><span class="good">${cb.name}</span> — ${cb.desc}` : ''}${e.def.pdesc ? `<br><span class="gold">${e.def.pdesc}</span>` : ''}${e.rk ? ` · <span class="gold">${DD.RANKS[e.rk]}</span>` : e.hero || e.def.legend ? '' : ` <small style="display:inline">(${DD.rankKills(o.race, o.doc)[1]}에 승급)</small>`}${e.own !== d.i ? `<small>${o.R.name} 지원군</small>` : e.hero ? `<small>${DD.HERO_ROLES[e.hero.role].label}</small>` : ''}`; }
    if (e.def.kind === 'trap') return `<b>${e.def.name}${e.lv > 1 ? ' Lv.' + e.lv : ''}</b>${e.def.desc}<small>${e.cd > 0 ? `대기 ${e.cd.toFixed(1)}초 · ` : ''}고른 뒤 Del로 걷는다</small>`;
    return `<b>${e.spec ? `<img class="px ic" src="art/spec_${e.spec.id}.png" alt="">` : ''}${e.spec ? e.spec.name : e.def.name}</b>${hp}${e.sealT > 0 ? ` · <span class="bad">봉인 ${Math.ceil(e.sealT)}초</span>` : ''}<br>${e.spec ? e.spec.desc : e.def.desc}${e.def.atk ? `<small>공격 ${Math.round(e.def.atk * (1 + 0.4 * ((e.lv || 1) - 1)) * (e.spec && e.spec.atkMul ? e.spec.atkMul : 1))} · 사거리 ${Math.round(e.def.rng * (1 + 0.1 * ((e.lv || 1) - 1)) * (e.spec && e.spec.rngMul ? e.spec.rngMul : 1))} · 표적 ${DD.TARGET_MODES[e.tmode || 0].name}${e.lv > 1 ? ' · Lv.' + e.lv : ''}</small>` : ''}`;
  }
  function pickAt(p) {
    const d = G.dungeons[ui.view]; let best = null, bd = 120;
    for (const e of d.demons) { const q = (e.x - p.x) ** 2 + (e.y - 7 - p.y) ** 2; if (q < bd) { bd = q; best = { k: 'd', id: e.id }; } }
    for (const u of d.units) { const q = (u.x - p.x) ** 2 + (u.y - 7 - p.y) ** 2; if (q < bd) { bd = q; best = { k: 'u', id: u.id }; } }
    if (best) return best;
    const [cx, cy] = DD.tileAt(p.x, p.y), b = cx >= 0 && cx < C.GW && cy >= 0 && cy < C.GH ? d.occ[cx + cy * C.GW] : null;
    if (b) return { k: 'b', id: b.id };
    const lm = DD.landmarkAt(G, cx, cy);
    return lm ? { k: 'lm', lm } : null;
  }

  $('#game').addEventListener('pointerdown', (ev) => { // click은 패널이 다시 그려지면 사라진다(누른 버튼이 교체됨) → 누르는 순간 처리
    if (ev.button !== 0) return;
    const b = ev.target.closest('[data-a]'); if (!b || !G || b.disabled) return;
    const inInfo = !!b.closest('#info');
    if (inInfo) ui.tip = null;
    else if (b.dataset.tip) { ui.tip = b.dataset.tip; tipAt(b); } // 터치 화면에서는 누르면 설명이 뜬다
    b.blur(); // 눌린 버튼에 초점이 남으면 Space·Enter가 그 버튼을 다시 누른다
    const [k, v, v2] = b.dataset.a.split(':');
    DD.Audio.play('click');
    if (k === 'boon') { act({ a: 'boon', i: +v }); lastHtml = {}; hudT = 0; }
    else if (k === 'event') { act({ a: 'event', i: +v }); lastHtml = {}; hudT = 0; }
    else if (k === 'merge') { if (act({ a: 'merge', ids: [...ui.sel], pick: +v })) ui.sel.clear(); }
    else if (k === 'speed') setSpeed(+v);
    else if (k === 'dps') ui.showDps = !ui.showDps;
    else if (k === 'settings') openSettings();
    else if (k === 'pause') togglePause();
    else if (k === 'quit') askConfirm('전투 포기', '포기하고 나갈까요? 이번 판의 보상은 받을 수 없습니다.', '포기', () => { clearRunSnap(); G.over = true; G.win = false; G.quit = true; });
    else if (k === 'world') setWorld(!ui.world);
    else if (k === 'callwave') callWave();
    else if (k === 'skiptut') { script = { steps: [], i: 0, goal: null, el: 0 }; dlg = null; drawDlg(); setGoal(''); }
    else if (k === 'view') { if (!applyEdit()) return; ui.veil = 12; ui.world = false; ui.view = +v; ui.sel.clear(); ui.selB = null; ui.specPick = null; ui.build = -1; ui.ghost = null; }
    else if (k === 'quicksend') act({ a: 'quicksend', to: +v });
    else if (ui.view !== G.human || ui.world) toast('내 요새에서만 조작', 'bad');
    else if (k === 'rallyclear') { act({ a: 'rally', which: v }); ui.rally = null; ui.hover = null; }
    else if (k === 'edit') { if (ui.edit) applyEdit(); else enterEdit(); }
    else if (k === 'editcancel') leaveEdit();
    else if (k === 'tool') ui.tool = +v;
    else if (k === 'undo') undoEdit();
    else if (k === 'bp') { const res = DD.blueprintApply(me(), ui.draft.grid); if (res && res.added) { pushHist(); ui.draft.grid = res.grid; draftSync(); toast(`청사진 ${res.added}칸 적용`, 'good'); } else toast('추가할 청사진 칸이 없습니다', 'info'); }
    else if (k === 'resetmaze') { pushHist(); const d = me(), def = DD.defaultGrid(d.ents.length, G.tutorial); for (let n = 0; n < def.length; n++) if (!d.occ[n]) ui.draft.grid[n] = def[n]; draftSync(); } // 건물 아래 칸은 그대로 둔다
    else if (k === 'summon') act({ a: 'summon', u: +v });
    else if (k === 'build') { if (applyEdit()) { ui.build = ui.build === +v ? -1 : +v; ui.ghost = null; ui.sel.clear(); ui.specPick = null; } }
    else if (k === 'up') act({ a: 'up', k: v });
    else if (k === 'hero') act({ a: 'hero' });
    else if (k === 'allycall') act({ a: 'allycall' });
    else if (k === 'sos') act({ a: 'sos' });
    else if (k === 'pulse') act({ a: 'pulse' });
    else if (k === 'hold') act({ a: 'hold', ids: [...ui.sel] });
    else if (k === 'tmode') act({ a: 'tmode', id: +v });
    else if (k === 'imprint') { if (act({ a: 'imprint', ids: [...ui.sel] })) { const p = me().units; ui.sel.forEach((id) => { if (!p.some((u) => u.id === id)) ui.sel.delete(id); }); } }
    else if (k === 'skill') act({ a: 'skill', ids: [...ui.sel] });
    else if (k === 'sell') { act({ a: 'sell', id: +v }); ui.selB = null; ui.specPick = null; }
    else if (k === 'upb') { act({ a: 'upb', id: +v, spec: v2 != null ? +v2 : 0 }); ui.specPick = null; ui.tip = null; }
    else if (k === 'dismiss') { if (act({ a: 'dismiss', ids: [...ui.sel] })) ui.sel.clear(); }
    else if (k === 'support') { if (act({ a: 'support', ids: [...ui.sel], to: +v })) ui.sel.clear(); }
    lastHtml = {}; drawHud();
  });

  // 캔버스 입력
  function setWorld(on, view) {
    if (!G || G.dungeons.length < 2) return;
    if (!applyEdit()) return;
    ui.world = on; ui.veil = 12; ui.build = -1; ui.ghost = null; ui.box = null; ui.sel.clear(); ui.selB = null;
    if (view !== undefined && view >= 0) ui.view = view;
    lastHtml = {};
  }
  const pos = (ev) => { const r = cv.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * C.W, y: ((ev.clientY - r.top) / r.height) * C.H }; };
  let hudT = 0, veilT = 0;
  // 길 편집: 들어가면 게임이 멈추고, 초안을 자유롭게 고친 뒤 조건이 맞아야 적용되고 다시 흐른다
  function draftSync() { const dr = ui.draft, info = DD.gridPath(dr.grid, me().ents); dr.path = info.path; dr.paths = info.paths; dr.dist = info.dist; dr.err = DD.gridErr(me(), dr.grid); dr.cuts = DD.shortcuts(dr.grid, dr.dist); dr.ver++; lastHtml = {}; }
  function enterEdit() {
    if (ui.edit || ui.world || ui.view !== G.human) return;
    ui.rally = null; ui.build = -1; ui.ghost = null; ui.sel.clear(); ui.selB = null;
    DD.Audio.play('edit'); ui.edit = true; ui.wasPaused = paused; paused = true; ui.draft = { grid: Uint8Array.from(me().grid), ver: 0, hist: [] }; draftSync();
  }
  function pushHist() { const h = ui.draft.hist; h.push(Uint8Array.from(ui.draft.grid)); if (h.length > 60) h.shift(); }
  function undoEdit() { if (!ui.edit || !ui.draft.hist.length) return; ui.draft.grid = ui.draft.hist.pop(); draftSync(); }
  function leaveEdit() { ui.edit = false; ui.draft = null; ui.hover = null; paused = ui.wasPaused; lastHtml = {}; }
  function applyEdit() { // 조건이 맞으면 적용하고 true. 아니면 사유를 알리고 편집에 머문다
    if (!ui.edit) return true;
    const err = G.cmd(G.human, { a: 'grid', grid: Array.from(ui.draft.grid) });
    if (err) { toast(err, 'bad'); DD.Audio.play('err'); return false; }
    leaveEdit(); return true;
  }
  let down = null, painting = false, paintErr = '', lastPaint = '';
  let eraseDrag = false, lastHit = { id: 0, t: 0 };
  function paint(ev) { // 길 편집: 커서 아래 칸을 현재 도구로 칠한다(우클릭 드래그는 지우기)
    const tool = eraseDrag ? 0 : ui.tool, p = pos(ev), [cx, cy] = DD.tileAt(p.x, p.y), k = cx + ',' + cy + ',' + tool;
    if (k === lastPaint && ev.type !== 'pointerdown') return; lastPaint = k;
    if (cx < 0 || cy < 0 || cx >= C.GW || cy >= C.GH) return;
    const d = me(), i = cx + cy * C.GW, gr = ui.draft.grid, n = DD.gridCount(gr); let err = null;
    if (DD.isFixed(cx, cy) || d.ents.some((e) => e[0] === cx && e[1] === cy)) err = '바꿀 수 없는 칸';
    else if (d.occ[i]) err = '건물이 있는 칸';
    else if (gr[i] === tool) return;
    else if (tool === 1 && n.road >= d.roadCap) err = `길은 ${d.roadCap}칸까지`;
    else if (tool === 2 && n.wall >= d.wallCap) err = `벽은 ${d.wallCap}칸까지`;
    else { gr[i] = tool; draftSync(); }
    if (err && err !== paintErr) { paintErr = err; toast(err, 'bad'); DD.Audio.play('err'); }
  }
  cv.addEventListener('pointerdown', (ev) => { if (!G) return; if (ui.world) { const p = pos(ev), i = DD.worldPick(G, p.x, p.y); if (i >= 0) setWorld(false, i); return; } if (ui.view !== G.human) return; if (ui.edit) { pushHist(); painting = true; paintErr = ''; eraseDrag = ev.button === 2; paint(ev); return; } cv.setPointerCapture(ev.pointerId); down = Object.assign(pos(ev), { btn: ev.button, shift: ev.shiftKey }); });
  cv.addEventListener('pointermove', (ev) => {
    if (!G || ui.world) return; const p = pos(ev), tt = DD.tileAt(p.x, p.y); ui.mouse = p;
    if (ui.rally) { ui.hover = [Math.round(p.x), Math.round(p.y)]; return; }
    if (ui.edit) { ui.hover = tt; if (painting) paint(ev); return; }
    ui.mouse = p; const pk = pickAt(p); if ((pk && pk.id) !== ui.insp) { ui.insp = pk && pk.id; hudT = 0; }
    if (ui.build >= 0) ui.ghost = { cx: tt[0], cy: tt[1], b: me().R.blds[ui.build] };
    else if (down && down.btn === 0 && Math.hypot(p.x - down.x, p.y - down.y) > 5) ui.box = { x0: down.x, y0: down.y, x1: p.x, y1: p.y };
  });
  cv.addEventListener('pointerup', (ev) => {
    if (painting && ui.edit) { const h = ui.draft.hist, l = h[h.length - 1]; if (l && l.every((v, i) => v === ui.draft.grid[i])) h.pop(); } // 바뀐 게 없는 획은 기록하지 않는다
    painting = false; eraseDrag = false; hudT = 0; // 입력 직후 HUD를 바로 갱신한다
    if (!G || !down) return; const p = pos(ev), d = me(), dn = down, tt = DD.tileAt(p.x, p.y); down = null;
    if (ui.edit) return;
    if (dn.btn === 2 && ui.rally) { ui.rally = null; ui.hover = null; return; }
    if (ui.rally) { if (act({ a: 'rally', which: ui.rally, x: p.x, y: p.y })) { ui.rally = null; ui.hover = null; } return; }
    if (dn.btn === 2) { if (ui.build >= 0) { ui.build = -1; ui.ghost = null; } else if (ui.sel.size) act({ a: 'move', ids: [...ui.sel], x: p.x, y: p.y }); return; }
    if (ui.build >= 0) { const ok = act({ a: 'build', b: ui.build, cx: tt[0], cy: tt[1] }); if (ok && !ev.shiftKey) { ui.build = -1; ui.ghost = null; } hudT = 0; return; }
    if (ui.box) {
      const b = ui.box; ui.box = null; if (!dn.shift) ui.sel.clear(); ui.selB = null;
      d.units.forEach((u) => { if (u.own === d.i && u.x >= Math.min(b.x0, b.x1) && u.x <= Math.max(b.x0, b.x1) && u.y - 5 >= Math.min(b.y0, b.y1) && u.y - 5 <= Math.max(b.y0, b.y1)) ui.sel.add(u.id); });
      return;
    }
    let hit = null, bd = 170;
    d.units.forEach((u) => { if (u.own !== d.i) return; const q = (u.x - p.x) ** 2 + (u.y - 9 - p.y) ** 2; if (q < bd) { bd = q; hit = u; } });
    if (hit) { const now = performance.now(), dbl = lastHit.id === hit.id && now - lastHit.t < 350; lastHit = { id: hit.id, t: now };
      if (!dn.shift) ui.sel.clear(); ui.selB = null;
      if (dbl) d.units.forEach((u) => { if (u.own === d.i && u.def === hit.def) ui.sel.add(u.id); }); else ui.sel.add(hit.id); return; }
    const fk = DD.facAt(tt[0], tt[1]), fac = fk === 'u' ? 'U' : fk === 'a' ? 'H' : null;
    if (fac) { ui.rally = fac; ui.sel.clear(); ui.selB = null; return; } // 소환소·제단을 누르면 집결지를 고른다
    if (ui.sel.size) { act({ a: 'move', ids: [...ui.sel], x: p.x, y: p.y }); return; }
    const b = tt[0] >= 0 && tt[0] < C.GW ? d.occ[tt[0] + tt[1] * C.GW] : null;
    ui.selB = b ? b.id : null;
  });
  cv.addEventListener('wheel', (ev) => { if (!G || G.dungeons.length < 2) return; ev.preventDefault(); if (ev.deltaY > 0 && !ui.world) setWorld(true); else if (ev.deltaY < 0 && ui.world) { const p = pos(ev), i = DD.worldPick(G, p.x, p.y); setWorld(false, i >= 0 ? i : ui.view); } }, { passive: false });
  cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
  cv.addEventListener('pointerleave', () => { if (ui) { ui.mouse = ui.insp = null; hudT = 0; } });
  // 단축키는 ev.code(자판 위치)로 읽는다: 한글 입력 상태·Caps Lock·Shift와 상관없이 듣는다
  const UCODE = ['KeyQ', 'KeyW', 'KeyR', 'KeyY'], BCODE = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyL'], TCODE = { KeyZ: 1, KeyX: 2, KeyC: 0 };
  const SCODE = { Digit1: 1, Digit2: 2, Digit3: 4, Numpad1: 1, Numpad2: 2, Numpad3: 4 };
  window.addEventListener('keydown', onKeyDown);
  function onKeyDown(ev) {
    const ctrl = ev.ctrlKey || ev.metaKey, k = ctrl ? ev.code : mapKey(ev.code), enter = k === 'Enter' || k === 'NumpadEnter';
    if (!$('#confirm').hidden) { if (k === 'Escape' && !ev.repeat) { ev.preventDefault(); closeConfirm(false); } else if (enter && !ev.repeat) { ev.preventDefault(); closeConfirm(true); } return; }
    if (!$('#codex').hidden) { if (k === 'Escape' || enter) { DD.Audio.play('click'); $('#codex').hidden = true; } return; }
    if (!$('#ach').hidden) { if (k === 'Escape' || enter) { DD.Audio.play('click'); $('#ach').hidden = true; } return; }
    if (!$('#settings').hidden) {
      if (keyWait) { // 조작 키 바꾸기: 다음에 누른 자판을 받는다
        ev.preventDefault();
        if (ev.code === 'Escape') keyWait = null;
        else if (KEYOK.test(ev.code)) { setKey(keyWait, ev.code); keyWait = null; keyMsg = ''; DD.Audio.play('click'); }
        else { keyMsg = '글자·기호 키만 쓸 수 있습니다'; DD.Audio.play('err'); }
        drawSettings(); return;
      }
      if (ev.code === 'Escape' && !ev.repeat) { if (setView !== 'main') { setView = 'main'; drawSettings(); } else closeSettings(); }
      return;
    }
    if (!$('#menu').hidden) { const oh = $('#menu .help[open]'); if (k === 'Escape' && oh) oh.removeAttribute('open'); return; }
    if (!$('#story').hidden) { if (k === 'Space' || enter) { ev.preventDefault(); $('#next').click(); } else if (k === 'Escape') $('#skip').click(); return; }
    if (!$('#result').hidden) { if (enter && !ev.repeat) { ev.preventDefault(); const b = $('#next2') || $('#again') || $('#back'); if (b) b.click(); } return; }
    if (!$('#title').hidden) { if ((enter || k === 'Space') && !ev.repeat) { ev.preventDefault(); $('#begin').click(); } return; }
    if (!G || G.over) return;
    if (dlg) { if (k === 'Space' || enter) advance(); ev.preventDefault(); return; }
    if (me().boonPick) { const bi = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[k]; if (bi != null && !ev.repeat) { act({ a: 'boon', i: bi }); lastHtml = {}; hudT = 0; } ev.preventDefault(); return; }
    if (me().eventPick) { const ei = { Digit1: 0, Digit2: 1, Numpad1: 0, Numpad2: 1 }[k]; if (ei != null && !ev.repeat) { act({ a: 'event', i: ei }); lastHtml = {}; hudT = 0; } ev.preventDefault(); return; }
    lastHtml = {}; hudT = 0;
    const mine = !ui.world && ui.view === G.human, rep = ev.repeat;
    if (ctrl) {
      if (k === 'KeyA' && mine) { me().units.forEach((u) => u.own === G.human && ui.sel.add(u.id)); ui.selB = null; ui.specPick = null; ev.preventDefault(); }
      else if (k === 'KeyZ' && ui.edit) { undoEdit(); ev.preventDefault(); }
      return;
    }
    if (ui.specPick && mine && ui.selB === ui.specPick && !rep) {
      if (k === 'Digit1' || k === 'Numpad1' || k === 'Digit2' || k === 'Numpad2') {
        ev.preventDefault();
        const si = (k === 'Digit2' || k === 'Numpad2') ? 1 : 0;
        act({ a: 'upb', id: ui.specPick, spec: si }); ui.specPick = null; ui.tip = null;
        return;
      }
      if (k === 'Escape') { ui.specPick = null; return; }
    }
    if (ev.shiftKey && !rep && G.dungeons.length > 1) {
      const qi = { Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 }[k];
      if (qi != null && G.dungeons[qi]) { ev.preventDefault(); act({ a: 'quicksend', to: qi }); return; }
    }
    if (k === 'KeyE' && mine) { if (!rep) { if (ui.edit) applyEdit(); else enterEdit(); } }
    else if (mine && (k === 'F1' || k === 'F2' || k === 'F3')) {
      ev.preventDefault();
      if (!rep) {
        const gi = k === 'F1' ? 0 : k === 'F2' ? 1 : 2;
        if (ev.shiftKey) { ui.groups[gi] = [...ui.sel]; toast(`부대 ${gi + 1} 지정 (${ui.sel.size}기)`, 'info'); }
        else { const ids = new Set(me().units.filter((u) => u.own === G.human).map((u) => u.id)); ui.sel = new Set((ui.groups[gi] || []).filter((id) => ids.has(id))); ui.selB = null; ui.specPick = null; }
      }
    }
    else if (k === 'KeyN') { if (!rep) callWave(); }
    else if (k === 'Tab' || k === 'KeyM') { ev.preventDefault(); if (!rep) setWorld(!ui.world); }
    else if (k === 'Escape') { if (!rep && !ui.edit && !ui.rally && ui.build < 0 && !ui.sel.size && !ui.selB) return openSettings(); if (ui.edit) leaveEdit(); ui.rally = null; ui.build = -1; ui.ghost = null; ui.sel.clear(); ui.selB = null; ui.specPick = null; }
    else if (ui.edit && k in TCODE) ui.tool = TCODE[k];
    else if (!ui.edit && mine && k === 'KeyZ' && ui.sel.size) { if (!rep) act({ a: 'hold', ids: [...ui.sel] }); }
    else if (mine && k === 'KeyK') { if (!rep) { if (me().allyRace) act({ a: 'allycall' }); else if (G.dungeons.length > 1) act({ a: 'sos' }); } }
    else if (mine && k === 'KeyP') { if (!rep) act({ a: 'pulse' }); }
    else if (mine && k === 'KeyC') { if (!rep && act({ a: 'imprint', ids: [...ui.sel] })) { const p = me().units; ui.sel.forEach((id) => { if (!p.some((u) => u.id === id)) ui.sel.delete(id); }); } }
    else if (mine && UCODE.includes(k)) act({ a: 'summon', u: UCODE.indexOf(k) });
    else if (mine && k === 'KeyT') act({ a: 'hero' });
    else if (mine && k === 'KeyX') { if (!rep) act({ a: 'skill', ids: [...ui.sel] }); }
    else if (mine && (k === 'KeyB' || k === 'KeyV')) { if (!rep && act({ a: 'merge', ids: [...ui.sel], pick: k === 'KeyV' ? 1 : 0 })) ui.sel.clear(); }
    else if (mine && BCODE.includes(k)) { if (!rep && applyEdit()) { const i = BCODE.indexOf(k); ui.build = ui.build === i ? -1 : i; ui.ghost = null; ui.sel.clear(); ui.selB = null; ui.specPick = null; } }
    else if (k === 'Space') { ev.preventDefault(); if (!rep) togglePause(); }
    else if (k in SCODE) setSpeed(SCODE[k]);
    else if (k === 'KeyU' && mine && ui.selB) {
      if (!rep) {
        const d0 = me(), sb = d0.blds.find((x) => x.id === ui.selB);
        if (sb && sb.def.kind === 'tower' && (sb.lv || 1) === 2) {
          const uc = DD.bldUpCost(d0, sb);
          if (!uc) { toast('더 강화할 수 없습니다', 'bad'); DD.Audio.play('err'); }
          else if (d0.gold < uc.g) { toast('골드 부족', 'bad'); DD.Audio.play('err'); }
          else if (d0.mat < uc.m) { toast('자재 부족', 'bad'); DD.Audio.play('err'); }
          else { ui.specPick = ui.specPick === sb.id ? null : sb.id; if (ui.specPick) toast('Lv.3 특화 선택: 1 또는 2 키 (Esc 취소)', 'info'); }
        } else act({ a: 'upb', id: ui.selB });
      }
    }
    else if ((k === 'Delete' || k === 'Backspace') && mine && ui.selB) { ev.preventDefault(); act({ a: 'sell', id: ui.selB }); ui.selB = null; ui.specPick = null; }
  }

  const K = 3; // 캔버스는 언제나 3배(2088×1440)로 그린다
  function resize() {
    const s = Math.min(window.innerWidth / 2560, window.innerHeight / 1440);
    $('#root').style.transform = `translate(-50%, -50%) scale(${s})`;
    $('#root').classList.toggle('compact', s < 0.62); // 작은 화면(Steam Deck 1280×800 등): 지휘 패널을 1.2배로 키우고 전장을 그만큼 줄인다(style.css #root.compact)
    cv.style.imageRendering = save.opt.sharp !== false || Number.isInteger(s * K) ? 'pixelated' : 'auto';
  }
  window.addEventListener('resize', resize);

  function loop(now) {
    if (!G) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    runScript(dt);
    if (ui.hitstop > 0) { ui.hitstop -= dt; }
    else if (!paused && !dlg && !G.over && !me().boonPick && !me().eventPick) { acc += dt * speed; let n = 0; while (acc >= DD.DT && n++ < 60) { G.step(); acc -= DD.DT; } }
    for (const e of G.events.splice(0)) {
      const who = (i) => (i === G.human ? '내 요새' : G.dungeons[i].R.name);
      if (e.t === 'wave') { DD.Audio.play(e.w % 5 === 0 ? 'boss' : 'wave'); if (e.w % 5 === 0) ui.shake = 0.5; saveRunSnap(); } else if (e.t === 'fall') DD.Audio.play('fall');
      if (e.t === 'wave') banner('WAVE ' + e.w, e.w % 5 === 0 ? (DD.BOSS[e.w] && !G.tutorial ? `${DD.BOSS_GIM[DD.BOSS[e.w]].name} — ${DD.BOSS_GIM[DD.BOSS[e.w]].desc}` : '악마 군주가 온다') : (e.mut ? `변이 · ${DD.MUTS[e.mut].name}${e.mut2 ? ' + ' + DD.MUTS[e.mut2].name : ''} — ${DD.MUTS[e.mut].desc}` : '악마 침공') + (G.thrust[e.w] != null ? ` · 주공 ${DD.gateName(me().ents[G.thrust[e.w]])}` : ''), e.w % 5 === 0);
      else if (e.t === 'merge' && e.d === G.human) { if (e.legend) { ui.hitstop = Math.max(ui.hitstop, 0.1); ui.shake = Math.max(ui.shake || 0, 0.35); banner(e.name, '전설 유닛 탄생'); DD.Audio.play('legend'); } else toast(`승급 · ${e.name}`, 'good'); }
      else if (e.t === 'imprint' && e.d === G.human) { DD.Audio.play('imprint'); toast(`각인 · ${DD.SIGS[e.sig].name} ${e.name} — ${DD.SIGS[e.sig].desc}`, 'good'); if (e.combo) toast(`공명 발동 · ${e.combo.name} — ${e.combo.desc}`, 'good'); }
      else if (e.t === 'bossDead' && e.d === ui.view) { ui.hitstop = 0.16; ui.shake = 0.6; }
      else if (e.t === 'bossInterrupt' && e.d === ui.view) { ui.hitstop = Math.max(ui.hitstop, 0.06); toast('군주 시전 차단!', 'good'); DD.Audio.play('interrupt'); }
      else if (e.t === 'bossPhase' && e.d === ui.view) { ui.hitstop = Math.max(ui.hitstop, 0.1); ui.shake = 0.45; toast(e.sealed ? `군주 광폭! 탑 ${e.sealed}기 봉인 (X⁠·P⁠로 해제)` : '군주 2페이즈 돌입!', 'bad'); }
      else if (e.t === 'spec' && e.d === G.human) { ui.shake = 0.25; toast(`타워 특화 · ${e.name}`, 'good'); }
      else if (e.t === 'pulse' && e.d === G.human) { ui.hitstop = Math.max(ui.hitstop, 0.08); ui.shake = 0.5; banner(DD.HEART_SKILLS[e.race].name, DD.HEART_SKILLS[e.race].desc); }
      else if (e.t === 'skill' && e.d === G.human) { ui.shake = Math.max(ui.shake || 0, 0.22); }
      else if (e.t === 'event' && e.d === G.human) { DD.Audio.play('event'); lastHtml = {}; hudT = 0; }
      else if (e.t === 'eventDone' && e.d === G.human) { toast(`전령 · ${e.pick}`, 'good'); }
      else if (e.t === 'medal') { DD.Audio.play('medal'); toast(`연합 훈장 획득 · 전원 공격 +${e.n * 5}%`, 'good'); }
      else if (e.t === 'endlessMile') { DD.Audio.play('hero'); banner(`WAVE ${e.w} 지원군`, `${DD.RACES[e.race].name} [${e.grade}] ${e.name} 합류`); }
      else if (e.t === 'hazWarn') { toast(`지형 현상 예고 · ${DD.HAZ[e.id].name}`, 'bad'); DD.Audio.play('telegraph'); }
      else if (e.t === 'allycall' && e.d === G.human) { toast(`${DD.RACES[e.race].name} 원정대 합류`, 'good'); DD.Audio.play('ally'); }
      else if (e.t === 'sos' && e.d === G.human) { toast(`${G.dungeons[e.from].R.name} 지원군 ${e.n}기 도착`, 'good'); DD.Audio.play('ally'); }
      else if (e.t === 'missionNew' && e.d === G.human) { toast(`미션 · ${DD.MISSION[e.k].name}`, 'info'); DD.Audio.play('alert'); }
      else if (e.t === 'mission' && e.d === G.human) { toast(e.ok ? `미션 성공 · ${DD.MISSION[e.k].name} (+●${e.gold})` : `미션 실패 · ${DD.MISSION[e.k].name}`, e.ok ? 'good' : 'bad'); if (e.ok) DD.Audio.play('coin'); }
      else if (e.t === 'bossRage' && e.d === ui.view) toast('군주가 돌진한다!', 'bad');
      else if (e.t === 'haz') { const h = DD.HAZ[e.id]; banner(h.name, h.desc, true); DD.Audio.play('alarm'); ui.shake = 0.4; }
      else if (e.t === 'boon' && e.d === G.human) { DD.Audio.play('ready'); lastHtml = {}; hudT = 0; }
      else if (e.t === 'boonGot' && e.d === G.human) toast(`전리품 · ${DD.BOONS[e.b].name} — ${DD.BOONS[e.b].desc}`, 'good');
      else if (e.t === 'hero' && e.d === G.human) heroCard(e);
      else if (e.t === 'herodead' && e.d === G.human) toast(`${e.name} 전사`, 'bad');
      else if (e.t === 'fall') banner(who(e.d) + ' 함락', '악마가 남은 요새로 몰려온다', true);
      else if (e.t === 'support') toast(`${who(e.d)} → ${who(e.to)} 유닛 ${e.n}기 지원`);
      else if (e.t === 'called' && e.bonus) { toast(`웨이브를 앞당겼다 · 보너스 ●${e.bonus}`, 'good'); DD.Audio.play('coin'); }
      if (e.t === 'wave' && !ui.seenElite && me().queue.some((q) => q.elite)) { ui.seenElite = true; toast('우두머리 악마가 섞여 온다 · 크고 단단하지만 골드를 다섯 배 흘린다', 'info'); }
      if (e.t === 'wave') for (const t of new Set(DD.waveList(e.w, G.tutorial ? null : G.st.id))) if (!ui.seenD.has(t)) { ui.seenD.add(t); if (e.w > 1) { toast(`새 악마 · ${DD.DEMONS[t].name} — ${DD.DEMONS[t].desc}`, 'info'); setTimeout(() => DD.Audio.play('alert'), 1300); } } // 웨이브 뿔피리 뒤에
    }
    { // 군주가 내 요새에 있으면 군주 곡, 사라지면 맵 곡을 멈췄던 자리부터
      const want = me().demons.some((e) => e.def.spr === 'd_boss' && e.hp > 0) ? 'boss' : G.st.id;
      DD.Music.intensity(G.over || G.tutorial ? 0 : G.wave >= 16 ? 2 : G.wave >= 11 ? 1 : 0);
      if (want !== ui.music && !G.over) { ui.music = want; DD.Music.play(want, { fade: want === 'boss' ? 0.6 : 2, resume: want !== 'boss' }); }
    }
    { // 내 요새 알림: 영웅 소환 준비, 웨이브 격퇴
      const d = me(), hr = d.alive && d.heroT <= 0, busy = !!(d.demons.length || d.queue.length);
      if (hr && !ui.heroReady) { toast('영웅 소환 준비 · T⁠', 'good'); DD.Audio.play('ready'); }
      const low = d.alive && d.heart.hp < d.heart.mhp * 0.3;
      if (low && !ui.low) { toast('심장이 위험합니다! 병력을 심장 앞으로', 'bad'); DD.Audio.play('alarm'); }
      ui.low = low;
      if (ui.busy && !busy && d.alive && !G.over) { toast(`웨이브 ${G.wave} 격퇴${DD.canCall(G) ? ` · N⁠으로 다음 웨이브 (+●${DD.callBonus(G)})` : ''}`, 'good'); DD.Audio.play('clear'); }
      ui.heroReady = hr; ui.busy = busy;
    }
    // 보고 있는 요새에서 이번 프레임에 난 소리만 낸다
    for (const d of G.dungeons) { if (d.i === ui.view && !paused) for (const k in d.snd) DD.Audio.play(k); d.snd = {}; }
    if (ui.veil > 0) { veilT -= dt; if (veilT <= 0) { veilT = 1 / 12; ui.veil -= 4; } } // 디더 가림막을 12fps로 4단계씩 걷는다
    { // 화면 흔들림: 심장이 맞거나 군주·지형 현상이 올 때 잠깐(피격 번쩍임을 끄면 같이 꺼진다)
      const hp = me().heart.hp; if (ui.lastHp != null && hp < ui.lastHp - 0.5 && !(ui.shake > 0.12)) ui.shake = 0.12; ui.lastHp = hp;
      if (ui.shake > 0) ui.shake -= dt; const sk = ui.shake > 0 && ui.flash !== false && !paused && ui.view === G.human && !ui.world ? Math.min(3, Math.ceil(ui.shake * 10)) : 0;
      ctx.setTransform(K, 0, 0, K, sk ? (((now / 33) | 0) % 2 ? sk : -sk) * K : 0, sk ? (((now / 47) | 0) % 2 ? 1 : -1) * K : 0);
    }
    if (ui.world) DD.drawWorld(ctx, G, ui); else DD.draw(ctx, G, G.dungeons[ui.view], ui);
    hudT -= dt; if (hudT <= 0) { hudT = 0.2; drawHud(); }
    if (G.over) return finish();
    requestAnimationFrame(loop);
  }
  function syncCodex(d) {
    if (!d || !d.codex) return;
    for (const k of ['demons', 'bosses', 'heroes', 'legends']) {
      save.codex[k] = save.codex[k] || {};
      Object.assign(save.codex[k], d.codex[k]);
    }
  }
  const num = (v) => Math.round(v).toLocaleString('en-US'); // 큰 수는 세 자리마다 쉼표
  function dmgHtml(d, showEmpty) {
    const s = d.stats; if (!s) return '';
    const rows = [['유닛', s.units], ['방어탑', s.towers], ['영웅', s.heroes], ['함정', s.traps]].filter((r) => r[1] > 0);
    const tot = rows.reduce((a, r) => a + r[1], 0);
    if (!tot) return showEmpty ? '<div class="dmgbars"><h3>피해 기여도</h3><div class="dpsempty">아직 기록된 피해가 없습니다</div></div>' : '';
    const top = Object.entries(s.top || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<div class="dmgbars"><h3>피해 기여도</h3>${rows.map(([n, v]) => `<div class="dmgrow"><span>${n}</span><i><i style="width:${Math.round((v / tot) * 100)}%"></i></i><span>${num(v)} (${Math.round((v / tot) * 100)}%)</span></div>`).join('')}${top.length ? `<div class="dmgtop">최다 기여 · ${top.map(([n, v]) => `${n} ${num(v)}`).join(' / ')}</div>` : ''}</div>`;
  }
  function chronHtml(d) {
    if (G.tutorial) return '';
    const bits = [];
    if (d.mvp) bits.push(`<b>MVP</b> ${d.mvp.name} (${d.mvp.kills}처치)`);
    bits.push(`<b>최장 미로</b> ${d.maxPath || d.path.length}칸`);
    bits.push(`<b>교리</b> ${DD.DOCTRINES[d.race][d.doc].name}`);
    if (d.boons.length) bits.push(`<b>전리품</b> ${d.boons.length}개`);
    if (G.oaths && G.oaths.length) bits.push(`<b>맹약</b> ${G.oaths.length}개`);
    if (G.medals) bits.push(`<b>연합 훈장</b> ${G.medals}`);
    return `<div class="chron">${bits.join(' · ')}</div>`;
  }
  function recordHistory(d, win, endless) {
    if (G.tutorial || G.quit) return;
    save.history = Array.isArray(save.history) ? save.history : [];
    save.history.unshift({
      win: !!win, endless: !!endless, race: d.race, stage: G.stage, stId: G.st.id, diff: G.diff,
      wave: d.wavesCleared, kills: d.kills, time: Math.round(G.t),
      mvp: d.mvp ? `${d.mvp.name} (${d.mvp.kills})` : '',
      maxPath: d.maxPath || d.path.length, doc: d.doc,
      oaths: (G.oaths || []).slice(), medals: G.medals || 0, boons: (d.boons || []).length,
    });
    if (save.history.length > 10) save.history.length = 10;
  }
  function finish() {
    const d = me(), rs = save.races[d.race], wasAdv = anyCleared();
    clearRunSnap();
    syncCodex(d);
    if (G.endless) return finishEndless();
    recordHistory(d, G.win, false);
    const oMul = DD.oathShardMul(G.oaths);
    let sh = G.quit ? 0 : DD.shardsFor(G.stage, d.wavesCleared, G.win, G.diff, oMul), recLine = '';
    if (G.win && !G.tutorial && !G.quit) { // 기록 갱신: 더 높은 난이도, 같은 난이도면 별이 더 많을 때. 오른 만큼 영혼석을 더 준다
      const s = DD.starsFor(d.heart.hp / d.heart.mhp), sc = (r) => (r ? r.d * 3 + r.s : 0), old = (rs.rec = rs.rec || {})[G.stage], now = { d: G.diff, s };
      const gain = sc(now) - sc(old), bonus = gain > 0 ? Math.round(gain * 3 * (1 + G.stage * 0.5)) : 0;
      if (gain > 0) { rs.rec[G.stage] = now; sh += bonus; }
      recLine = `<p class="stars big">${'★'.repeat(s)}${'☆'.repeat(3 - s)} <small>${G.D.name}${gain > 0 ? ` · 새 기록 +${bonus}` : ''}</small></p>`;
    }
    rs.shards += sh;
    const achLine = grantAch(d, rs, G.win);
    let unlocked = '';
    const tut = G.tutorial && !G.quit && !save.tutorialDone;
    if (!G.tutorial && !G.quit) { rs.best = rs.best || {}; rs.best[G.stage] = Math.max(rs.best[G.stage] || 0, G.win ? C.WAVES + 1 : d.wavesCleared); }
    if (tut) { save.tutorialDone = 1; save.bonusGold = DD.TUTORIAL_GOLD; unlocked = `<p class="gold">튜토리얼 완료 보상 · 전쟁 자금 ●${DD.TUTORIAL_GOLD}</p><p>이끌 종족을 고르십시오, 사령관.</p>`; }
    else if (!G.tutorial && G.win && rs.stage === G.stage && G.stage < 5) { rs.stage++; unlocked = DD.DEMO ? '<p>데모는 여기까지. 다른 종족도 기다립니다.</p>' : `<p class="good">해금 · ${DD.stageOf(d.race, rs.stage).name}</p>`; }
    if (!G.tutorial && G.win && !G.quit && !wasAdv) unlocked += '<p class="good">해금 · 종족 교리 &amp; 시련의 맹약</p>';
    const isFinalWin = !G.tutorial && G.win && !G.quit && G.stage === 5;
    const firstEnding = isFinalWin && !save.endingSeen;
    if (firstEnding) save.endingSeen = 1;
    if (!G.tutorial) { (save.lay = save.lay || {})[G.layout + d.ents.length] = Array.from(d.grid); delete save.layout; } // 다음 판에도 같은 길로 시작한다(입구 수별로 기억)
    persist();
    DD.Audio.stopAmbience(); if (G.quit) DD.Music.stop(); else DD.Music.play(G.win ? 'victory' : 'defeat', { fade: 0.4 });
    dlg = null; drawDlg(); setGoal('');
    const nextOk = !G.tutorial && G.win && G.stage < 5 && rs.stage > G.stage && !DD.DEMO;
    const tipL = !G.win && !G.tutorial ? DD.TIPS_LOSE[Math.floor(Math.random() * DD.TIPS_LOSE.length)] : '';
    // 왼쪽: 그림·결과·기록, 오른쪽: 피해 기여도·보상, 아래: 버튼(스크롤 없이 늘 보인다)
    $('#result').innerHTML = `<div class="res2"><div class="rl"><img class="px resart" src="art/${G.win ? 'victory' : 'defeat'}.webp" alt=""><h1 class="${G.win ? 'good' : 'bad'}">${G.win ? '승리' : '패배'}</h1>
      <p>${d.R.name} · ${G.st.name}${G.tutorial ? '' : ' · ' + G.D.name}</p>${recLine}
      <div class="stats"><span><b>${d.wavesCleared}/${C.WAVES}</b>웨이브</span><span><b>${d.kills}</b>처치</span><span><b>${mmss(G.t)}</b>시간</span>
        <span><b>${d.nSum}</b>소환</span><span><b>${d.heroN}</b>영웅</span><span><b>${d.alive ? pct(d.heart.hp / d.heart.mhp) + '%' : '함락'}</b>심장</span></div></div>
      <div class="rr">${dmgHtml(d)}
      ${chronHtml(d)}
      <p class="gold">${ic('ui_shard')} 영혼석 +${sh}${sh && !G.tutorial ? ` (보유 ${rs.shards})` : ''}</p>${achLine}${unlocked}${tipL ? `<p class="tip">팁 · ${tipL}</p>` : ''}</div>
      <div class="rf">${isFinalWin ? '<button id="watchEnd" class="on">엔딩 보기</button> ' : ''}${nextOk ? '<button id="next2" class="on">다음 스테이지 ▸</button> ' : ''}${tut || G.tutorial ? '' : `<button id="again" class="${nextOk || isFinalWin ? '' : 'on'}">다시 도전</button> `}<button id="back">${tut ? '종족 선택' : '돌아가기'}</button>
      <small>Enter · ${nextOk ? '다음 스테이지' : tut || G.tutorial ? '종족 선택' : '다시 도전'}</small></div></div>`;
    if (firstEnding) { $('#game').hidden = true; showEnding(() => { $('#result').hidden = false; }); }
    else $('#result').hidden = false;
    if ($('#watchEnd')) $('#watchEnd').onclick = () => { $('#result').hidden = true; $('#game').hidden = true; showEnding(() => { $('#result').hidden = false; }); };
    if ($('#again')) $('#again').onclick = () => startGame();
    if ($('#next2')) $('#next2').onclick = () => { menu.stage = G.stage + 1; startGame(); };
    $('#back').onclick = () => { G = null; $('#game').hidden = true; $('#result').hidden = true; showMenu(); };
  }
  function finishEndless() { // 무한 침공이 끝났다: 20웨이브 뒤로 버틴 만큼 영혼석, 스테이지별 최고 기록
    const d = me(), rs = save.races[d.race], extra = Math.max(0, d.wavesCleared - C.WAVES);
    clearRunSnap();
    syncCodex(d);
    recordHistory(d, false, true);
    const sh = G.quit ? 0 : DD.shardsFor(G.stage, Math.min(C.WAVES, d.wavesCleared), false, G.diff, DD.oathShardMul(G.oaths)) + Math.round(extra * 3 * (1 + G.stage * 0.5) * G.D.shard * DD.oathShardMul(G.oaths)), best = (rs.endless = rs.endless || {}), isBest = extra > 0 && d.wavesCleared > (best[G.stage] || 0);
    if (isBest) best[G.stage] = d.wavesCleared; rs.shards += sh; const achLine = grantAch(d, rs, false); (save.lay = save.lay || {})[G.layout + d.ents.length] = Array.from(d.grid); persist();
    DD.Audio.stopAmbience(); if (G.quit) DD.Music.stop(); else DD.Music.play('defeat', { fade: 0.4 }); dlg = null; drawDlg(); setGoal('');
    $('#result').innerHTML = `<div><img class="px resart" src="art/defeat.webp" alt=""><h1 class="gold">무한 침공 종료</h1>
      <p>${d.R.name} · ${G.st.name} · ${G.D.name}</p>
      <div class="stats"><span><b>${d.wavesCleared}</b>웨이브</span><span><b>${d.kills}</b>처치</span><span><b>${mmss(G.t)}</b>시간</span></div>
      ${dmgHtml(d)}
      ${chronHtml(d)}
      ${isBest ? '<p class="good">최고 기록 갱신</p>' : best[G.stage] ? `<p>최고 기록 ${best[G.stage]}웨이브</p>` : ''}
      <p class="gold">${ic('ui_shard')} 영혼석 +${sh} (보유 ${rs.shards})</p>${achLine}
      <button id="again" class="on">다시 도전</button> <button id="back">돌아가기</button><small>Enter · 다시 도전</small></div>`;
    $('#result').hidden = false;
    $('#again').onclick = () => startGame();
    $('#back').onclick = () => { G = null; $('#game').hidden = true; $('#result').hidden = true; showMenu(); };
  }
  // 업적: 판이 끝날 때 한꺼번에 판정한다. 새로 이룬 것의 영혼석을 주고 결과 화면에 적는다
  function grantAch(d, rs, win) {
    if (G.tutorial || G.quit) return '';
    const got = DD.ACH.filter((a) => !save.ach[a.id] && a.test({ G, d, win, save })); if (!got.length) return '';
    got.forEach((a) => { save.ach[a.id] = 1; rs.shards += a.sh; if (DESK && DESK.unlockAchievement) DESK.unlockAchievement(a.id); });
    return got.map((a) => `<p class="ach">${ic('ui_gradeSSR')} 업적 · <b>${a.name}</b> <span class="gold">${ic('ui_shard')} +${a.sh}</span></p>`).join('');
  }
  function showCodex(tab) {
    tab = tab || 'races';
    const cx = save.codex || {}, tabs = [['races', '종족·전설'], ['heroes', '영웅'], ['demons', '악마·군주'], ['lands', '대륙'], ['history', '전투 기록']];
    let body = '', cls = '';
    if (tab === 'races') {
      body = DD.RACE_IDS.map((r) => {
        const R = DD.RACES[r], gotL = cx.legends && cx.legends[r], hrs = DD.HERO_RACE_SKILL[r];
        return `<div class="citem"><div>${icon(R.legend.spr, 3)}</div><div><b><img class="px ic" src="art/crest_${r}.png" alt="">${R.name} · ${R.legend.name}${gotL ? '' : ' (미개방)'}</b><small>${R.trait}<br><span class="good">${DD.RACE_MAZE_TRAIT[r]}</span><br>영웅 기술 · ${hrs.name}: ${hrs.desc}<br>전설 패시브 · ${R.legend.pdesc}</small></div></div>`;
      }).join('');
    } else if (tab === 'heroes') {
      cls = 'c4';
      body = DD.RACE_IDS.flatMap((r) => DD.RACES[r].heroes.map(([name, role]) => {
        const seen = cx.heroes && cx.heroes[r + '_' + role];
        return `<div class="citem ${seen ? '' : 'lock'}"><img class="px port" src="${DD.icon('p_' + r + '_' + role)}" alt=""><div><b>${seen ? name : '???'}</b><small>${DD.RACES[r].name} · ${DD.HERO_ROLES[role].label}<br>${DD.HERO_SKILL[role].name}: ${DD.HERO_SKILL[role].desc}</small></div></div>`;
      })).join('');
    } else if (tab === 'demons') {
      const dm = Object.keys(DD.DEMONS).map((k) => {
        const m = DD.DEMONS[k], seen = cx.demons && cx.demons[k];
        return `<div class="citem ${seen ? '' : 'lock'}"><div>${icon(m.spr, 3)}</div><div><b>${seen ? m.name : '???'}</b><small>체력 ${m.hp} · 공격 ${m.atk} · 방어 ${m.arm}<br>${m.desc}</small></div></div>`;
      });
      const bs = Object.keys(DD.BOSS_GIM).map((k) => {
        const g = DD.BOSS_GIM[k], seen = cx.bosses && cx.bosses[k];
        return `<div class="citem ${seen ? '' : 'lock'}"><div>${icon('d_lord_' + k, 2)}</div><div><b>${seen ? g.name : '???'}</b><small>${g.desc}</small></div></div>`;
      });
      body = dm.concat(bs).join('');
    } else if (tab === 'history') {
      cls = 'c2';
      const hs = save.history || [];
      body = hs.length ? hs.map((h) => {
        const R = DD.RACES[h.race] || DD.RACES.human, st = DD.LANDS[h.stId] || DD.stageOf(h.race, h.stage || 0), df = DD.DIFFS[h.diff] || DD.DIFFS[1];
        const dc = DD.DOCTRINES[h.race] && DD.DOCTRINES[h.race][h.doc || 0];
        const tag = h.endless ? '<span class="gold">무한</span>' : h.win ? '<span class="good">승리</span>' : '<span class="bad">패배</span>';
        const extras = [h.mvp ? `MVP ${h.mvp}` : '', `최장 미로 ${h.maxPath || 0}칸`, dc ? dc.name : '', h.oaths && h.oaths.length ? `맹약 ${h.oaths.length}개` : '', h.medals ? `연합 훈장 ${h.medals}` : ''].filter(Boolean).join(' · ');
        return `<div class="citem"><div><img class="px lmthumb" src="art/crest_${h.race}.png" alt=""></div><div><b>${tag} · ${R.name} · ${st.name} (${df.name})</b><small>WAVE ${h.wave} · 처치 ${h.kills} · ${mmss(h.time || 0)}<br>${extras}</small></div></div>`;
      }).join('') : '<div class="citem empty"><div><b>전투 기록 없음</b><small>전투를 마치면 최근 10판의 연대기가 이곳에 기록됩니다.</small></div></div>';
    } else {
      body = Object.keys(DD.LANDS).map((id) => {
        const l = DD.LANDS[id], lm = DD.LANDMARKS[id], hz = DD.HAZ[id];
        return `<div class="citem">${lm ? `<img class="px lmthumb" src="art/lm_${lm.id}.png" alt="">` : ''}<div><b>${l.name}</b><small>${l.desc}${lm ? `<br><span class="good">${lm.name}</span> — ${lm.desc}` : ''}${hz ? `<br>지형 현상 · ${hz.name}: ${hz.desc}` : ''}</small></div></div>`;
      }).join('');
    }
    $('#codex').innerHTML = `<div class="box"><h2>그리기스 연대기 <span class="tabs">${tabs.map(([id, n]) => `<button class="${tab === id ? 'on' : ''}" data-ct="${id}">${n}</button>`).join('')}</span></h2><div class="body ${cls}">${body}</div><button class="cclose" id="codexclose">닫기 · Esc</button></div>`;
    $('#codex').hidden = false;
    $('#codexclose').onclick = () => { DD.Audio.play('click'); $('#codex').hidden = true; };
    $('#codex').onclick = (ev) => { if (ev.target.id === 'codex') { DD.Audio.play('click'); $('#codex').hidden = true; } };
    $('#codex').querySelectorAll('[data-ct]').forEach((b) => { b.onclick = () => { DD.Audio.play('click'); showCodex(b.dataset.ct); }; });
  }
  function showAch(cat) { // 메뉴의 업적 목록(공통 + 도전 + 종족별 탭)
    cat = cat || 'common';
    const n = DD.ACH.filter((a) => save.ach[a.id]).length;
    const list = DD.ACH.filter((a) => (a.cat || 'common') === cat);
    const tabs = DD.ACH_CATS.map(([id, name]) => {
      const sub = DD.ACH.filter((a) => (a.cat || 'common') === id);
      const done = sub.filter((a) => save.ach[a.id]).length;
      return `<button class="${cat === id ? 'on' : ''}" data-at="${id}">${id !== 'common' && id !== 'challenge' ? `<img class="px ic" src="art/crest_${id}.png" alt="">` : ''}${name} (${done}/${sub.length})</button>`;
    }).join('');
    $('#ach').innerHTML = `<div class="box"><h2>업적 <span class="gold">${n}/${DD.ACH.length}</span><span class="tabs">${tabs}</span></h2><div class="achlist">${list.map((a) => `<div class="${save.ach[a.id] ? 'done' : ''}"><b>${save.ach[a.id] ? '✔ ' : ''}${a.name}</b><small>${a.desc}</small><span class="gold">${ic('ui_shard')} ${a.sh}</span></div>`).join('')}</div><button id="achclose">닫기 · Esc</button></div>`;
    $('#ach').hidden = false;
    $('#achclose').onclick = () => { DD.Audio.play('click'); $('#ach').hidden = true; };
    $('#ach').onclick = (ev) => { if (ev.target.id === 'ach') { DD.Audio.play('click'); $('#ach').hidden = true; } };
    $('#ach').querySelectorAll('[data-at]').forEach((b) => { b.onclick = () => { DD.Audio.play('click'); showAch(b.dataset.at); }; });
  }
  // ───────── 인게임 확인 모달(window.confirm 대체) ─────────
  let cfmCb = null, cfmWasPaused = false;
  function askConfirm(title, body, okLabel, onOk) {
    cfmCb = onOk;
    if (G && !G.over && $('#settings').hidden) { cfmWasPaused = paused; paused = true; }
    $('#confirm').innerHTML = `<div class="box"><h2>${title}</h2><p>${body}</p><div class="acts"><button class="danger" data-cf="ok">${okLabel} · Enter</button><button data-cf="no">취소 · Esc</button></div></div>`;
    $('#confirm').hidden = false;
    if (G) { lastHtml = {}; drawHud(); }
  }
  function closeConfirm(ok) {
    const fn = ok ? cfmCb : null;
    cfmCb = null; $('#confirm').hidden = true;
    DD.Audio.play('click');
    if (G && !G.over && $('#settings').hidden) paused = cfmWasPaused;
    if (fn) fn();
    if (G && !G.over) { lastHtml = {}; drawHud(); }
  }
  $('#confirm').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cf]');
    if (!b) { if (ev.target.id === 'confirm') closeConfirm(false); return; }
    closeConfirm(b.dataset.cf === 'ok');
  });
  // ───────── 설정(배경음악·효과음 음량, 번쩍임). 메뉴의 설정 버튼, 게임 중 ⚙ 또는 Esc ─────────
  let setWasPaused = false;
  const WINSIZES = [[1280, 720], [1600, 900], [1920, 1080], [2560, 1440]];
  function drawSettings() {
    const el = $('#settings');
    if (setView === 'keys') {
      const cell = ([a, name]) => `<div class="krow"><span>${name}</span><button class="${keyWait === a ? 'on' : ''} ${keyOf(a) !== a ? 'chg' : ''}" data-key="${a}" data-no-i18n>${keyWait === a ? '…' : keyLbl(a)}</button></div>`;
      el.innerHTML = `<div class="box wide"><h2>조작 키 설정</h2><p class="hint">${keyMsg ? `<span class="bad">${keyMsg}</span>` : keyWait ? '바꿀 자판을 누르세요 · Esc 취소' : '바꿀 칸을 누른 뒤 새 자판을 누르세요 · 이미 쓰는 자판이면 서로 맞바꿉니다'}</p>
        <div class="kgrid">${KEYACTS.map(cell).join('')}</div>
        <p class="hint dim">Space 일시정지 · 1 2 3 배속 · F1~F3 부대 · Tab 지도 · Esc는 바꿀 수 없습니다.</p>
        <div class="acts"><button data-o="keyreset">기본값으로</button><button class="close" data-o="back">뒤로 · Esc</button></div></div>`;
      return;
    }
    if (setView === 'credits') {
      el.innerHTML = `<div class="box wide credits"><h2>제작 정보</h2>
        <p class="ver" data-no-i18n>GRIGIS CHRONICLES · v${DD.VERSION}</p>
        <h3>글꼴</h3><p data-no-i18n>Galmuri11 · Galmuri14 — © 2019–2025 Lee Minseo · SIL Open Font License 1.1<br>DotGothic16 — © 2020 The DotGothic16 Project Authors · SIL Open Font License 1.1</p>
        <h3>소리</h3><p>배경음악과 효과음은 CC0 악기 녹음으로 만들었습니다.</p><p data-no-i18n>VSCO 2 Community Edition (Versilian Studios) · VCSL — CC0 1.0<br>Freesound: jayroo9 · Coral_Island_Studios · musicalmorsels — CC0 1.0</p>
        <h3>생성형 AI 사용 고지</h3><p>이 게임의 그림(캐릭터·건물·타일·초상·상점 이미지)은 생성형 AI 도구로 만든 뒤 사람이 고르고 다듬었습니다. 코드·글·음악을 만드는 데에도 AI 도구를 썼습니다.</p>
        <h3>함께 쓴 것</h3><p data-no-i18n>Electron · steamworks.js — MIT License</p>
        <div class="acts"><button class="close" data-o="back">뒤로 · Esc</button></div></div>`;
      return;
    }
    const o = save.opt, row = (k, name) => `<label class="vol"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(o[k] * 100)}" data-o="${k}"><b>${Math.round(o[k] * 100)}</b></label>`;
    const isFs = DESK && DESK.isFullscreenSync ? DESK.isFullscreenSync() : !!document.fullscreenElement;
    const sizes = DESK && DESK.setWindowSize ? WINSIZES.map(([w, h]) => `<button class="${!isFs && window.innerWidth === w && window.innerHeight === h ? 'on' : ''}" data-o="size" data-w="${w}" data-h="${h}" data-no-i18n>${w}×${h}</button>`).join('') : '';
    el.innerHTML = `<div class="box"><h2>설정</h2>${row('bgm', '배경음악')}${row('vol', '효과음')}
      <label class="vol"><span>피격 번쩍임</span><button class="${o.flash ? 'on' : ''}" data-o="flash">${o.flash ? '켜짐' : '꺼짐'}</button></label>
      <label class="vol"><span>픽셀 선명하게</span><button class="${o.sharp !== false ? 'on' : ''}" data-o="sharp">${o.sharp !== false ? '켜짐' : '꺼짐'}</button></label>
      <label class="vol"><span>전투 숫자</span><button class="${o.nums !== false ? 'on' : ''}" data-o="nums">${o.nums !== false ? '켜짐' : '꺼짐'}</button></label>
      <div class="vol"><span>언어</span><span class="langs">${langRow()}</span></div>
      <div class="vol"><span>화면</span><span class="langs"><button class="${isFs ? 'on' : ''}" data-o="fs">전체 화면</button>${sizes}</span></div>
      ${DESK ? `<label class="vol"><span>창 밖에서 멈춤</span><button class="${o.bgPause !== false ? 'on' : ''}" data-o="bgpause">${o.bgPause !== false ? '켜짐' : '꺼짐'}</button></label>` : ''}
      <div class="vol"><span>조작</span><span class="langs"><button data-o="keys">조작 키 설정</button></span></div>
      <div class="vol"><span>저장</span><span class="langs"><button data-o="reset">처음부터 다시</button><button data-o="credits">제작 정보</button></span></div>
      <button class="close" data-o="close">닫기 · Esc</button></div>`;
  }
  function openSettings() {
    if (!$('#settings').hidden) return;
    if (G && !G.over) { setWasPaused = paused; paused = true; saveRunSnap(); }
    setView = 'main'; keyWait = null; keyMsg = '';
    drawSettings(); $('#settings').hidden = false; if (G) { lastHtml = {}; drawHud(); }
  }
  function closeSettings() { $('#settings').hidden = true; if (G && !G.over) { paused = setWasPaused; lastHtml = {}; drawHud(); } }
  $('#settings').addEventListener('input', (ev) => {
    const k = ev.target.dataset.o; if (k !== 'vol' && k !== 'bgm') return;
    const v = +ev.target.value / 100; save.opt[k] = v; ev.target.nextElementSibling.textContent = Math.round(v * 100);
    if (k === 'vol') DD.Audio.setVol(v); else DD.Music.setVol(v);
  });
  $('#settings').addEventListener('change', (ev) => { if (ev.target.dataset.o === 'vol') DD.Audio.play('click'); persist(); });
  $('#settings').addEventListener('click', (ev) => {
    const kb = ev.target.closest('button[data-key]');
    if (kb) { DD.Audio.play('click'); keyWait = keyWait === kb.dataset.key ? null : kb.dataset.key; keyMsg = ''; drawSettings(); return; }
    const b = ev.target.closest('button[data-o]');
    if (!b) { if (ev.target.id === 'settings' && !keyWait) closeSettings(); return; } // 바깥을 누르면 닫는다
    DD.Audio.play('click');
    if (b.dataset.o === 'keys' || b.dataset.o === 'credits') { setView = b.dataset.o; keyWait = null; keyMsg = ''; drawSettings(); return; }
    if (b.dataset.o === 'back') { setView = 'main'; keyWait = null; keyMsg = ''; drawSettings(); return; }
    if (b.dataset.o === 'keyreset') { resetKeys(); keyWait = null; keyMsg = ''; drawSettings(); return; }
    if (b.dataset.o === 'size') { DESK.setWindowSize(+b.dataset.w, +b.dataset.h).then(() => setTimeout(drawSettings, 150), () => {}); return; }
    if (b.dataset.o === 'flash') { save.opt.flash = !save.opt.flash; if (ui) ui.flash = save.opt.flash; persist(); drawSettings(); }
    else if (b.dataset.o === 'sharp') { save.opt.sharp = !(save.opt.sharp !== false); persist(); resize(); drawSettings(); }
    else if (b.dataset.o === 'nums') { save.opt.nums = !(save.opt.nums !== false); if (ui) ui.nums = save.opt.nums; persist(); drawSettings(); }
    else if (b.dataset.o === 'bgpause') { save.opt.bgPause = !(save.opt.bgPause !== false); persist(); drawSettings(); }
    else if (b.dataset.o === 'close') closeSettings();
    else if (b.dataset.o === 'fs') {
      if (DESK && DESK.toggleFullscreen) DESK.toggleFullscreen().then(drawSettings, () => {});
      else { const el = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen ? el.requestFullscreen() : Promise.reject()).then(drawSettings, () => {}); }
    }
    else if (b.dataset.o === 'reset') askConfirm('저장 초기화', '모든 진행을 지우고 처음부터 다시 할까요?', '초기화', () => { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(RUN_KEY); } catch (e) { /* 무시 */ } Promise.resolve(DESK && DESK.resetAll ? DESK.resetAll() : null).finally(() => location.reload()); });
  });
  DD.debug = { get G() { return G; }, menu, startGame, resumeGame, saveRunSnap, loadRunSnap, showEnding, drawMenu, save, get script() { return script; }, get dlg() { return dlg; } };
  resize();
  DD.artReady(showTitle);
})();

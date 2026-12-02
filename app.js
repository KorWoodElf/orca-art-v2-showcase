let DATA = null;
let curSlug = null;
let curAnim = "idle";
let curMode = "face";
let spinePlayer = null;
let curCloseupSlug = null;
let curCat = "ALL";
let lbItems = [];
let lbIdx = 0;

async function init() {
  const res = await fetch("data/manifest.json");
  DATA = await res.json();
  curSlug = DATA.characters[0].slug;
  curCloseupSlug = DATA.characters[0].slug;

  setupTabs();
  renderCharStrips();
  renderAnimGroups();
  renderCloseups();
  renderSheets();
  bindModeButtons();
  bindLightbox();
  loadLiveCharacter(curSlug, curAnim, curMode);
}

function setupTabs() {
  const activate = (name) => {
    const target = document.querySelector(`.tab-btn[data-tab="${name}"]`) ? name : "live";
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === target));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + target));
  };
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => activate(btn.dataset.tab));
  });
  const initTab = new URLSearchParams(location.search).get("tab");
  if (initTab) activate(initTab);
}

function makeCharCard(c, isActive, onClick) {
  const btn = document.createElement("button");
  btn.className = "char-card" + (isActive ? " active" : "");
  btn.innerHTML = `<img src="${c.thumb}" alt="${c.ko}" loading="lazy"><span class="cinfo"><span class="cname">${c.ko}</span><span class="cslug">${c.slug}</span></span>`;
  btn.addEventListener("click", onClick);
  return btn;
}

function renderCharStrips() {
  const liveStrip = document.getElementById("live-char-strip");
  const closeStrip = document.getElementById("closeup-char-strip");
  liveStrip.innerHTML = "";
  closeStrip.innerHTML = "";
  for (const c of DATA.characters) {
    liveStrip.appendChild(makeCharCard(c, c.slug === curSlug, () => {
      if (curSlug === c.slug) return;
      curSlug = c.slug;
      renderCharStrips();
      loadLiveCharacter(curSlug, curAnim, curMode);
    }));
    closeStrip.appendChild(makeCharCard(c, c.slug === curCloseupSlug, () => {
      if (curCloseupSlug === c.slug) return;
      curCloseupSlug = c.slug;
      renderCharStrips();
      renderCloseups();
    }));
  }
}

function renderAnimGroups() {
  const host = document.getElementById("anim-groups");
  host.innerHTML = "";
  const groups = ["기본", "시선", "회전", "표정"];
  for (const g of groups) {
    const items = DATA.anims.filter(a => a.group === g);
    const wrap = document.createElement("div");
    wrap.className = "anim-group";
    wrap.innerHTML = `<h3>${g}</h3><div class="anim-chips"></div>`;
    const chips = wrap.querySelector(".anim-chips");
    for (const a of items) {
      const b = document.createElement("button");
      b.className = "anim-btn" + (a.id === curAnim ? " active" : "");
      b.dataset.anim = a.id;
      b.textContent = a.label;
      b.addEventListener("click", () => {
        curAnim = a.id;
        document.querySelectorAll(".anim-btn").forEach(x => x.classList.toggle("active", x.dataset.anim === curAnim));
        if (spinePlayer && curMode !== "gif") {
          spinePlayer.setAnimation(curAnim, true);
        }
      });
      chips.appendChild(b);
    }
    host.appendChild(wrap);
  }
}

function bindModeButtons() {
  document.querySelectorAll(".mode-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const m = btn.dataset.mode;
      if (m === curMode) return;
      curMode = m;
      document.querySelectorAll(".mode-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === curMode));
      loadLiveCharacter(curSlug, curAnim, curMode);
    });
  });
  document.getElementById("open-char-sheet").addEventListener("click", () => {
    const c = DATA.characters.find(x => x.slug === curSlug);
    openLightbox([{ title: `${c.ko} (${c.slug}) 개별 요약 시트`, src: c.sheet }], 0);
  });
  document.getElementById("open-char-setup").addEventListener("click", () => {
    const c = DATA.characters.find(x => x.slug === curSlug);
    openLightbox([{ title: `${c.ko} (${c.slug}) 1536×2048 전신`, src: c.full_setup }], 0);
  });
}

function disposePlayer() {
  if (spinePlayer) {
    try { spinePlayer.dispose(); } catch (e) {}
    spinePlayer = null;
  }
  const mount = document.getElementById("spine-mount");
  mount.innerHTML = "";
}

function loadLiveCharacter(slug, animName, mode) {
  const c = DATA.characters.find(x => x.slug === slug);
  document.getElementById("live-char-title").textContent = `${c.ko} (${c.slug})`;
  document.getElementById("live-char-sub").textContent = `${c.desc} · ${c.bones}본 / ${c.slots}슬롯 · 얼굴 선명도 ${c.face_gain}`;

  const wrap = document.querySelector(".player-wrap");
  wrap.classList.toggle("full-mode", mode === "full");
  const mount = document.getElementById("spine-mount");
  const gif = document.getElementById("gif-mount");
  const loading = document.getElementById("player-loading");

  if (mode === "gif") {
    disposePlayer();
    mount.hidden = true;
    gif.hidden = false;
    gif.src = c.gif;
    loading.hidden = true;
    return;
  }

  gif.hidden = true;
  mount.hidden = false;
  loading.hidden = false;
  loading.textContent = "WebGL 로딩 중...";
  disposePlayer();

  const playerBox = document.createElement("div");
  playerBox.style.width = "100%";
  playerBox.style.height = "100%";
  mount.appendChild(playerBox);

  const fallbackToGif = () => {
    disposePlayer();
    mount.hidden = true;
    gif.hidden = false;
    gif.src = c.gif;
    loading.hidden = true;
  };

  const vp = mode === "face"
    ? { ...c.vp_face, padLeft: "0%", padRight: "0%", padTop: "0%", padBottom: "0%", transitionTime: 0 }
    : { ...c.vp_full, padLeft: "2%", padRight: "2%", padTop: "2%", padBottom: "2%", transitionTime: 0 };

  try {
    spinePlayer = new spine.SpinePlayer(playerBox, {
      skeleton: `${c.base}/${slug}.json`,
      atlas: `${c.base}/${slug}.atlas`,
      animation: animName,
      alpha: false,
      backgroundColor: "#faf9f4",
      showControls: false,
      showLoading: false,
      viewport: vp,
      success: () => { loading.hidden = true; },
      error: () => { fallbackToGif(); }
    });
  } catch (err) {
    fallbackToGif();
  }
}

function renderCloseups() {
  const chips = document.getElementById("closeup-cat-chips");
  chips.querySelectorAll(".chip").forEach(ch => {
    ch.onclick = () => {
      curCat = ch.dataset.cat;
      chips.querySelectorAll(".chip").forEach(x => x.classList.toggle("active", x.dataset.cat === curCat));
      renderCloseups();
    };
  });

  const c = DATA.characters.find(x => x.slug === curCloseupSlug);
  const grid = document.getElementById("closeup-grid");
  grid.innerHTML = "";
  const shots = c.closeups.filter(s => curCat === "ALL" || s.group === curCat);
  const lbList = shots.map(s => ({ title: `${c.ko} — ${s.label}`, src: s.src }));
  shots.forEach((s, idx) => {
    const card = document.createElement("button");
    card.className = "shot-card";
    card.innerHTML = `<img src="${s.src}" alt="${s.label}" loading="lazy"><span class="scap"><span>${s.label}</span><span class="stag">${s.group}</span></span>`;
    card.addEventListener("click", () => openLightbox(lbList, idx));
    grid.appendChild(card);
  });
}

function renderSheets() {
  const grid = document.getElementById("sheets-grid");
  grid.innerHTML = "";
  const lbList = DATA.sheets.map(s => ({ title: s.title, src: s.file }));
  DATA.sheets.forEach((s, idx) => {
    const card = document.createElement("div");
    card.className = "sheet-card";
    card.innerHTML = `
      <img src="${s.file}" alt="${s.title}" loading="lazy">
      <div class="sbody">
        <h3>${s.title}</h3>
        <p>${s.desc}</p>
        <div class="sactions">
          <button type="button" class="open-lb">확대 보기</button>
          <a href="${s.file}" target="_blank" rel="noopener">원본 이미지 열기</a>
        </div>
      </div>`;
    card.querySelector("img").addEventListener("click", () => openLightbox(lbList, idx));
    card.querySelector(".open-lb").addEventListener("click", () => openLightbox(lbList, idx));
    grid.appendChild(card);
  });
}

function openLightbox(items, idx) {
  lbItems = items;
  lbIdx = idx;
  updateLightbox();
  document.getElementById("lightbox").hidden = false;
  document.body.style.overflow = "hidden";
}

function updateLightbox() {
  const cur = lbItems[lbIdx];
  document.getElementById("lb-title").textContent = `${cur.title} (${lbIdx + 1}/${lbItems.length})`;
  document.getElementById("lb-img").src = cur.src;
  document.getElementById("lb-raw").href = cur.src;
  document.getElementById("lb-prev").disabled = lbItems.length <= 1;
  document.getElementById("lb-next").disabled = lbItems.length <= 1;
}

function bindLightbox() {
  const close = () => {
    document.getElementById("lightbox").hidden = true;
    document.body.style.overflow = "";
  };
  document.getElementById("lb-close").addEventListener("click", close);
  document.querySelector(".lb-backdrop").addEventListener("click", close);
  document.getElementById("lb-prev").addEventListener("click", () => {
    lbIdx = (lbIdx - 1 + lbItems.length) % lbItems.length;
    updateLightbox();
  });
  document.getElementById("lb-next").addEventListener("click", () => {
    lbIdx = (lbIdx + 1) % lbItems.length;
    updateLightbox();
  });
  window.addEventListener("keydown", e => {
    if (document.getElementById("lightbox").hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") document.getElementById("lb-prev").click();
    if (e.key === "ArrowRight") document.getElementById("lb-next").click();
  });
}

const DEFAULT_LOOKAT_PARAMS = {"head_ratio": 0.34, "curve_hw_slope": 1.4, "conv_inward": 1.12, "conv_outward": 1.04, "lid_up_mult": 0.42, "lid_up_bias": 0.45, "lid_up_max": 2.2, "lid_down_mult": 0.16, "lid_down_min": -0.9, "brow_up_mult": 0.34, "brow_up_bias": 0.55, "brow_up_max": 2.0, "brow_down_mult": 0.18, "brow_down_bias": 0.35, "brow_down_min": -1.1, "ap_ewh_floor": 12.0, "ap_sy_min": 0.9, "ap_sy_max": 1.22, "iris_sx_max_drop": 0.11, "iris_sx_k": 0.011, "iris_sy_max_drop": 0.08, "iris_sy_k": 0.01, "bones_25d": {"head_rot": -2.2, "head_ty": 3.8, "head_sx": 0.022, "head_sy": 0.04, "eyes_tx": 6.0, "eyes_ty": 4.2, "eyes_sx": 0.06, "eyes_sy": 0.05, "nose_tx": 11.5, "nose_ty": 8.0, "mouth_tx": 8.5, "mouth_ty": 6.0, "jaw_tx": 2.8, "jaw_ty": 2.0, "ears_tx": -2.5, "ears_ty": -4.2, "front_hair_tx": 8.0, "front_hair_ty": 7.8, "headwear_tx": 8.8, "headwear_ty": 8.5, "back_hair_tx": -6.8, "back_hair_ty": -5.8}};

// V3 눈 형태(SDF) + 동공 보호 실시간 3D Look-At 컨트롤러
let lookAtOn = true;
let lookGoal = { nx: 0, ny: 0 };
let lookCur = { nx: 0, ny: 0 };
let lookActivePointer = false;

function evalEnvRadiusJS(env, ux, uy) {
  const rays = (env && env.rays) ? env.rays : new Array(16).fill(4.5);
  let ang = Math.atan2(uy, ux);
  if (ang < 0) ang += Math.PI * 2;
  const idxF = (ang / (Math.PI * 2)) * 16.0;
  const i0 = Math.floor(idxF) % 16;
  const i1 = (i0 + 1) % 16;
  const t = idxF - Math.floor(idxF);
  return rays[i0] * (1.0 - t) + rays[i1] * t;
}

function evalCurveYJS(env, dx) {
  const xs = (env && env.curve_dx) ? env.curve_dx : [];
  const ys = (env && env.curve_dy) ? env.curve_dy : [];
  if (!xs.length || xs.length !== ys.length) return 0.0;
  if (dx <= xs[0]) return ys[0];
  if (dx >= xs[xs.length - 1]) return ys[ys.length - 1];
  for (let i = 0; i < xs.length - 1; i++) {
    if (dx >= xs[i] && dx <= xs[i + 1]) {
      const span = Math.max(1e-5, xs[i + 1] - xs[i]);
      const t = (dx - xs[i]) / span;
      return ys[i] * (1.0 - t) + ys[i + 1] * t;
    }
  }
  return 0.0;
}

function solveBinocularLookatJS(tnx, tny, lk) {
  if (!lk || !lk.env || !lk.env.r || !lk.env.l) return null;
  const rp = lk.rig_params || DEFAULT_LOOKAT_PARAMS;
  const b25 = rp.bones_25d || DEFAULT_LOOKAT_PARAMS.bones_25d;
  const mag = Math.min(1.0, Math.hypot(tnx, tny));
  if (mag < 1e-4) {
    return { dx_r: 0, dy_r: 0, dx_l: 0, dy_l: 0, sx_r: 1, sx_l: 1, sy: 1, lid_dy: 0, ap_sy: 1, brow_dy: 0, hy: 0, hp: 0, b25 };
  }
  const ux = tnx / mag, uy = tny / mag;
  const er = lk.env.r, el = lk.env.l;
  const rr = evalEnvRadiusJS(er, ux, uy);
  const rl = evalEnvRadiusJS(el, ux, uy);
  const rc = Math.min(rr, rl);
  const cin = rp.conv_inward || 1.12, cout = rp.conv_outward || 1.04;
  const rur = Math.min(rr, rc * (ux < 0 ? cin : cout)) * mag;
  const rul = Math.min(rl, rc * (ux > 0 ? cin : cout)) * mag;
  let dx_r = ux * rur, dy_r = uy * rur;
  let dx_l = ux * rul, dy_l = uy * rul;
  const hw = Math.max(0.0, 1.0 - Math.abs(uy) * (rp.curve_hw_slope || 1.4));
  dy_r += hw * evalCurveYJS(er, dx_r);
  dy_l += hw * evalCurveYJS(el, dx_l);
  const mr = Math.hypot(dx_r, dy_r);
  if (mr > 1e-4) {
    const lr = evalEnvRadiusJS(er, dx_r / mr, dy_r / mr);
    if (mr > lr) { dx_r *= lr / mr; dy_r *= lr / mr; }
  }
  const ml = Math.hypot(dx_l, dy_l);
  if (ml > 1e-4) {
    const ll = evalEnvRadiusJS(el, dx_l / ml, dy_l / ml);
    if (ml > ll) { dx_l *= ll / ml; dy_l *= ll / ml; }
  }
  const dym = (dy_r + dy_l) * 0.5;
  const ewh = Math.max(rp.ap_ewh_floor || 12.0, lk.ew_h_vis || 18.0);
  const lid_dy = dym >= 0
    ? Math.min(rp.lid_up_max, dym * rp.lid_up_mult + Math.max(0, tny) * rp.lid_up_bias)
    : Math.max(rp.lid_down_min, dym * rp.lid_down_mult);
  const brow_dy = dym >= 0
    ? Math.min(rp.brow_up_max, dym * rp.brow_up_mult + Math.max(0, tny) * rp.brow_up_bias)
    : Math.max(rp.brow_down_min, dym * rp.brow_down_mult + tny * rp.brow_down_bias);
  const ap_sy = Math.max(rp.ap_sy_min, Math.min(rp.ap_sy_max, (ewh + lid_dy) / ewh));
  const sx_r = 1.0 - Math.min(rp.iris_sx_max_drop, Math.abs(dx_r) * rp.iris_sx_k);
  const sx_l = 1.0 - Math.min(rp.iris_sx_max_drop, Math.abs(dx_l) * rp.iris_sx_k);
  const sy = 1.0 - Math.min(rp.iris_sy_max_drop, Math.abs(dym) * rp.iris_sy_k);
  const hr = rp.head_ratio || lk.head_ratio || 0.34;
  return { dx_r, dy_r, dx_l, dy_l, sx_r, sx_l, sy, lid_dy, ap_sy, brow_dy, hy: tnx * hr, hp: tny * hr, b25 };
}

function setupLookAtOverlay() {
  const wrap = document.querySelector(".player-wrap");
  if (!wrap || document.getElementById("lookat-layer")) return;

  const toolbar = document.querySelector(".view-modes");
  if (toolbar && !document.getElementById("lookat-toggle")) {
    const btn = document.createElement("button");
    btn.id = "lookat-toggle";
    btn.className = "mode-btn lookat-btn active";
    btn.textContent = "시선 추적 ON";
    btn.onclick = () => {
      lookAtOn = !lookAtOn;
      btn.classList.toggle("active", lookAtOn);
      btn.textContent = lookAtOn ? "시선 추적 ON" : "시선 추적 OFF";
      const layer = document.getElementById("lookat-layer");
      const hud = document.getElementById("lookat-hud");
      if (layer) layer.classList.toggle("interactive", lookAtOn && curMode !== "gif");
      if (hud) hud.hidden = !(lookAtOn && curMode !== "gif");
      if (!lookAtOn) { lookGoal.nx = 0; lookGoal.ny = 0; }
    };
    toolbar.appendChild(btn);
  }

  const layer = document.createElement("div");
  layer.id = "lookat-layer";
  layer.className = "lookat-layer interactive";
  const ret = document.createElement("div");
  ret.id = "lookat-reticle";
  ret.className = "lookat-reticle";
  ret.style.opacity = "0";
  layer.appendChild(ret);

  const hud = document.createElement("div");
  hud.id = "lookat-hud";
  hud.className = "lookat-hud";
  hud.textContent = "터치/드래그해 시선 목표물을 움직여 보세요";

  wrap.appendChild(layer);
  wrap.appendChild(hud);

  const updateTargetFromEvent = (ev) => {
    const c = DATA.characters.find(x => x.slug === curSlug);
    if (!c || !lookAtOn || curMode === "gif") return;
    const rect = layer.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const eyeNorm = (curMode === "full" && c.lookat && c.lookat.eye_norm_full)
      ? c.lookat.eye_norm_full
      : ((c.lookat && c.lookat.eye_norm_face) || [0.5, 0.45]);
    const ex = rect.width * eyeNorm[0];
    const ey = rect.height * eyeNorm[1];
    const radius = Math.max(40, Math.min(rect.width, rect.height) * (curMode === "full" ? 0.36 : 0.44));
    let nx = (px - ex) / radius;
    let ny = -(py - ey) / radius;
    const m = Math.hypot(nx, ny);
    if (m > 1.0) { nx /= m; ny /= m; }
    lookGoal.nx = nx;
    lookGoal.ny = ny;
    ret.style.left = px + "px";
    ret.style.top = py + "px";
    ret.style.opacity = "1";
  };

  layer.addEventListener("pointerdown", (e) => {
    lookActivePointer = true;
    layer.setPointerCapture && layer.setPointerCapture(e.pointerId);
    updateTargetFromEvent(e);
  });
  layer.addEventListener("pointermove", (e) => {
    if (lookActivePointer || e.pointerType === "mouse") updateTargetFromEvent(e);
  });
  layer.addEventListener("pointerup", () => { lookActivePointer = false; });
  layer.addEventListener("dblclick", () => {
    lookGoal.nx = 0; lookGoal.ny = 0;
    ret.style.opacity = "0";
  });
}

// loadLiveCharacter를 확장해 SpinePlayer의 updateWorldTransform 훅에 Look-At 통합
const _origLoadLive = loadLiveCharacter;
loadLiveCharacter = function(slug, animName, mode) {
  setupLookAtOverlay();
  const c = DATA.characters.find(x => x.slug === slug);
  const layer = document.getElementById("lookat-layer");
  const hud = document.getElementById("lookat-hud");
  if (layer) layer.classList.toggle("interactive", lookAtOn && mode !== "gif");
  if (hud) hud.hidden = !(lookAtOn && mode !== "gif");

  document.getElementById("live-char-title").textContent = `${c.ko} (${c.slug})`;
  document.getElementById("live-char-sub").textContent = `${c.desc} · ${c.bones}본 / ${c.slots}슬롯 · ${c.face_gain}`;
  const wrap = document.querySelector(".player-wrap");
  wrap.classList.toggle("full-mode", mode === "full");
  const mount = document.getElementById("spine-mount");
  const gif = document.getElementById("gif-mount");
  const loading = document.getElementById("player-loading");

  if (mode === "gif") {
    disposePlayer();
    mount.hidden = true; gif.hidden = false; gif.src = c.gif; loading.hidden = true;
    return;
  }
  gif.hidden = true; mount.hidden = false; loading.hidden = false; loading.textContent = "WebGL 로딩 중...";
  disposePlayer();
  const playerBox = document.createElement("div");
  playerBox.style.width = "100%"; playerBox.style.height = "100%";
  mount.appendChild(playerBox);
  const fallbackToGif = () => { disposePlayer(); mount.hidden = true; gif.hidden = false; gif.src = c.gif; loading.hidden = true; };
  const vp = mode === "face"
    ? { ...c.vp_face, padLeft: "0%", padRight: "0%", padTop: "0%", padBottom: "0%", transitionTime: 0 }
    : { ...c.vp_full, padLeft: "2%", padRight: "2%", padTop: "2%", padBottom: "2%", transitionTime: 0 };

  try {
    spinePlayer = new spine.SpinePlayer(playerBox, {
      skeleton: `${c.base}/${slug}.json`,
      atlas: `${c.base}/${slug}.atlas`,
      animation: animName,
      alpha: false,
      backgroundColor: "#faf9f4",
      showControls: false,
      showLoading: false,
      viewport: vp,
      updateWorldTransform: (player, dt) => {
        const allowTrack = lookAtOn && (curAnim === "idle" || curAnim === "talk" || curAnim.startsWith("expr_"));
        const tnx = allowTrack ? lookGoal.nx : 0;
        const tny = allowTrack ? lookGoal.ny : 0;
        const alpha = Math.min(1.0, (dt || 0.016) * 14.0);
        lookCur.nx += (tnx - lookCur.nx) * alpha;
        lookCur.ny += (tny - lookCur.ny) * alpha;

        if (allowTrack && Math.hypot(lookCur.nx, lookCur.ny) > 0.002 && c.lookat) {
          const sol = solveBinocularLookatJS(lookCur.nx, lookCur.ny, c.lookat);
          if (sol) {
            const sk = player.skeleton;
            const b = (nm) => sk.findBone(nm);
            const hy = sol.hy, hp = sol.hp, b25 = sol.b25;
            const addXY = (nm, dx, dy) => {
              const bn = b(nm);
              if (bn && bn.pose) { bn.pose.x += dx; bn.pose.y += dy; }
            };
            const setB = (nm, fn) => { const bn = b(nm); if (bn && bn.pose) fn(bn.pose, (bn.data && bn.data.setupPose) || bn.pose); };

            addXY("head", 0, hp * b25.head_ty);
            setB("head", (p) => { p.rotation += hy * b25.head_rot; p.scaleX *= (1 - Math.abs(hy) * b25.head_sx); p.scaleY *= (1 - Math.abs(hp) * b25.head_sy); });
            addXY("eyes_25d", hy * b25.eyes_tx, hp * b25.eyes_ty);
            setB("eyes_25d", (p) => { p.scaleX *= (1 - Math.abs(hy) * b25.eyes_sx); p.scaleY *= (1 - Math.abs(hp) * b25.eyes_sy); });
            addXY("nose_25d", hy * b25.nose_tx, hp * b25.nose_ty);
            addXY("mouth_25d", hy * b25.mouth_tx, hp * b25.mouth_ty);
            addXY("jaw", hy * b25.jaw_tx, hp * b25.jaw_ty);
            addXY("ears_r", hy * b25.ears_tx, hp * b25.ears_ty);
            addXY("ears_l", hy * b25.ears_tx, hp * b25.ears_ty);
            addXY("front_hair_0", hy * b25.front_hair_tx, hp * b25.front_hair_ty);
            addXY("headwear_25d", hy * b25.headwear_tx, hp * b25.headwear_ty);
            addXY("back_hair_0", hy * b25.back_hair_tx, hp * b25.back_hair_ty);

            // 눈 뼈대는 애니메이션 기본 미세 훑기 대신 타깃 추적량으로 선명히 고정 (Spine 4.3 pose API)
            setB("eye_gaze", (p, sp) => { p.x = sp.x; p.y = sp.y; });
            setB("eye_gaze_r", (p, sp) => { p.x = sp.x + sol.dx_r; p.y = sp.y + sol.dy_r; p.scaleX = sol.sx_r; p.scaleY = sol.sy; });
            setB("eye_gaze_l", (p, sp) => { p.x = sp.x + sol.dx_l; p.y = sp.y + sol.dy_l; p.scaleX = sol.sx_l; p.scaleY = sol.sy; });
            setB("lid_follow", (p, sp) => { p.y = sp.y + sol.lid_dy; });
            setB("eye_aperture", (p) => { p.scaleY = sol.ap_sy; });
            setB("brow_follow", (p, sp) => { p.y = sp.y + sol.brow_dy; });

            if (hud) {
              hud.textContent = `Look-At(${lookCur.nx.toFixed(2)}, ${lookCur.ny.toFixed(2)}) · R(${sol.dx_r.toFixed(1)},${sol.dy_r.toFixed(1)}) L(${sol.dx_l.toFixed(1)},${sol.dy_l.toFixed(1)}) · 안검 ${sol.lid_dy >= 0 ? "+" : ""}${sol.lid_dy.toFixed(1)}px`;
            }
          }
        } else if (hud && lookAtOn && mode !== "gif") {
          hud.textContent = (curAnim === "idle" || curAnim === "talk" || curAnim.startsWith("expr_"))
            ? "터치/드래그해 시선 목표물을 움직여 보세요 (더블클릭 초기화)"
            : `프리셋 [${curAnim}] 재생 중 — 시선 추적하려면 대기(idle) 선택`;
        }
        player.skeleton.updateWorldTransform(2);
      },
      success: () => { loading.hidden = true; },
      error: () => { fallbackToGif(); }
    });
  } catch (err) {
    fallbackToGif();
  }
};

init();

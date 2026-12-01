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

init();

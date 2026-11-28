/* ============ EDIT HERE ============ */

/* Title card: "CRYOGENIX" fades in/out with a teal→white gradient.
   No sounds. Replaces the old "Made by Suliman" card. */
const TITLE_TEXT = "CRYOGENIX";
const TITLE_IN_MS = 1200;         /* fade in duration */
const TITLE_HOLD_MS = 1800;       /* hold at full opacity */
const TITLE_OUT_MS = 1200;        /* fade out duration */

/* Interaction hint (unchanged) */
const INTERACT_HINT = "press any key or click";
const INTERACT_HINT_DELAY_MS = 2500;

/* Opening sequence */
const WELCOME_HOLD_MS = 1800;
const INTRO_LINES = {
  welcome: "Welcome to the survey.",
  connecting: "Connecting. .",
  connected: "Connected.",
  begin: "Let's begin."
};

const CONNECT_QUIET_MS = 3000;
const CONNECTED_HOLD_MS = 2200;
const CONNECTED_FADE_MS = 1200;
const BEGIN_HOLD_MS = 1200;

/* Background GIF */
const BACKGROUND_GIF = "bg/stars";
const BACKGROUND_DIM = 0.35;     /* dark overlay on the art (higher = darker) */
const BG_OPACITY = 0.35;        /* how solid the whole background gets (lower = more see-through, cleaner) */
const BG_VIGNETTE = 0.85;       /* dark edges for depth (0 = off) */

/* Music — two tracks. Second half plays at -1 semitone (playbackRate ≈ 0.9439). */
const SONG_FIRST = "audio/anotherme.wav";
const SONG_LOOP  = "audio/anothermeshort.wav";
const SONG_VOLUME = 0.8;
const SONG_FADE_MS = 5000;
const SONG_END_FADE_MS = 4000;    /* music AND background fade out over this long when the survey ends */
const SEMITONE_DOWN_RATE = Math.pow(2, -1/12);  // ≈0.943874

/* Cross-fade timings */
const INTRO_FADE_MS = 2400;
const BACKGROUND_FADE_MS = SONG_FADE_MS;   /* background fades in over exactly the same time as the music */
const SURVEY_FADE_MS = 2000;

/* Survey timing */
const PROMPT_TYPE_MS = 45;
const PROMPT_TO_INPUT_MS = 350;
const REPLY_TYPE_MS = 55;
const REPLY_HOLD_MS = 2600;
const NEXT_PAUSE_MS = 500;

/* Survey questions — completely remodelled */
const QUESTIONS = [
  { id:"q1", type:"text", prompt:"What is the name of your lore character?" },
  { id:"q2", type:"text", prompt:"What village do you originate from?" },
  { id:"q3", type:"text", prompt:"What is your title?" },
  { id:"song", type:"song", prompt:"Pick a song you think describes {name}." },
  /* Second half marker — not a real question, handled in flow */
  { id:"q5", type:"text", prompt:"Is unconditional kindness a virtue or a weakness?" },
  { id:"q6", type:"text", prompt:"Is {name} of justice, or are their intentions more malicious?" },
  { id:"q7", type:"text", prompt:"Do you think {name} could be corrupted by their own power?" },
  { id:"q8", type:"text", prompt:"Does {name} believe in free will, or is everything predetermined by a higher power?" },
  { id:"q9", type:"text", prompt:"What is {name}'s true goal. .?" }
];

/* {name} in a prompt is replaced by the lore character name typed in question 1 */
let charName = "your lore character";
const fillName = s => s.replace(/\{name\}/g, charName);
const askedPrompts = {};   /* the exact wording each question was shown with, saved into the .txt */
const NAME_REPLY_LINES = [n => "\"" + n + ".\"", () => "That name is quite unique, isn't it?"];
const NAME_REPLY_GAP_MS = 1400;

/* Worker: only used now for the song search and for saving. It no longer writes the replies. */
const WORKER_URL  = "https://square-rice-e3b0.cryogenix20.workers.dev";
const SUBMIT_URL  = "https://square-rice-e3b0.cryogenix20.workers.dev/submit";
const SITE = "teachers";

const MAX_CHARS = 400;

/* After each answer the screen cycles through these (shuffled, never the same one twice in a row) */
const REPLY_LINES = ["Noted.", "Interesting. .", "Oh really?"];

/* Second-half transition: background + music fade out, then come back together */
const SECOND_HALF_FADE_OUT_MS = 1800;
const SECOND_HALF_FADE_IN_MS  = SONG_FADE_MS;   /* same slow fade as the opening */
/* dark blue gradient that fades in with the background in the second half (top clear → bottom deep blue) */
const SECOND_HALF_TINT = "linear-gradient(180deg, rgba(4,10,40,0) 0%, rgba(6,18,64,.30) 55%, rgba(4,12,52,.60) 100%)";

/* Outro lines type themselves in at this speed (ms per letter) */
const END_TYPE_MS = 60;


/* =================================== */

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* Set to true to follow the visitor's OS "reduce motion" setting (typing/fades become instant).
   Left false so the typing always plays, even on PCs with Windows animations turned off. */
const RESPECT_REDUCED_MOTION = false;
const reduced = RESPECT_REDUCED_MOTION && matchMedia("(prefers-reduced-motion: reduce)").matches;

function show(id){
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("on", s.id === id));
  window.scrollTo(0, 0);
}

function fade(el, ms){
  if (!el || reduced) return;
  el.animate([{opacity:0},{opacity:1}], {duration:ms || 700, easing:"ease"});
}

/* ---------- background: pixelated, slowly warping (EarthBound-style) ---------- */
const BG_ROWS = 110;          /* internal pixel rows: lower = chunkier pixels */
const BG_SPEED = 0.45;        /* 1 = normal, lower = slower, higher = faster */
const BG_OVERSCAN = 6;        /* % the art is drawn bigger than the screen on every side, so no edge or bottom can ever show */
const BG_FPS = 24;            /* low fps keeps the motion chunky and cheap */
const SONG_BRIGHTNESS = 1.5;  /* album art gets dimmed by the dark overlay, this brightens it back up */
const SONG_CROSSFADE_MS = 1800;

const bgfx = { W: 0, H: 0, layers: {}, last: 0, t0: performance.now(), starsImg: null };
let songBackdropId = null, songSlot = 0;

/* Fades an element with the Web Animations API (linear, so it can run in lockstep with the music's volume ramp).
   This does not depend on CSS transitions, so a "reduce motion" rule in style.css can't switch it off. */
function fadeEl(el, target, ms){
  if (!el) return Promise.resolve();
  el.style.transition = "none";
  const cur = parseFloat(getComputedStyle(el).opacity);
  const from = isNaN(cur) ? 0 : cur;
  if (el._fadeAnim){ el._fadeAnim.cancel(); el._fadeAnim = null; }
  el.style.opacity = from;
  if (reduced || ms <= 0 || from === target){ el.style.opacity = target; return Promise.resolve(); }
  const a = el.animate([{opacity: from}, {opacity: target}], {duration: ms, easing: "linear", fill: "forwards"});
  el._fadeAnim = a;
  return a.finished.then(() => {
    if (el._fadeAnim === a){ el.style.opacity = target; a.cancel(); el._fadeAnim = null; }
  }, () => {});
}

function makeBgLayer(name, drift){
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.style.cssText = "position:absolute;left:-" + BG_OVERSCAN + "%;top:-" + BG_OVERSCAN + "%;width:" + (100 + BG_OVERSCAN * 2) + "%;height:" + (100 + BG_OVERSCAN * 2) + "%;image-rendering:pixelated;opacity:0;" +
    "transition:opacity 1s ease" + (name === "stars" ? "" : ";filter:brightness(" + SONG_BRIGHTNESS + ")");
  const base = document.createElement("canvas");   /* the picture itself, W x H */
  const src = document.createElement("canvas");    /* mirror-tiled 2W x 2H copy, so scrolling/wobbling never shows a seam or a cut edge */
  const L = { name, c, ctx: c.getContext("2d"), base, bctx: base.getContext("2d"), src, sctx: src.getContext("2d"),
              img: null, on: false, renderUntil: 0, drift, seed: Math.random() * 100 };
  bgfx.layers[name] = L;
  return L;
}

/* draw an image to fill the canvas (cover). squareCrop uses the centre square, which is the album art on most uploads */
function drawCover(ctx, img, W, H, squareCrop){
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (!iw || !ih) return;
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (squareCrop){ const q = Math.min(iw, ih); sx = (iw - q) / 2; sy = (ih - q) / 2; sw = sh = q; }
  const k = Math.max(W / sw, H / sh), dw = sw * k, dh = sh * k;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, sx, sy, sw, sh, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

/* used when bg/stars can't be loaded, so you still get a starfield */
function drawProceduralStars(ctx, W, H){
  let seed = 12345;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const n = Math.round(W * H / 70);
  for (let i = 0; i < n; i++){
    ctx.fillStyle = "rgba(255,255,255," + (0.35 + rnd() * 0.65).toFixed(2) + ")";
    ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
  }
}

function prepareSource(L){
  const { W, H } = bgfx;
  if (!W || !L) return;
  const b = L.bctx;
  b.fillStyle = "#000";
  b.fillRect(0, 0, W, H);
  if (L.name === "stars"){
    if (bgfx.starsImg) drawCover(b, bgfx.starsImg, W, H, false);
    else drawProceduralStars(b, W, H);
  } else if (L.img){
    drawCover(b, L.img, W, H, true);
  }
  /* mirror-tile: the picture, flipped sideways, flipped upside down, and both, so every edge continues into itself */
  const s = L.sctx;
  s.drawImage(L.base, 0, 0);
  s.save(); s.translate(2 * W, 0); s.scale(-1, 1); s.drawImage(L.base, 0, 0); s.restore();
  s.save(); s.translate(0, 2 * H); s.scale(1, -1); s.drawImage(L.base, 0, 0); s.restore();
  s.save(); s.translate(2 * W, 2 * H); s.scale(-1, -1); s.drawImage(L.base, 0, 0); s.restore();
}

function sizeBackground(){
  bgfx.H = BG_ROWS;
  bgfx.W = Math.max(60, Math.round(BG_ROWS * window.innerWidth / Math.max(1, window.innerHeight)));
  Object.values(bgfx.layers).forEach(L => {
    L.c.width = L.base.width = bgfx.W;
    L.c.height = L.base.height = bgfx.H;
    L.src.width = bgfx.W * 2;
    L.src.height = bgfx.H * 2;
    prepareSource(L);
  });
}

/* the effect: every row of the picture slides sideways (and a little up and down) on slow overlapping sine waves */
function warpLayer(L, tt){
  const { W, H } = bgfx, ctx = L.ctx, SW = W * 2, SH = H * 2;
  const amp = 1 + 0.3 * Math.sin(tt * 0.23);
  ctx.clearRect(0, 0, W, H);
  for (let y = 0; y < H; y++){
    const dx = amp * (6 * Math.sin(y * 0.06 + tt * 1.1 + L.seed) + 3.5 * Math.sin(y * 0.023 - tt * 0.7)) + tt * L.drift * 3;
    const dy = amp * 2.5 * Math.sin(y * 0.045 + tt * 0.5 + L.seed) + tt * L.drift * 1.2;
    const ys = ((Math.floor(y + dy) % SH) + SH) % SH;
    const sx = ((Math.round(dx) % SW) + SW) % SW;
    const first = Math.min(W, SW - sx);
    ctx.drawImage(L.src, sx, ys, first, 1, 0, y, first, 1);
    if (first < W) ctx.drawImage(L.src, 0, ys, W - first, 1, first, y, W - first, 1);
  }
}

function bgFrame(now){
  requestAnimationFrame(bgFrame);
  if (document.hidden || now - bgfx.last < 1000 / BG_FPS) return;
  bgfx.last = now;
  const tt = reduced ? 0 : (now - bgfx.t0) / 1000 * BG_SPEED;
  Object.values(bgfx.layers).forEach(L => {
    if (L.on || now < L.renderUntil) warpLayer(L, tt);
  });
}

function setBgLayer(L, on, ms){
  if (!L) return;
  L.on = on;
  fadeEl(L.c, on ? 1 : 0, ms);
  L.renderUntil = on ? Infinity : performance.now() + ms + 150;
}
function setStarsVisible(on, ms){ setBgLayer(bgfx.layers.stars, on, ms); }

/* album art from the picked song takes over the background (cross-fading between songs) */
function showSongBackdrop(id){
  if (!id || songBackdropId === id) return;
  songBackdropId = id;
  const next = bgfx.layers[songSlot ? "songB" : "songA"];
  const prev = bgfx.layers[songSlot ? "songA" : "songB"];
  songSlot = songSlot ? 0 : 1;
  const img = new Image();
  img.onload = () => {
    if (songBackdropId !== id) return;
    next.img = img;
    prepareSource(next);
    setBgLayer(next, true, SONG_CROSSFADE_MS);
    setBgLayer(prev, false, SONG_CROSSFADE_MS);
  };
  img.src = "https://i.ytimg.com/vi/" + encodeURIComponent(id) + "/mqdefault.jpg";
}
function hideSongBackdrop(ms){
  songBackdropId = null;
  setBgLayer(bgfx.layers.songA, false, ms || 1500);
  setBgLayer(bgfx.layers.songB, false, ms || 1500);
}

function loadStarsImage(){
  if (!BACKGROUND_GIF) return;
  const base = BACKGROUND_GIF;
  const tries = /\.[a-z0-9]{3,4}$/i.test(base) ? [base]
    : [base, base + ".gif", base + ".png", base + ".jpg", base + ".jpeg", base + ".webp"];
  (function next(i){
    if (i >= tries.length){ console.warn("Could not load the stars image (tried " + tries.join(", ") + "), using generated stars."); return; }
    const img = new Image();
    img.onload = () => { bgfx.starsImg = img; prepareSource(bgfx.layers.stars); };
    img.onerror = () => next(i + 1);
    img.src = tries[i];
  })(0);
}

function setupBackground(){
  const bg = $("bg");
  bg.style.setProperty("--dim-level", BACKGROUND_DIM);
  bg.style.transition = "none";
  bg.style.overflow = "hidden";
  bg.style.minHeight = "100vh";
  bg.style.opacity = 0;                    /* invisible until the music starts; see fadeBackgroundIn */
  makeBgLayer("stars", 1);
  makeBgLayer("songA", 0);
  makeBgLayer("songB", 0);
  Object.values(bgfx.layers).forEach(L => bg.appendChild(L.c));
  /* soft dark edges: keeps the middle clean and the corners deep */
  if (BG_VIGNETTE > 0){
    const vg = document.createElement("div");
    vg.setAttribute("aria-hidden", "true");
    vg.style.cssText = "position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center," +
      "rgba(5,5,5,0) 30%,rgba(5,5,5," + BG_VIGNETTE + ") 100%)";
    bg.appendChild(vg);
  }
  sizeBackground();
  setStarsVisible(true, 0);
  loadStarsImage();
  let rz = null;
  window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(sizeBackground, 150); });
  requestAnimationFrame(bgFrame);
  /* dark blue tint layer, sits over the art and only fades in for the second half */
  const tint = document.createElement("div");
  tint.id = "bgTint";
  tint.setAttribute("aria-hidden", "true");
  tint.style.cssText = "position:fixed;inset:0;z-index:0;pointer-events:none;opacity:0;background:" + SECOND_HALF_TINT;
  bg.after(tint);
}
/* background fades: same duration and start moment as the matching music ramp, so they move together */
function fadeBackgroundOut(ms){
  return Promise.all([fadeEl($("bg"), 0, ms), fadeEl($("bgTint"), 0, ms)]);
}
function fadeBackgroundIn(ms, withTint){
  fadeEl($("bg"), BG_OPACITY, ms);
  if (withTint) fadeEl($("bgTint"), 1, ms);
}
setupBackground();

/* ---------- song (music) ---------- */
let songWanted = false, songStopped = false, songFadeTimer = null;
let songNow = null;
let songContext = null;          // AudioContext for pitch shifting
let songGain = null;             // GainNode for volume control
let songSource = null;           // MediaElementAudioSourceNode
let currentPlaybackRate = 1;     // 1.0 = normal, SEMITONE_DOWN_RATE = -1 semitone

function makeTrack(src, loop){
  const a = new Audio(src);
  a.loop = loop;
  a.preload = "auto";
  a.volume = 0;                  // silent until routed through the GainNode
  a.preservesPitch = false;      // so playbackRate really changes the pitch (-1 semitone later)
  a.mozPreservesPitch = false;
  a.webkitPreservesPitch = false;
  return a;
}
const songFirst = SONG_FIRST ? makeTrack(SONG_FIRST, false) : null;
const songLoop  = SONG_LOOP  ? makeTrack(SONG_LOOP, true)   : null;

/* Initialize Web Audio routing for pitch/volume control */
function ensureAudioContext(){
  if (songContext) return;
  songContext = new (window.AudioContext || window.webkitAudioContext)();
  songGain = songContext.createGain();
  songGain.gain.value = 0;
  songGain.connect(songContext.destination);
}

const trackNodes = new Map();    // one MediaElementSource per <audio>, created only once
function routeTrack(track){
  if (!track) return;
  ensureAudioContext();
  if (songContext.state === "suspended") songContext.resume().catch(() => {});
  // silence the other track's node, keep this one connected
  trackNodes.forEach((node, t) => {
    if (t !== track){ try { node.disconnect(); } catch(e) {} }
  });
  let node = trackNodes.get(track);
  if (!node){
    node = songContext.createMediaElementSource(track);  // throws if called twice on the same element
    trackNodes.set(track, node);
  }
  try { node.connect(songGain); } catch(e) {}
  track.volume = 1;              // volume is handled by songGain once the track is routed
  track.preservesPitch = false;
  track.mozPreservesPitch = false;
  track.webkitPreservesPitch = false;
  track.playbackRate = currentPlaybackRate;
}

/* One ramp at a time. Returns a promise that resolves when the volume gets there. */
let songRamp = null;
function rampSong(target, ms){
  return new Promise(resolve => {
    if (songRamp){ clearInterval(songRamp.timer); songRamp.resolve(); songRamp = null; }
    if (!songGain || reduced || ms <= 0){ if (songGain) songGain.gain.value = target; return resolve(); }
    const v0 = songGain.gain.value, t0 = performance.now();
    const timer = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      songGain.gain.value = v0 + (target - v0) * p;
      if (p >= 1){ clearInterval(timer); songRamp = null; resolve(); }
    }, 50);
    songRamp = { timer, resolve };
  });
}

/* When first track ends, start loop track */
if (songFirst && songLoop){
  songFirst.addEventListener("ended", () => {
    if (songStopped) return;
    songNow = songLoop;
    routeTrack(songLoop);
    songLoop.play().catch(() => {});
  });
}

function fadeSongIn(track, targetVolume = SONG_VOLUME){
  if (!songGain){ ensureAudioContext(); routeTrack(track); }
  return rampSong(targetVolume, SONG_FADE_MS);
}

/* onAudible runs at the exact moment the music starts fading in (or straight away if it can't play) */
function startSong(onAudible){
  if (songStopped) return;
  const track = songNow || songFirst || songLoop;
  if (!track){ if (onAudible) onAudible(); return; }
  songNow = track;
  songWanted = true;
  routeTrack(track);
  track.play().then(() => { if (onAudible) onAudible(); fadeSongIn(track); }).catch(() => { if (onAudible) onAudible(); });
}

["pointerdown", "keydown"].forEach(type => {
  document.addEventListener(type, () => {
    if (songWanted && !songStopped && songNow && songNow.paused && !songNow.ended) startSong();
  });
});

/* Fade out and stop music for good */
function fadeSongOut(ms = SONG_END_FADE_MS){
  songStopped = true;
  songWanted = false;
  return rampSong(0, ms).then(() => {
    if (songNow){ songNow.pause(); songNow.currentTime = 0; }
  });
}

/* Second half: drop the music by one semitone and fade it back in (it is silent when this is called) */
function shiftMusicDown(){
  currentPlaybackRate = SEMITONE_DOWN_RATE;
  [songFirst, songLoop].forEach(t => { if (t) t.playbackRate = currentPlaybackRate; });
  const track = songNow;
  if (track && track.paused && !track.ended) track.play().catch(() => {});
  return rampSong(SONG_VOLUME, SECOND_HALF_FADE_IN_MS);
}

/* ---------- 1. intro ---------- */
const SKIP_KEY = "Alt";
const SKIP = Symbol("skip");
let introSkipped = false, introDone = false, introWake = null;

async function pause(ms){
  if (introSkipped) throw SKIP;
  await new Promise(r => { introWake = r; setTimeout(r, ms); });
  if (introSkipped) throw SKIP;
}

function skipIntro(){
  if (introDone || introSkipped) return;
  introSkipped = true;
  if (introWake) introWake();
}

["keydown", "keyup"].forEach(type => {
  document.addEventListener(type, ev => {
    if (ev.key !== SKIP_KEY || introDone) return;
    ev.preventDefault();
    if (type === "keydown") skipIntro();
  });
});

async function typeLine(text, perChar){
  const out = $("msgText"), rest = $("msgGhost");
  $("introSr").textContent = text;
  out.textContent = "";
  rest.textContent = text;
  if (reduced){ out.textContent = text; rest.textContent = ""; return; }
  for (let i = 1; i <= text.length; i++){
    out.textContent = text.slice(0, i);
    rest.textContent = text.slice(i);
    await pause(perChar * (0.65 + Math.random() * 0.7));
  }
}

function clearLine(){
  $("msgText").textContent = "";
  $("msgGhost").textContent = "";
}

async function fadeOutIntroItems(){
  const parts = [$("msg")];
  if (!reduced){
    await Promise.all(parts.map(el =>
      el.animate([{opacity:1},{opacity:0}], {duration:CONNECTED_FADE_MS, easing:"ease", fill:"forwards"}).finished));
  }
  clearLine();
  parts.forEach(el => el.getAnimations().forEach(a => a.cancel()));
}

/* ---------- title card: CRYOGENIX — fades in / holds / fades out (no typing) ---------- */
/* Pixel-banded gradient: dark teal at the bottom, stepping up to solid white at the top.
   Tweak BANDS (more = finer steps), WHITE (share of the top that is pure white) and the palette. */
function pixelGradient(){
  const palette = ["#03262d","#06444d","#0a6670","#139aa4","#4fd0d6","#aeeef0","#ffffff"]
    .map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const BANDS = 20, WHITE = 0.24;
  const colorAt = t => {
    const x = t * (palette.length - 1), i = Math.min(palette.length - 2, Math.floor(x)), f = x - i;
    return "rgb(" + palette[i].map((c, k) => Math.round(c + (palette[i + 1][k] - c) * f)).join(",") + ")";
  };
  const h = (1 - WHITE) / BANDS, parts = [];
  for (let i = 0; i < BANDS; i++){
    parts.push(colorAt(i / (BANDS - 1)) + " " + (i * h * 100).toFixed(2) + "% " + ((i + 1) * h * 100).toFixed(2) + "%");
  }
  parts.push("#fff " + ((1 - WHITE) * 100).toFixed(2) + "% 100%");
  return "linear-gradient(0deg," + parts.join(",") + ")";
}

/* Injected here so the title looks right whatever is in style.css (this wins over the old #title rule). */
function injectTitleStyle(){
  const st = document.createElement("style");
  st.textContent =
    "#title{inset:0;margin:auto;width:max-content;height:max-content;display:block;overflow:visible;" +
    "line-height:1;padding:.12em .12em .12em .24em;font-size:clamp(26px,7vw,92px);" +
    "transform:scaleY(1.45);transform-origin:center;" +
    "background-image:" + pixelGradient() + ";" +
    "-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;" +
    "filter:drop-shadow(0 0 12px rgba(40,210,220,.28))}";
  document.head.appendChild(st);
}
injectTitleStyle();

async function playTitle(){
  if (!TITLE_TEXT) return;
  const el = $("title");
  el.textContent = TITLE_TEXT;
  $("introSr").textContent = TITLE_TEXT;
  el.style.opacity = 0;

  if (reduced){
    el.style.opacity = 1;
    await pause(TITLE_HOLD_MS);
    el.style.opacity = 0;
    await pause(400);
  } else {
    await el.animate([{opacity: 0}, {opacity: 1}], {duration: TITLE_IN_MS, easing: "ease", fill: "forwards"}).finished;
    await pause(TITLE_HOLD_MS);
    await el.animate([{opacity: 1}, {opacity: 0}], {duration: TITLE_OUT_MS, easing: "ease", fill: "forwards"}).finished;
    await pause(200);
  }
  el.getAnimations().forEach(a => a.cancel());
  el.style.opacity = 0;
  el.textContent = "";
}

function stopTitle(){
  $("introHint").style.opacity = 0;
  const el = $("title");
  el.getAnimations().forEach(a => a.cancel());
  el.style.opacity = 0;
}

/* ---------- waiting for interaction ---------- */
const INTERACT_IGNORE_KEYS = ["Alt", "AltGraph", "Shift", "Control", "Meta", "CapsLock", "Escape"];
let userInteracted = false, interactWake = null;

function onUserInteract(ev){
  if (userInteracted) return;
  if (ev.type === "keydown" && INTERACT_IGNORE_KEYS.includes(ev.key)) return;
  userInteracted = true;
  if (interactWake) interactWake();
}
["pointerup", "click", "keydown", "touchend"].forEach(t => document.addEventListener(t, onUserInteract, true));

async function waitForInteraction(){
  if (userInteracted) return;
  const hint = $("introHint");
  const timer = INTERACT_HINT ? setTimeout(() => { hint.textContent = INTERACT_HINT; hint.style.opacity = 1; }, INTERACT_HINT_DELAY_MS) : null;
  await new Promise(resolve => { interactWake = resolve; introWake = resolve; });
  interactWake = null;
  clearTimeout(timer);
  hint.style.opacity = 0;
  if (introSkipped) throw SKIP;
}

async function playIntro(){
  try {
    await pause(1000);

    await typeLine(INTRO_LINES.welcome, 60);
    await pause(WELCOME_HOLD_MS);

    await waitForInteraction();
    clearLine();
    await pause(500);
    await playTitle();
    await pause(900);

    const t0 = performance.now();
    await typeLine(INTRO_LINES.connecting, 85);
    await pause(Math.max(0, CONNECT_QUIET_MS - (performance.now() - t0)));

    /* music and background start fading in together, over the same time */
    let bgStarted = false;
    const kickBackground = () => { if (bgStarted) return; bgStarted = true; fadeBackgroundIn(BACKGROUND_FADE_MS, false); };
    try { startSong(kickBackground); } catch (e) { console.error(e); kickBackground(); }
    setTimeout(kickBackground, 3000);   /* safety net if the audio is very slow to load */
    await pause(BACKGROUND_FADE_MS);

    clearLine();
    await typeLine(INTRO_LINES.connected, 70);
    await pause(CONNECTED_HOLD_MS);

    await fadeOutIntroItems();
    await pause(500);
    await typeLine(INTRO_LINES.begin, 70);
    await pause(BEGIN_HOLD_MS);
  } catch (e) {
    if (e !== SKIP) throw e;
  }

  await endIntro();
}

async function endIntro(){
  const wasSkipped = introSkipped;
  introDone = true;
  stopTitle();

  if (!wasSkipped && !reduced){
    await $("intro").animate([{opacity:1},{opacity:0}], {duration:INTRO_FADE_MS, easing:"ease", fill:"forwards"}).finished;
    await sleep(400);
  }

  show("survey");
  $("survey").style.animation = "none";   /* the fade below replaces the CSS one */
  if (!reduced) $("survey").animate([{opacity:0},{opacity:1}], {duration:SURVEY_FADE_MS, easing:"ease"});
  preparePreview();   // load the YouTube player in the background now, so the song question isn't slow later
  askQuestion();
}

/* ---------- 3. survey ---------- */
const answers = {};
let idx = 0, busy = false;
let inSecondHalf = false;  // tracks whether we've shifted music

function buildAnswer(q){
  const area = $("answerArea");
  area.innerHTML = "";

  if (q.type === "text"){
    const t = document.createElement("textarea");
    t.className = "field";
    t.id = "answerField";
    t.maxLength = MAX_CHARS;
    t.rows = 3;
    t.setAttribute("aria-label", "Your answer");
    t.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey){ ev.preventDefault(); submitAnswer(); }
    });
    area.appendChild(t);
  } else if (q.type === "song"){
    buildSongPicker(area);
  } else {
    q.items.forEach((name, i) => {
      const key = name.toLowerCase();
      const row = document.createElement("div");
      row.className = "rate";
      row.style.setProperty("--c", q.colors[i]);
      const label = document.createElement("label");
      label.htmlFor = "r-" + key;
      label.textContent = name;
      const input = document.createElement("input");
      input.type = "range"; input.min = 1; input.max = 10; input.step = 1; input.value = 5;
      input.id = "r-" + key; input.dataset.key = key;
      const out = document.createElement("output");
      out.htmlFor = input.id;
      out.textContent = input.value;
      input.addEventListener("input", () => { out.textContent = input.value; });
      row.append(label, input, out);
      area.appendChild(row);
    });
  }
}

/* ---------- song preview ----------
   The results of a search are PRE-BUFFERED: each one gets its own hidden, muted YouTube player that starts
   loading right away and pauses itself as soon as it is playing. Clicking a result then just unmutes it,
   jumps to the start and plays, so there is no wait. */
let pvLoading = null, pvHost = null;
let previewActive = false, pvDuckTimer = null, pvFadeTimer = null;
const pvPool = new Map();        /* video id -> { player, apiReady, ready, failed, holder } */
let pvActiveId = null, pvOnError = null;

function loadYT(){
  if (pvLoading) return pvLoading;
  pvLoading = new Promise(resolve => {
    if (window.YT && YT.Player) return resolve();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });
  return pvLoading;
}

function duckSurveyMusic(on){
  previewActive = on;
  if (!songGain) return;
  clearInterval(pvDuckTimer);
  const from = songGain.gain.value, to = on ? 0 : SONG_VOLUME, t0 = performance.now();
  pvDuckTimer = setInterval(() => {
    const p = Math.min(1, (performance.now() - t0) / 700);
    songGain.gain.value = Math.max(0, Math.min(1, from + (to - from) * p));
    if (p >= 1) clearInterval(pvDuckTimer);
  }, 40);
}

function preparePreview(){ loadYT(); }

function pvHostEl(){
  if (!pvHost){
    pvHost = document.createElement("div");
    pvHost.setAttribute("aria-hidden", "true");
    pvHost.style.cssText = "position:fixed;left:0;bottom:0;width:200px;height:200px;opacity:0;pointer-events:none;z-index:-1;overflow:hidden";
    document.body.appendChild(pvHost);
  }
  return pvHost;
}

function startActive(e){            /* make this player audible, from the beginning */
  try { e.player.unMute(); e.player.setVolume(100); e.player.seekTo(0, true); e.player.playVideo(); } catch (err) {}
}
function parkPlayer(e){             /* silent and paused, but still buffered */
  try { e.player.pauseVideo(); e.player.mute(); } catch (err) {}
}

function addPreviewPlayer(id){
  if (pvPool.has(id) || !(window.YT && YT.Player)) return;
  const holder = document.createElement("div");
  pvHostEl().appendChild(holder);
  const e = { player: null, apiReady: false, ready: false, failed: false, holder };
  pvPool.set(id, e);
  e.player = new YT.Player(holder, {
    width: "200", height: "200", videoId: id,
    playerVars: { autoplay: 0, mute: 1, controls: 0, playsinline: 1, rel: 0, disablekb: 1 },
    events: {
      onReady: ev => {
        e.apiReady = true;
        try {
          if (pvActiveId === id) startActive(e);
          else { ev.target.mute(); ev.target.playVideo(); }       /* buffer it silently */
        } catch (err) {}
      },
      onStateChange: ev => {
        const s = ev.data;
        if (pvActiveId === id){
          if (s === 1) duckSurveyMusic(true);
          else if (s === 0 || s === 2) duckSurveyMusic(false);
        } else if (s === 1 && !e.ready){
          e.ready = true;                                          /* it has started loading: park it */
          try { ev.target.pauseVideo(); } catch (err) {}
        }
      },
      onError: () => {
        e.failed = true;
        if (pvActiveId === id && pvOnError) pvOnError();
      }
    }
  });
}

/* called when search results arrive: start buffering them, drop players for old results */
function prebufferResults(items){
  const keep = new Set(items.map(i => i.id));
  if (pvActiveId) keep.add(pvActiveId);
  pvPool.forEach((e, id) => { if (!keep.has(id)) destroyPreviewPlayer(id); });
  loadYT().then(() => {
    items.forEach((item, i) => setTimeout(() => addPreviewPlayer(item.id), i * 150));
  });
}

function destroyPreviewPlayer(id){
  const e = pvPool.get(id);
  if (!e) return;
  pvPool.delete(id);
  try { e.player.destroy(); } catch (err) {}
  if (e.holder && e.holder.parentNode) e.holder.parentNode.removeChild(e.holder);
}
function destroyAllPreviewPlayers(){ Array.from(pvPool.keys()).forEach(destroyPreviewPlayer); }

function playPreview(id, onError){
  clearInterval(pvFadeTimer);
  const prevId = pvActiveId;
  pvActiveId = id; pvOnError = onError;
  if (prevId && prevId !== id){ const pe = pvPool.get(prevId); if (pe) parkPlayer(pe); }
  const go = () => {
    if (pvActiveId !== id) return;
    addPreviewPlayer(id);                      /* no-op if it was already pre-buffered */
    const e = pvPool.get(id);
    if (!e || e.failed){ if (pvOnError) pvOnError(); return; }
    if (e.apiReady) startActive(e);            /* otherwise onReady starts it */
  };
  if (window.YT && YT.Player) go();
  else loadYT().then(() => { if (window.YT && YT.Player) go(); else if (pvActiveId === id && pvOnError) pvOnError(); });
}

function stopPreview(){
  const id = pvActiveId;
  pvActiveId = null; pvOnError = null;
  if (!id && !previewActive){ destroyAllPreviewPlayers(); return; }
  duckSurveyMusic(false);
  clearInterval(pvFadeTimer);
  const e = id ? pvPool.get(id) : null;
  if (!e || !e.apiReady || reduced){ destroyAllPreviewPlayers(); return; }
  let v = 100;
  pvFadeTimer = setInterval(() => {
    v -= 10;
    try { e.player.setVolume(Math.max(0, v)); } catch (err) {}
    if (v <= 0){ clearInterval(pvFadeTimer); destroyAllPreviewPlayers(); }
  }, 60);
}

/* ---------- song picker ---------- */
let selectedSong = null, songSearching = false;
const SEARCH_URL = WORKER_URL ? WORKER_URL.replace(/\/+$/, "") + "/search" : "";

function addSongStyles(){
  if (document.getElementById("songStyles")) return;
  const st = document.createElement("style");
  st.id = "songStyles";
  st.textContent =
    ".song-row{display:flex;gap:12px;align-items:flex-end}" +
    ".song-field{flex:1;min-width:0;background:none;border:0;border-bottom:2px solid var(--tx,#e9e7df);color:var(--tx,#e9e7df);font:inherit;padding:6px 0;text-transform:none}" +
    ".song-field:focus{outline:none;border-bottom-style:dashed}" +
    ".song-field:disabled{color:var(--dim,#77756d);border-bottom-color:var(--ln,#3a3935)}" +
    "#songChosen{min-height:1.7em;margin-top:12px;overflow-wrap:anywhere}" +
    "#songStatus{min-height:1.7em}" +
    ".song-results{display:grid;gap:6px;margin-top:6px}" +
    ".song-pick{display:block;width:100%;text-align:left;text-transform:none;border-width:1px;padding:6px 10px;overflow-wrap:anywhere}" +
    ".song-pick small{display:block;color:var(--dim,#77756d)}" +
    ".song-pick.sel{background-size:100% 100%;color:var(--bg,#050505)}" +
    ".song-pick.sel small{color:inherit}";
  document.head.appendChild(st);
}

function buildSongPicker(area){
  addSongStyles();
  selectedSong = null;
  preparePreview();

  const row = document.createElement("div");
  row.className = "song-row";
  const input = document.createElement("input");
  input.type = "text"; input.id = "songField"; input.className = "song-field";
  input.maxLength = 100; input.autocomplete = "off"; input.spellcheck = false;
  input.setAttribute("aria-label", "Song or artist");
  input.placeholder = "song or artist";
  const btn = document.createElement("button");
  btn.type = "button"; btn.textContent = "Search";
  row.append(input, btn);

  const chosen = document.createElement("div");
  chosen.id = "songChosen";
  chosen.setAttribute("role", "status"); chosen.setAttribute("aria-live", "polite");
  const status = document.createElement("div");
  status.id = "songStatus"; status.className = "dim";
  status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
  status.textContent = "type a song name (and the artist) and search";
  const list = document.createElement("div");
  list.className = "song-results";

  function showChosen(){
    chosen.textContent = selectedSong ? "selected: " + selectedSong.title + "  " : "";
    list.querySelectorAll(".song-pick").forEach(b => {
      const on = !!selectedSong && b.dataset.id === selectedSong.id;
      b.classList.toggle("sel", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function choose(item, el){
    selectedSong = item;
    showChosen();
    $("hint").textContent = "";
    showSongBackdrop(item.id);
    playPreview(item.id, () => {
      if (selectedSong !== item) return;
      selectedSong = null;
      hideSongBackdrop();
      showChosen();
      el.disabled = true;
      status.textContent = "that one can't be played here, pick another";
    });
  }

  async function search(){
    if (songSearching) return;
    const q = input.value.trim();
    if (q.length < 2){ status.textContent = "type a song or artist first"; return; }
    if (!SEARCH_URL){ status.textContent = "song search isn't set up yet"; return; }
    songSearching = true; btn.disabled = true;
    status.textContent = "searching . . .";
    list.innerHTML = "";
    try {
      const res = await fetch(SEARCH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || ("status " + res.status));
      if (!data.results.length){ status.textContent = "nothing found, try different words"; return; }
      status.textContent = "click one to hear it";
      prebufferResults(data.results);   /* start buffering them now so a click plays instantly */
      data.results.forEach(item => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "song-pick"; b.setAttribute("aria-pressed", "false");
        b.dataset.id = item.id;
        b.textContent = item.title;
        if (item.channel){ const sm = document.createElement("small"); sm.textContent = item.channel; b.appendChild(sm); }
        b.addEventListener("click", () => choose(item, b));
        list.appendChild(b);
      });
      showChosen();
    } catch (err){
      console.warn("Song search failed.", err);
      status.textContent = "search failed: " + (err && err.message ? err.message : "try again");
    } finally {
      songSearching = false; btn.disabled = false;
    }
  }

  btn.addEventListener("click", search);
  input.addEventListener("keydown", ev => {
    if (ev.key === "Enter"){ ev.preventDefault(); search(); }
  });
  area.append(row, chosen, status, list);
}

function readAnswer(q){
  if (q.type === "song"){
    if (!selectedSong) return null;
    return { value: { id: selectedSong.id, title: selectedSong.title },
             summary: "The song I picked to describe my lore character: " + selectedSong.title };
  }
  if (q.type === "text"){
    const v = $("answerField").value.trim();
    return v ? { value: v, summary: v } : null;
  }
  const value = {};
  const parts = [];
  document.querySelectorAll("#answerArea input[type=range]").forEach(inp => {
    value[inp.dataset.key] = Number(inp.value);
    parts.push(inp.dataset.key + " " + inp.value);
  });
  return { value, summary: "My self-ratings out of 10: " + parts.join(", ") + "." };
}

function lockInputs(){
  document.querySelectorAll("#answerArea textarea, #answerArea input").forEach(el => { el.disabled = true; });
}

async function typeInto(el, text, perChar){
  el.textContent = "";
  const sr = document.createElement("span");
  sr.className = "sr";
  sr.textContent = text;
  const typed = document.createElement("span");
  typed.setAttribute("aria-hidden", "true");
  const rest = document.createElement("span");
  rest.className = "ghost";
  rest.setAttribute("aria-hidden", "true");
  el.append(sr, typed, rest);

  if (reduced){ typed.textContent = text; return; }
  for (let i = 1; i <= text.length; i++){
    typed.textContent = text.slice(0, i);
    rest.textContent = text.slice(i);
    const ch = text[i - 1];
    const beat = ".?!".includes(ch) && i < text.length ? 220 : 0;
    await sleep(perChar * (0.65 + Math.random() * 0.7) + beat);
  }
}

async function fadeOut(el, ms){
  if (!reduced){
    await el.animate([{opacity:1},{opacity:0}], {duration:ms, easing:"ease", fill:"forwards"}).finished;
  }
  el.hidden = true;
  el.getAnimations().forEach(a => a.cancel());
}

/* Types a transitional line between halves, centered on its own like the intro lines */
async function typeTransitionLine(text, perChar){
  const stage = $("replyStage"), el = $("reply");
  el.hidden = false;
  el.getAnimations().forEach(a => a.cancel());
  stage.hidden = false;
  await typeInto(el, text, perChar);
  await sleep(1800);
  await fadeOut(el, 800);
  el.hidden = false;
  el.textContent = "";
  stage.hidden = true;
}

/* Background and music fade out, the line types, then both come back (background with a blue tint) */
async function secondHalfTransition(){
  fadeBackgroundOut(SECOND_HALF_FADE_OUT_MS);
  await rampSong(0, SECOND_HALF_FADE_OUT_MS);
  await sleep(600);
  await typeTransitionLine("You are now entering the second half of the survey.", PROMPT_TYPE_MS);
  await sleep(500);
  fadeBackgroundIn(SECOND_HALF_FADE_IN_MS, true);
  shiftMusicDown();
  await sleep(1200);
}

async function askQuestion(){
  const q = QUESTIONS[idx];
  busy = true;
  if (q.type === "song") setStarsVisible(false, 1600);   // stars fade out while the song question is up

  $("replyStage").hidden = true;
  $("qstage").hidden = false;
  $("inputs").hidden = true;
  $("hint").textContent = "";
  $("progress").textContent = (idx + 1) + " / " + QUESTIONS.length;
  buildAnswer(q);
  $("go").textContent = q.type === "song" ? "Confirm" : "Enter";

  const shownPrompt = fillName(q.prompt);
  askedPrompts[q.id] = shownPrompt;
  await typeInto($("prompt"), shownPrompt, PROMPT_TYPE_MS);
  await sleep(PROMPT_TO_INPUT_MS);

  $("inputs").hidden = false;
  fade($("inputs"), 700);
  const first = $("answerArea").querySelector("textarea, input");
  if (first) first.focus();
  busy = false;
}

async function submitAnswer(){
  if (busy) return;
  const q = QUESTIONS[idx];
  const a = readAnswer(q);
  if (!a){ $("hint").textContent = q.type === "song" ? "search for a song" : "type something first"; return; }

  busy = true;
  answers[q.id] = a.value;
  stopPreview();
  lockInputs();
  if (q.type === "song"){            // question is over: album art fades away, stars come back
    hideSongBackdrop(1600);
    setStarsVisible(true, 2400);
  }
  $("hint").textContent = "";

  await fadeOut($("qstage"), 500);

  const reply = $("reply");
  $("replyStage").hidden = false;
  let dots = 0;
  reply.textContent = "";
  const dotTimer = setInterval(() => { dots = (dots + 1) % 4; reply.textContent = ".".repeat(dots); }, 300);

  const isNameQ = q.id === "q1";
  if (isNameQ){
    charName = String(a.value).replace(/[.\s]+$/, "").trim() || "your lore character";
    answers[q.id] = charName;
  }
  const line = isNameQ ? null : nextReply();
  await sleep(500 + Math.random() * 700);   // a short beat, like it is thinking

  clearInterval(dotTimer);
  if (isNameQ){
    /* specialised reply: repeat the name, then the follow-up line */
    for (let i = 0; i < NAME_REPLY_LINES.length; i++){
      await typeInto(reply, NAME_REPLY_LINES[i](charName), REPLY_TYPE_MS);
      await sleep(i < NAME_REPLY_LINES.length - 1 ? NAME_REPLY_GAP_MS : REPLY_HOLD_MS);
    }
  } else {
    await typeInto(reply, line, REPLY_TYPE_MS);
    await sleep(REPLY_HOLD_MS);
  }
  await fadeOut(reply, 500);
  reply.hidden = false;
  $("replyStage").hidden = true;

  await sleep(NEXT_PAUSE_MS);
  idx++;

  // Check if we just finished the song question (index 3) — transition to second half
  if (idx === 4 && !inSecondHalf){
    inSecondHalf = true;
    await secondHalfTransition();
  }

  if (idx >= QUESTIONS.length) finish(); else askQuestion();
}

/* Shuffled "bag" of replies: each one shows up once per round, never the same one back to back */
let replyBag = [], lastReply = null;
function nextReply(){
  if (!replyBag.length){
    replyBag = REPLY_LINES.slice();
    for (let i = replyBag.length - 1; i > 0; i--){          // Fisher-Yates shuffle
      const j = Math.floor(Math.random() * (i + 1));
      [replyBag[i], replyBag[j]] = [replyBag[j], replyBag[i]];
    }
    const top = replyBag.length - 1;
    if (replyBag.length > 1 && replyBag[top] === lastReply) [replyBag[0], replyBag[top]] = [replyBag[top], replyBag[0]];
  }
  lastReply = replyBag.pop();
  return lastReply;
}

/* ---------- 4. finish ---------- */
const END_LINES = ["Sensational.", "We are satisfied with your answers.", "Thank you for completing the survey."];
const END_LINE_HOLD_MS = 2200;
const END_LINE_FADE_MS = 900;
const END_SAVE_WAIT_MS = 10000;

async function playEnd(){
  const end = $("endText");
  for (const line of END_LINES){
    end.getAnimations().forEach(a => a.cancel());
    end.style.opacity = 1;
    await typeInto(end, line, END_TYPE_MS);
    await sleep(END_LINE_HOLD_MS);
    if (!reduced){
      await end.animate([{opacity:1},{opacity:0}], {duration:END_LINE_FADE_MS, easing:"ease", fill:"forwards"}).finished;
    }
    end.getAnimations().forEach(a => a.cancel());
    end.style.opacity = 0;
    end.textContent = "";
    await sleep(250);
  }
}

/* One .txt per person, named after their lore character, e.g. "Aleh_Kuzou.txt" */
function safeFileName(name){
  const base = String(name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
  return (base || "Unnamed") + ".txt";
}

/* The full contents of that .txt file: every question exactly as it was shown, with the answer under it */
function buildTxt(submittedAt){
  const out = [];
  out.push("LORE CHARACTER: " + charName);
  out.push("SUBMITTED: " + submittedAt);
  out.push("SITE: " + SITE);
  out.push("");
  QUESTIONS.forEach((q, i) => {
    if (!(q.id in answers)) return;
    const v = answers[q.id];
    const text = q.type === "song"
      ? v.title + "  (https://www.youtube.com/watch?v=" + v.id + ")"
      : (typeof v === "string" ? v : JSON.stringify(v));
    out.push((i + 1) + ". " + (askedPrompts[q.id] || fillName(q.prompt)));
    out.push(text);
    out.push("");
  });
  return out.join("\n");
}

async function saveSubmission(){
  const submittedAt = new Date().toISOString();
  const payload = {
    site: SITE, submittedAt, answers, prompts: Object.assign({}, askedPrompts),
    characterName: charName,
    fileName: safeFileName(charName),   /* the .txt file for this person */
    txt: buildTxt(submittedAt)          /* what goes inside that file */
  };
  if (!SUBMIT_URL){
    console.info("Survey finished (not sent anywhere, SUBMIT_URL is blank):", payload);
    return { ok: true };
  }
  /* one quiet retry; the visitor never sees a status, problems only go to the console */
  for (let attempt = 1; attempt <= 2; attempt++){
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), END_SAVE_WAIT_MS);
    try {
      const res = await fetch(SUBMIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      let body = {};
      try { body = await res.json(); } catch {}
      console.info("Save response:", res.status, body);
      if (res.ok && body.ok) return { ok: true };
    } catch (err) {
      console.warn("Could not reach the Worker (attempt " + attempt + ").", err);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false };
}

async function finish(){
  const saving = saveSubmission();   /* starts right away, runs while everything fades */
  /* music and background fade out together, on a blank screen, before any ending text appears */
  await Promise.all([fadeBackgroundOut(SONG_END_FADE_MS), fadeSongOut(SONG_END_FADE_MS)]);
  await sleep(600);
  show("end");
  await playEnd();
  const result = await saving;
  if (result.ok){ await sleep(800); closeTab(); }   /* closes itself once everything is saved; otherwise stays a black screen */
}

/* Browsers only let a script close a tab that was opened by a script/link. Otherwise this does nothing
   and the visitor just keeps the black screen. */
function closeTab(){
  try { window.close(); } catch (err) {}
}

/* ---------- events ---------- */
$("go").addEventListener("click", submitAnswer);

/* ---------- silent sound unlock (music only) ---------- */
const UNLOCK_IGNORE_KEYS = ["Alt", "AltGraph", "Shift", "Control", "Meta", "CapsLock", "Escape"];
let musicUnlocked = false;

function unlockMusic(ev){
  if (musicUnlocked) return;
  if (ev.type === "keydown" && UNLOCK_IGNORE_KEYS.includes(ev.key)) return;
  musicUnlocked = true;
  [songFirst, songLoop].forEach(track => {
    if (!track) return;
    ensureAudioContext();
    routeTrack(track);
    track.play().then(() => {
      if (!songWanted){ track.pause(); track.currentTime = 0; }
    }).catch(() => {});
  });
}
["keydown", "pointerdown"].forEach(type => document.addEventListener(type, unlockMusic));

playIntro();

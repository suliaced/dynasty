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
const BACKGROUND_DIM = 0.7;

/* Music — two tracks. Second half plays at -1 semitone (playbackRate ≈ 0.9439). */
const SONG_FIRST = "audio/anotherme.wav";
const SONG_LOOP  = "audio/anothermeshort.wav";
const SONG_VOLUME = 0.8;
const SONG_FADE_MS = 5000;
const SONG_END_FADE_MS = 1000;
const SEMITONE_DOWN_RATE = Math.pow(2, -1/12);  // ≈0.943874

/* Cross-fade timings */
const INTRO_FADE_MS = 2400;
const BACKGROUND_FADE_MS = 5000;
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
  { id:"song", type:"song", prompt:"Pick a song you think describes your lore character." },
  /* Second half marker — not a real question, handled in flow */
  { id:"q5", type:"text", prompt:"Is unconditional kindness a virtue or a weakness?" },
  { id:"q6", type:"text", prompt:"Do you think your lore character could be corrupted by their own power?" },
  { id:"q7", type:"text", prompt:"Do you believe in free will, or is everything predetermined by a higher power?" },
  { id:"q8", type:"text", prompt:"What is your lore character's true goal. .?" }
];

/* Worker / submit (unchanged wiring) */
const WORKER_URL  = "https://square-rice-e3b0.cryogenix20.workers.dev";
const SHOW_SAVE_STATUS = true;
const SUBMIT_URL  = "https://square-rice-e3b0.cryogenix20.workers.dev/submit";
const SITE = "teachers";

const MAX_CHARS = 400;
const FALLBACK = "Noted";
const PLACEHOLDER_COMPLIMENTS = ["Thoughtful", "Genuine", "Steady"];

const FILLER_WORDS = new Set(["the","a","an","i","im","it","its","that","this","what","wow","oh","so","very","you","your","youre","is","are","was","be","to","of","and","or","sounds","seems","feels","like","just"]);
function oneWord(text){
  const words = String(text || "").match(/[A-Za-z][A-Za-z'\u2019-]*/g) || [];
  if (!words.length) return FALLBACK;
  const pick = words.length === 1 ? words[0]
    : (words.find(w => w.length >= 4 && !FILLER_WORDS.has(w.toLowerCase())) || words[0]);
  const w = pick.replace(/^[-'\u2019]+|[-'\u2019]+$/g, "");
  return w.length >= 2 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : FALLBACK;
}

/* =================================== */

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function show(id){
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("on", s.id === id));
  window.scrollTo(0, 0);
}

function fade(el, ms){
  if (!el || reduced) return;
  el.animate([{opacity:0},{opacity:1}], {duration:ms || 700, easing:"ease"});
}

/* ---------- background gif ---------- */
function setupBackground(){
  if (!BACKGROUND_GIF) return;
  const bg = $("bg");
  bg.style.backgroundImage = 'url("' + BACKGROUND_GIF + '")';
  bg.style.setProperty("--dim-level", BACKGROUND_DIM);
  new Image().src = BACKGROUND_GIF;
}
function startBackground(){
  if (!BACKGROUND_GIF) return;
  const bg = $("bg");
  bg.style.setProperty("--bg-fade", BACKGROUND_FADE_MS + "ms");
  bg.classList.add("on");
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
  a.volume = 0;                  // we control volume via GainNode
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

function routeTrack(track){
  if (!track) return;
  ensureAudioContext();
  // Disconnect previous source if any
  if (songSource) {
    try { songSource.disconnect(); } catch(e) {}
  }
  songSource = songContext.createMediaElementSource(track);
  songSource.connect(songGain);
  track.playbackRate = currentPlaybackRate;
}

/* When first track ends, start loop track */
if (songFirst && songLoop){
  songFirst.addEventListener("ended", () => {
    if (songStopped) return;
    songNow = songLoop;
    routeTrack(songLoop);
    songLoop.volume = 0; // gain handles volume
    songLoop.play().catch(() => {});
  });
}

function fadeSongIn(track, targetVolume = SONG_VOLUME){
  clearInterval(songFadeTimer);
  if (!songGain) { ensureAudioContext(); routeTrack(track); }
  if (reduced){ songGain.gain.value = targetVolume; return; }
  const t0 = performance.now();
  songFadeTimer = setInterval(() => {
    const p = Math.min(1, (performance.now() - t0) / SONG_FADE_MS);
    songGain.gain.value = targetVolume * p;
    if (p >= 1) clearInterval(songFadeTimer);
  }, 50);
}

function startSong(){
  if (songStopped) return;
  const track = songNow || songFirst || songLoop;
  if (!track) return;
  songNow = track;
  songWanted = true;
  routeTrack(track);
  track.play().then(() => fadeSongIn(track)).catch(() => {});
}

["pointerdown", "keydown"].forEach(type => {
  document.addEventListener(type, () => {
    if (songWanted && !songStopped && songNow && songNow.paused && !songNow.ended) startSong();
  });
});

/* Fade out and stop music */
function fadeSongOut(){
  songStopped = true;
  songWanted = false;
  clearInterval(songFadeTimer);
  if (!songGain) return;
  if (reduced){ songGain.gain.value = 0; return; }
  const v0 = songGain.gain.value;
  const t0 = performance.now();
  songFadeTimer = setInterval(() => {
    const p = Math.min(1, (performance.now() - t0) / SONG_END_FADE_MS);
    songGain.gain.value = v0 * (1 - p);
    if (p >= 1){ clearInterval(songFadeTimer); 
      if (songNow) { songNow.pause(); songNow.currentTime = 0; }
    }
  }, 50);
}

/* Cross-fade music to -1 semitone (slower + lower pitch) */
async function shiftMusicDown(){
  if (!songNow || !songGain) return;
  const track = songNow;
  // Fade out current
  await new Promise(resolve => {
    const v0 = songGain.gain.value;
    const t0 = performance.now();
    const fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / 800);
      songGain.gain.value = v0 * (1 - p);
      if (p >= 1){ clearInterval(fadeTimer); resolve(); }
    }, 50);
  });
  // Change playback rate (this restarts playback position in some browsers)
  currentPlaybackRate = SEMITONE_DOWN_RATE;
  track.playbackRate = currentPlaybackRate;
  // Fade back in
  await new Promise(resolve => {
    const t0 = performance.now();
    const fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / 1200);
      songGain.gain.value = SONG_VOLUME * p;
      if (p >= 1){ clearInterval(fadeTimer); resolve(); }
    }, 50);
  });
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

/* ---------- title card: CRYOGENIX with gradient ---------- */
async function playTitle(){
  if (!TITLE_TEXT) return;
  const el = $("title");
  el.textContent = TITLE_TEXT;
  $("introSr").textContent = TITLE_TEXT;

  if (reduced){
    el.style.opacity = 1;
    await pause(TITLE_HOLD_MS);
    el.style.opacity = 0;
    await pause(400);
  } else {
    // Fade in with scale + letter-spacing animation
    await el.animate(
      [{opacity:0, letterSpacing:"0.4em", filter:"blur(8px)", transform:"scale(1.1)"},
       {opacity:1, letterSpacing:"0.12em", filter:"blur(0px)",  transform:"scale(1)"}],
      {duration:TITLE_IN_MS, easing:"cubic-bezier(.2,.8,.2,1)", fill:"forwards"}).finished;
    await pause(TITLE_HOLD_MS);
    // Fade out
    await el.animate(
      [{opacity:1, letterSpacing:"0.12em", filter:"blur(0px)",  transform:"scale(1)"},
       {opacity:0, letterSpacing:"0.35em", filter:"blur(12px)", transform:"scale(0.95)"}],
      {duration:TITLE_OUT_MS, easing:"ease-in", fill:"forwards"}).finished;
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

    startBackground();
    startSong();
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

  if (!reduced) $("survey").style.animationDuration = SURVEY_FADE_MS + "ms";
  show("survey");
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

/* ---------- song preview (unchanged) ---------- */
let pvPlayer = null, pvHost = null, pvReadyFlag = false, pvWanted = null, pvOnError = null, pvLoading = null;
let previewActive = false, pvDuckTimer = null, pvFadeTimer = null;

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

function makePreviewPlayer(){
  if (pvPlayer || !(window.YT && YT.Player)) return;
  if (!pvHost){
    pvHost = document.createElement("div");
    pvHost.setAttribute("aria-hidden", "true");
    pvHost.style.cssText = "position:fixed;left:0;bottom:0;width:200px;height:200px;opacity:0;pointer-events:none;z-index:-1;overflow:hidden";
    document.body.appendChild(pvHost);
  }
  const holder = document.createElement("div");
  pvHost.appendChild(holder);
  pvPlayer = new YT.Player(holder, {
    width: "200", height: "200",
    playerVars: { autoplay: 1, controls: 0, playsinline: 1, rel: 0, disablekb: 1 },
    events: {
      onReady: ev => {
        pvReadyFlag = true;
        try { ev.target.setVolume(100); if (pvWanted) ev.target.loadVideoById(pvWanted); } catch (err) {}
      },
      onStateChange: ev => {
        if (ev.data === 1) duckSurveyMusic(true);
        else if (ev.data === 0 || ev.data === 2) duckSurveyMusic(false);
      },
      onError: () => { if (pvOnError) pvOnError(); }
    }
  });
}
function preparePreview(){ loadYT().then(makePreviewPlayer); }

function playPreview(id, onError){
  pvWanted = id; pvOnError = onError;
  clearInterval(pvFadeTimer);
  if (pvPlayer && pvReadyFlag){
    try { pvPlayer.setVolume(100); pvPlayer.loadVideoById(id); } catch (err) {}
    return;
  }
  if (pvPlayer) return;
  loadYT().then(() => {
    if (pvWanted !== id) return;
    if (!(window.YT && YT.Player)){ if (pvOnError) pvOnError(); return; }
    makePreviewPlayer();
  });
}

function stopPreview(){
  pvWanted = null; pvOnError = null;
  if (!pvPlayer && !previewActive) return;
  duckSurveyMusic(false);
  if (!pvPlayer || !pvReadyFlag) return;
  const p = pvPlayer;
  clearInterval(pvFadeTimer);
  if (reduced){ try { p.stopVideo(); } catch (err) {} return; }
  let v = 100;
  pvFadeTimer = setInterval(() => {
    v -= 10;
    try { p.setVolume(Math.max(0, v)); } catch (err) {}
    if (v <= 0){ clearInterval(pvFadeTimer); try { p.stopVideo(); } catch (err) {} }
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
    playPreview(item.id, () => {
      if (selectedSong !== item) return;
      selectedSong = null;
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

/* Types a transitional line between halves */
async function typeTransitionLine(text, perChar){
  const el = $("prompt");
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
  // Hold briefly
  await sleep(1500);
  // Fade out
  await fadeOut(el, 800);
  el.hidden = true;
  el.innerHTML = "";
}

async function askQuestion(){
  const q = QUESTIONS[idx];
  busy = true;

  $("replyStage").hidden = true;
  $("qstage").hidden = false;
  $("inputs").hidden = true;
  $("hint").textContent = "";
  $("progress").textContent = (idx + 1) + " / " + QUESTIONS.length;
  buildAnswer(q);
  $("go").textContent = q.type === "song" ? "Confirm" : "Enter";

  await typeInto($("prompt"), q.prompt, PROMPT_TYPE_MS);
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
  $("hint").textContent = "";

  await fadeOut($("qstage"), 500);

  const reply = $("reply");
  $("replyStage").hidden = false;
  let dots = 0;
  reply.textContent = "";
  const dotTimer = setInterval(() => { dots = (dots + 1) % 4; reply.textContent = ".".repeat(dots); }, 300);

  const line = await getCompliment(a.summary);

  clearInterval(dotTimer);
  await typeInto(reply, line, REPLY_TYPE_MS);
  await sleep(REPLY_HOLD_MS);
  await fadeOut(reply, 500);
  reply.hidden = false;
  $("replyStage").hidden = true;

  await sleep(NEXT_PAUSE_MS);
  idx++;

  // Check if we just finished the song question (index 3) — transition to second half
  if (idx === 4 && !inSecondHalf){
    inSecondHalf = true;
    // Fade out music
    await fadeSongOut();
    // Type transition line
    await typeTransitionLine("You are now entering the second half of the survey.", PROMPT_TYPE_MS);
    // Shift music down -1 semitone and fade back in
    await shiftMusicDown();
  }

  if (idx >= QUESTIONS.length) finish(); else askQuestion();
}

async function getCompliment(text){
  if (!WORKER_URL){
    await sleep(900);
    return PLACEHOLDER_COMPLIMENTS[Math.floor(Math.random() * PLACEHOLDER_COMPLIMENTS.length)];
  }
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer: text, site: SITE }),
      signal: ctrl.signal
    });
    if (!r.ok) throw new Error("bad response");
    const j = await r.json();
    return oneWord(j.compliment);
  } catch {
    return FALLBACK;
  } finally {
    clearTimeout(timeout);
  }
}

/* ---------- 4. finish ---------- */
const END_LINES = ["Sensational.", "We are satisfied with your answers.", "Thank you for completing the survey."];
const END_LINE_HOLD_MS = 2200;
const END_LINE_FADE_MS = 900;
const END_SAVE_WAIT_MS = 10000;

async function playEnd(){
  const end = $("endText");
  for (const line of END_LINES){
    end.textContent = line;
    if (reduced){
      end.style.opacity = 1;
      await sleep(END_LINE_HOLD_MS);
      end.style.opacity = 0;
      await sleep(300);
    } else {
      await end.animate([{opacity:0, transform:"scale(.96)"},{opacity:1, transform:"scale(1)"}],
        {duration:END_LINE_FADE_MS, easing:"ease", fill:"forwards"}).finished;
      await sleep(END_LINE_HOLD_MS);
      await end.animate([{opacity:1},{opacity:0}],
        {duration:END_LINE_FADE_MS, easing:"ease", fill:"forwards"}).finished;
      await sleep(250);
    }
  }
}

function closeTab(){
  try { window.close(); } catch {}
  setTimeout(() => { location.replace("about:blank"); }, 400);
}

async function saveSubmission(){
  const prompts = {};
  QUESTIONS.forEach(q => { if (q.type !== "ratings") prompts[q.id] = q.prompt; });
  const payload = { site: SITE, submittedAt: new Date().toISOString(), answers, prompts };
  if (!SUBMIT_URL){
    console.info("Survey finished (not sent anywhere, SUBMIT_URL is blank):", payload);
    return { ok: true };
  }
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
    if (res.ok && body.ok) return { ok: true, text: "saved: " + body.path };
    return { ok: false, text: "NOT saved (" + res.status + "): " + (body.error || "no details") + (body.github ? " [github " + body.github + "]" : "") };
  } catch (err) {
    console.warn("Could not reach the Worker.", err);
    return { ok: false, text: "NOT saved: could not reach the Worker (" + (err && err.message) + ")" };
  } finally {
    clearTimeout(timer);
  }
}

async function finish(){
  fadeSongOut();
  show("end");
  const saving = saveSubmission();
  await playEnd();
  const result = await saving;

  if (SHOW_SAVE_STATUS && !result.ok){
    const end = $("endText");
    end.style.opacity = 1;
    end.textContent = "";
    const status = document.createElement("p");
    status.className = "dim";
    status.textContent = result.text;
    end.parentNode.appendChild(status);
    return;
  }
  closeTab();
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

/* Auralis — lecteur de musique local
   Vanilla JS · Web Audio EQ · IndexedDB library · PWA */

(() => {
  'use strict';

  /* ---------------------------------------------------------------- utils */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (str = '') => String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const APP_VERSION = 'v18';

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  function fmtTotal(sec) {
    sec = Math.round(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    if (h) return h + ' h ' + String(m).padStart(2, '0');
    if (m) return m + ' min';
    return sec ? sec + ' s' : '0 min';
  }
  const plural = (n, s, p) => n + ' ' + (n > 1 ? (p || s + 's') : s);

  const PALETTES = [
    ['#7c3aed', '#06b6d4'], ['#db2777', '#f59e0b'], ['#059669', '#22d3ee'],
    ['#4338ca', '#a855f7'], ['#e11d48', '#8b5cf6'], ['#0d9488', '#84cc16'],
    ['#ea580c', '#facc15'], ['#2563eb', '#ec4899'], ['#9333ea', '#f43f5e'],
    ['#0891b2', '#4f46e5'], ['#65a30d', '#0ea5e9'], ['#c026d3', '#fb7185']
  ];
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  function paletteFor(key) { return PALETTES[hash(String(key)) % PALETTES.length]; }
  function initials(track) {
    const words = String(track.title || '?').replace(/[()[\]{}]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '♪';
    return (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase();
  }

  const ICONS = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.35-7-9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7 3.5C19 15.65 12 20 12 20Z"/></svg>',
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13L19 12z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L20 8l-4-4L4 16z"/><path d="m14 6 4 4"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
    importIcon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 15v4h14v-4"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.5c4 0 7 10 11 10H21"/><path d="m18 14 3 3-3 3"/><path d="M3 17h3.5c1.5 0 2.8-1.4 4-3.2"/><path d="M14.5 10.2C15.7 8.4 17 7 18.5 7H21"/><path d="m18 4 3 3-3 3"/></svg>',
    queue: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12M4 12h12M4 18h8"/><path d="M19 8v9a2 2 0 1 1-2-2"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.5-1.5"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg>',
    yt: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="m10 9.5 5 2.5-5 2.5z"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>',
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 11h18"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14"/><path d="M19 5 9 12l10 7z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14"/><path d="M5 5l10 7-10 7z"/></svg>'
  };

  /* -------------------------------------------------------------- helpers UI */
  function paintCover(el, track) {
    if (!el) return;
    if (!track) {
      el.style.setProperty('--c1', '#2a2356');
      el.style.setProperty('--c2', '#12112a');
      el.innerHTML = '';
      return;
    }
    const [c1, c2] = paletteFor(track.id + track.title);
    el.style.setProperty('--c1', c1);
    el.style.setProperty('--c2', c2);
    el.innerHTML = '<span class="cover-letter">' + esc(initials(track)) + '</span>';
  }
  function coverHTML(track, cls = '') {
    const [c1, c2] = paletteFor(track.id + track.title);
    return '<div class="cover ' + cls + '" style="--c1:' + c1 + ';--c2:' + c2 + '"><span class="cover-letter">' + esc(initials(track)) + '</span></div>';
  }

  /* ------------------------------------------------------------------ state */
  const defaultSettings = {
    playlists: [], favorites: [], recent: [], playCounts: {}, online: [],
    accent: 'violet', shuffle: false, repeat: 'off',
    volume: 0.9, muted: false, speed: 1, sort: 'added',
    bridgeUrl: 'http://127.0.0.1:8790',
    enhance: true,
    eq: { enabled: true, preset: 'flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
  };

  const state = {
    tracks: [],
    playlists: defaultSettings.playlists,
    favorites: defaultSettings.favorites,
    recent: defaultSettings.recent,
    playCounts: defaultSettings.playCounts,
    online: [],
    queue: [],
    queueIndex: -1,
    currentId: null,
    playing: false,
    shuffle: defaultSettings.shuffle,
    repeat: defaultSettings.repeat,
    view: 'home',
    playlistId: null,
    query: '',
    sort: defaultSettings.sort,
    filter: 'all',
    accent: defaultSettings.accent,
    enhance: defaultSettings.enhance,
    eq: { ...defaultSettings.eq, gains: [...defaultSettings.eq.gains] },
    volume: defaultSettings.volume,
    muted: defaultSettings.muted,
    speed: defaultSettings.speed,
    sleepEnd: null,
    npTab: 'queue',
    menuTrackId: null,
    onlineActive: false,
    onlinePlaying: false,
    onlineMode: null,
    onlineItem: null,
    onlineQueue: [],
    onlineIndex: -1,
    onlineQuery: '',
    ytKey: '',
    ytResults: [],
    ytLastQuery: '',
    ytAutoQuery: '',
    ytAutoTried: false,
    searchYt: [],
    searchYtQuery: '',
    searchYtPending: '',
    searchYtLoading: false,
    bridgeUrl: defaultSettings.bridgeUrl,
    bridge: { ok: null },
    dlJobs: {}
  };

  const ACCENTS = {
    violet: ['#8b5cf6', '#22d3ee'], rose: ['#f43f5e', '#fb923c'],
    emerald: ['#10b981', '#34d399'], ocean: ['#3b82f6', '#06b6d4'],
    amber: ['#f59e0b', '#fbbf24'], magenta: ['#d946ef', '#f472b6']
  };

  const SETTINGS_KEY = 'auralis:settings:v1';

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        playlists: state.playlists, favorites: state.favorites, recent: state.recent,
        playCounts: state.playCounts, online: state.online, accent: state.accent, shuffle: state.shuffle,
        repeat: state.repeat, volume: state.volume, muted: state.muted,
        speed: state.speed, sort: state.sort, eq: state.eq, ytKey: state.ytKey,
        ytLastQuery: state.ytLastQuery, bridgeUrl: state.bridgeUrl, enhance: state.enhance
      }));
    } catch (e) { /* quota */ }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (Array.isArray(s.playlists)) state.playlists = s.playlists;
      if (Array.isArray(s.favorites)) state.favorites = s.favorites;
      if (Array.isArray(s.recent)) state.recent = s.recent;
      if (s.playCounts && typeof s.playCounts === 'object') state.playCounts = s.playCounts;
      if (Array.isArray(s.online)) state.online = s.online.filter(it => it && it.key && (it.source === 'youtube' || it.source === 'spotify'));
      if (s.accent && ACCENTS[s.accent]) state.accent = s.accent;
      if (typeof s.shuffle === 'boolean') state.shuffle = s.shuffle;
      if (['off', 'all', 'one'].includes(s.repeat)) state.repeat = s.repeat;
      if (typeof s.volume === 'number') state.volume = clamp(s.volume, 0, 1);
      if (typeof s.muted === 'boolean') state.muted = s.muted;
      if (typeof s.speed === 'number') state.speed = s.speed;
      if (typeof s.sort === 'string') state.sort = s.sort;
      if (typeof s.ytKey === 'string') state.ytKey = s.ytKey;
      if (typeof s.ytLastQuery === 'string') state.ytLastQuery = s.ytLastQuery;
      if (typeof s.bridgeUrl === 'string' && /^https?:\/\//.test(s.bridgeUrl)) state.bridgeUrl = s.bridgeUrl.replace(/\/+$/, '');
      if (typeof s.enhance === 'boolean') state.enhance = s.enhance;
      if (s.eq && Array.isArray(s.eq.gains) && s.eq.gains.length === 10) {
        state.eq.gains = s.eq.gains.map(g => clamp(Number(g) || 0, -12, 12));
        state.eq.enabled = s.eq.enabled !== false;
        if (typeof s.eq.preset === 'string') state.eq.preset = s.eq.preset;
      }
    } catch (e) { /* ignore corrupt settings */ }
  }

  /* ------------------------------------------------------------------ IDB */
  const DB_NAME = 'auralis-library';
  const DB_STORE = 'tracks';
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB indisponible'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbPut(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbDelete(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /* ---------------------------------------------------------------- audio */
  const audio = $('#audio');
  const audioEl = audio;
  let actx = null, sourceNode = null, preamp = null, limiter = null, analyser = null, eqFilters = [], enhNodes = [];
  const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  // Auto Enhance: gentle cleanup curve (rumble cut, mud cut, presence + air) applied before EQ.
  const ENHANCE_BANDS = [
    { type: 'highpass', freq: 40, q: 0.7, gain: 0 },
    { type: 'peaking', freq: 250, q: 1.0, gain: -1.2 },
    { type: 'peaking', freq: 2500, q: 0.9, gain: 2.5 },
    { type: 'peaking', freq: 7000, q: 1.4, gain: -1.0 },
    { type: 'highshelf', freq: 11000, q: 0.7, gain: 1.8 }
  ];
  const EQ_PRESETS = {
    flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: [7, 6, 5, 3, 1, 0, -1, -1, 0, 0],
    vocal: [-3, -2, 0, 2, 4, 5, 4, 2, 0, -1],
    rock: [4, 3, 1, -1, -2, -1, 1, 3, 4, 4],
    pop: [-1, 1, 3, 4, 2, 0, -1, -1, 0, 1],
    electro: [6, 5, 2, 0, -1, 1, 2, 4, 5, 6],
    jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3]
  };

  function initAudioGraph() {
    if (actx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try { actx = new Ctx({ latencyHint: 'playback' }); }
    catch (e) { actx = new Ctx(); }
    if ('preservesPitch' in audioEl) audioEl.preservesPitch = true;
    sourceNode = actx.createMediaElementSource(audioEl);
    preamp = actx.createGain();
    preamp.gain.value = 0.9;
    eqFilters = EQ_FREQS.map((freq, i) => {
      const f = actx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.05;
      f.gain.value = state.eq.enabled ? state.eq.gains[i] : 0;
      return f;
    });
    // Transparent limiter: keeps boosted EQ from clipping, no audible colouring.
    limiter = actx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 4;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.22;
    analyser = actx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;

    enhNodes = ENHANCE_BANDS.map(cfg => {
      const f = actx.createBiquadFilter();
      f.type = cfg.type;
      f.frequency.value = cfg.freq;
      if (cfg.type === 'peaking') f.Q.value = cfg.q;
      f.gain.value = 0;
      return f;
    });

    let node = sourceNode;
    node.connect(preamp); node = preamp;
    for (const n of enhNodes) { node.connect(n); node = n; }
    for (const f of eqFilters) { node.connect(f); node = f; }
    node.connect(limiter);
    limiter.connect(analyser);
    analyser.connect(actx.destination);
    applyEnhance();
  }

  function applyEnhance() {
    const on = state.enhance !== false;
    if (actx && enhNodes.length) {
      ENHANCE_BANDS.forEach((cfg, i) => {
        const n = enhNodes[i];
        if (cfg.type === 'highpass') n.frequency.value = on ? cfg.freq : 10;
        else n.gain.value = on ? cfg.gain : 0;
      });
      updatePreamp();
    }
    ['#enhanceToggle', '#enhanceChip'].forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.classList.toggle('on', on);
      el.textContent = on ? 'Auto activé' : 'Auto désactivé';
    });
  }

  function updatePreamp() {
    if (!preamp || !actx) return;
    const eqBoost = state.eq.enabled ? Math.max(0, ...state.eq.gains) : 0;
    const enhBoost = state.enhance !== false ? 2.5 : 0;
    const headroomDb = Math.min(6, (eqBoost + enhBoost) * 0.4);
    preamp.gain.value = Math.pow(10, -headroomDb / 20) * 0.9;
  }

  function applyEQ() {
    const on = state.eq.enabled;
    if (actx) {
      eqFilters.forEach((f, i) => { f.gain.value = on ? state.eq.gains[i] : 0; });
      updatePreamp();
    }
    $('#eqToggle').classList.toggle('on', on);
    $('#eqToggle').textContent = on ? 'Activé' : 'Désactivé';
  }

  function applyVolume() {
    audioEl.volume = state.muted ? 0 : state.volume;
    if (ytPlayer && typeof ytPlayer.setVolume === 'function') {
      try { ytPlayer.setVolume(Math.round((state.muted ? 0 : state.volume) * 100)); } catch (e) { /* ignore */ }
    }
    const vol = $('#volume');
    vol.value = state.volume;
    setRangeFill(vol, state.volume * 100);
    document.body.classList.toggle('is-muted', state.muted);
  }

  function setRangeFill(el, percent) {
    if (el) el.style.setProperty('--p', clamp(percent, 0, 100) + '%');
  }

  /* ------------------------------------------------------------ library data */
  const trackById = id => state.tracks.find(t => t.id === id);
  const isFav = id => state.favorites.includes(id);
  function urlFor(track) {
    if (!track._url) track._url = URL.createObjectURL(track.blob);
    return track._url;
  }
  function cleanupTrack(track) {
    if (track && track._url) { URL.revokeObjectURL(track._url); track._url = null; }
  }

  function getViewTracks() {
    if (state.view === 'favorites') return state.tracks.filter(t => isFav(t.id));
    if (state.view === 'playlist' && state.playlistId) {
      const pl = state.playlists.find(p => p.id === state.playlistId);
      if (!pl) return [];
      return pl.trackIds.map(trackById).filter(Boolean);
    }
    if (state.view === 'search') return searchTracks(state.query);
    return libraryTracks();
  }

  function libraryTracks() {
    let list = [...state.tracks];
    if (state.filter === 'favorites') list = list.filter(t => isFav(t.id));
    if (state.filter === 'recent') {
      const order = new Map(state.recent.map((id, i) => [id, i]));
      list = list.filter(t => order.has(t.id)).sort((a, b) => order.get(a.id) - order.get(b.id));
      return list;
    }
    const by = {
      added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
      title: (a, b) => a.title.localeCompare(b.title, 'fr'),
      artist: (a, b) => a.artist.localeCompare(b.artist, 'fr') || a.title.localeCompare(b.title, 'fr'),
      duration: (a, b) => (b.duration || 0) - (a.duration || 0)
    };
    return list.sort(by[state.sort] || by.added);
  }

  function searchTracks(q) {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return state.tracks.filter(t =>
      (t.title || '').toLowerCase().includes(s) ||
      (t.artist || '').toLowerCase().includes(s) ||
      (t.album || '').toLowerCase().includes(s) ||
      (t.fileName || '').toLowerCase().includes(s)
    ).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  }

  /* ------------------------------------------------------------- track render */
  function trackListHTML(tracks) {
    if (!tracks.length) return '';
    const head = '<div class="track-head">' +
      '<span>#</span><span></span><span>Titre</span><span>Album</span><span>Durée</span><span></span>' +
      '</div>';
    const rows = tracks.map((t, i) => {
      const fav = isFav(t.id);
      const on = state.currentId === t.id;
      return '<div class="track' + (on ? ' on' : '') + '" data-id="' + t.id + '" role="button" tabindex="0" aria-label="Lire ' + esc(t.title) + '">' +
        '<div class="track-idx"><span>' + (i + 1) + '</span><div class="eq-i" aria-hidden="true"><i></i><i></i><i></i></div></div>' +
        coverHTML(t) +
        '<div class="track-meta"><div class="track-name">' + esc(t.title) + '</div><div class="track-artist">' + esc(t.artist) + '</div></div>' +
        '<div class="track-album">' + esc(t.album || '—') + '</div>' +
        '<div class="track-dur">' + (t.duration ? fmtTime(t.duration) : '—') + '</div>' +
        '<div class="track-actions">' +
        '<button class="icon-btn heart-btn' + (fav ? ' on' : '') + '" data-action="favorite" data-id="' + t.id + '" aria-label="' + (fav ? 'Retirer des favoris' : 'Ajouter aux favoris') + '">' + ICONS.heart + '</button>' +
        '<button class="icon-btn" data-action="track-menu" data-id="' + t.id + '" aria-label="Options">' + ICONS.dots + '</button>' +
        '</div></div>';
    }).join('');
    return '<div class="track-list">' + head + rows + '</div>';
  }

  function cardHTML(t) {
    return '<div class="card" data-action="play-card" data-id="' + t.id + '" role="button" tabindex="0">' +
      coverHTML(t) +
      '<div class="card-play" aria-hidden="true">' + ICONS.play + '</div>' +
      '<div><div class="card-title">' + esc(t.title) + '</div><div class="card-sub">' + esc(t.artist) + '</div></div>' +
      '</div>';
  }

  function playlistCardHTML(pl) {
    const tracks = pl.trackIds.map(trackById).filter(Boolean);
    const [c1, c2] = pl.color || paletteFor(pl.id);
    return '<div class="pl-card" data-action="open-playlist" data-id="' + pl.id + '" role="button" tabindex="0">' +
      '<div class="pl-cover" style="--c1:' + c1 + ';--c2:' + c2 + '">' + ICONS.music + '</div>' +
      '<div class="pl-name">' + esc(pl.name) + '</div>' +
      '<div class="pl-sub">' + plural(tracks.length, 'titre') + '</div>' +
      '<button class="pl-play" data-action="play-playlist" data-id="' + pl.id + '" aria-label="Lire la playlist">' + ICONS.play + '</button>' +
      '</div>';
  }

  /* --------------------------------------------------------------- views */
  function greeting() {
    const h = new Date().getHours();
    if (h < 6) return 'Bonne nuit';
    if (h < 12) return 'Bonjour';
    if (h < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }

  function renderHome() {
    const total = state.tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
    const artists = new Set(state.tracks.map(t => t.artist)).size;
    const recent = state.recent.map(trackById).filter(Boolean).slice(0, 8);
    const top = [...state.tracks].filter(t => (state.playCounts[t.id] || 0) > 0)
      .sort((a, b) => (state.playCounts[b.id] || 0) - (state.playCounts[a.id] || 0)).slice(0, 8);
    const recents = recent.length ? recent : [...state.tracks].slice(0, 8);

    let html = '<div class="hero">' +
      '<span class="hero-kicker">' + greeting() + '</span>' +
      '<h1>Ta musique, <em>réinventée</em>.</h1>' +
      '<p>Ta bibliothèque locale, un égaliseur 10 bandes, des playlists et une file d\'attente. Sans compte, sans nuage, sans compromis.</p>' +
      '<div class="hero-actions">' +
      (state.tracks.length
        ? '<button class="btn btn-primary" data-action="shuffle-all">' + ICONS.shuffle + '<span>Lancer le mix</span></button>'
        : '<button class="btn btn-primary" data-action="import">' + ICONS.importIcon + '<span>Importer ma musique</span></button>') +
      '<button class="btn btn-ghost" data-action="import">' + ICONS.importIcon + '<span>Ajouter des titres</span></button>' +
      '<button class="btn btn-ghost" data-action="scan-folder">' + ICONS.folder + '<span>Scanner ma musique</span></button>' +
      '</div>' +
      '<div class="hero-stats">' +
      '<div class="hero-stat"><b>' + state.tracks.length + '</b><span>titres</span></div>' +
      '<div class="hero-stat"><b>' + artists + '</b><span>artistes</span></div>' +
      '<div class="hero-stat"><b>' + state.playlists.length + '</b><span>playlists</span></div>' +
      '<div class="hero-stat"><b>' + state.favorites.length + '</b><span>favoris</span></div>' +
      '<div class="hero-stat"><b>' + fmtTotal(total) + '</b><span>de musique</span></div>' +
      '</div></div>';

    if (!state.tracks.length) {
      html += emptyHTML('music', 'Votre bibliothèque est vide',
        'Importez vos fichiers audio depuis votre téléphone. Ils restent sur votre appareil, rien n\'est envoyé en ligne.',
        '<button class="btn btn-primary" data-action="import">' + ICONS.importIcon + '<span>Choisir des fichiers</span></button>' +
        '<button class="btn btn-ghost" data-action="scan-folder">' + ICONS.folder + '<span>Scanner le dossier Musique</span></button>' +
        '<p class="tool-note" style="margin-top:14px">Ou glissez-déposez vos fichiers ici.</p>');
      return html;
    }

    if (recents.length) {
      html += '<div class="section"><div class="section-head"><div><h2>Reprendre l\'écoute</h2><p>Là où vous vous êtes arrêté</p></div>' +
        '<button class="section-link" data-action="shuffle-all">Tout mélanger</button></div>' +
        '<div class="card-grid">' + recents.map(cardHTML).join('') + '</div></div>';
    }
    if (top.length) {
      html += '<div class="section"><div class="section-head"><div><h2>Les plus écoutés</h2><p>Vos titres favoris du moment</p></div></div>' +
        '<div class="card-grid">' + top.map(cardHTML).join('') + '</div></div>';
    }
    if (state.playlists.length) {
      html += '<div class="section"><div class="section-head"><div><h2>Vos playlists</h2><p>Des ambiances sur mesure</p></div>' +
        '<button class="section-link" data-action="new-playlist">Nouvelle playlist</button></div>' +
        '<div class="pl-grid">' + state.playlists.slice(0, 4).map(playlistCardHTML).join('') + '</div></div>';
    }
    return html;
  }

  function renderLibrary() {
    const tracks = libraryTracks();
    const chips = '<div class="chips">' +
      chip('all', 'Tous', state.filter === 'all') +
      chip('favorites', 'Favoris', state.filter === 'favorites') +
      chip('recent', 'Récents', state.filter === 'recent') +
      '<button class="chip" data-action="import">' + ICONS.plus + 'Importer</button>' +
      '<button class="chip" data-action="scan-folder">' + ICONS.folder + 'Scanner un dossier</button>' +
      '</div>';
    const select = '<select class="select" id="sortSelect" aria-label="Trier">' +
      '<option value="added"' + (state.sort === 'added' ? ' selected' : '') + '>Récemment ajoutés</option>' +
      '<option value="title"' + (state.sort === 'title' ? ' selected' : '') + '>Titre A–Z</option>' +
      '<option value="artist"' + (state.sort === 'artist' ? ' selected' : '') + '>Artiste A–Z</option>' +
      '<option value="duration"' + (state.sort === 'duration' ? ' selected' : '') + '>Durée</option>' +
      '</select>';
    let html = '<div class="section-head" style="margin-bottom:14px"><div><h1 style="font-size:28px;margin:0">Bibliothèque</h1>' +
      '<p style="margin:4px 0 0;color:var(--muted-2);font-size:13px">' + plural(tracks.length, 'titre') + ' · ' +
      fmtTotal(tracks.reduce((s, t) => s + (t.duration || 0), 0)) + '</p></div></div>';
    html += chips;
    if (!tracks.length) {
      html += state.tracks.length
        ? emptyHTML('heart', 'Aucun titre ici', 'Cette vue est vide pour le moment.')
        : emptyHTML('music', 'Aucun titre importé', 'Ajoutez vos fichiers audio pour commencer.',
          '<button class="btn btn-primary" data-action="import">' + ICONS.importIcon + '<span>Importer</span></button>');
      return html;
    }
    html += '<div class="toolbar"><div class="toolbar-left"><span class="count">' + plural(tracks.length, 'titre') + '</span></div>' +
      '<div class="toolbar-left">' + select + '</div></div>';
    html += trackListHTML(tracks);
    return html;
  }

  function renderFavorites() {
    const tracks = state.tracks.filter(t => isFav(t.id));
    let html = '<div class="section-head" style="margin-bottom:16px"><div><h1 style="font-size:28px;margin:0">Favoris</h1>' +
      '<p style="margin:4px 0 0;color:var(--muted-2);font-size:13px">' + plural(tracks.length, 'titre') + ' aimé' + (tracks.length > 1 ? 's' : '') + '</p></div>' +
      (tracks.length ? '<button class="btn btn-ghost" data-action="shuffle-all">' + ICONS.shuffle + '<span>Tout mélanger</span></button>' : '') +
      '</div>';
    if (!tracks.length) {
      html += emptyHTML('heart', 'Aucun favori pour l\'instant', 'Touchez le cœur d\'un titre pour le retrouver ici.');
      return html;
    }
    html += trackListHTML(tracks);
    return html;
  }

  function renderPlaylists() {
    let html = '<div class="section-head" style="margin-bottom:16px"><div><h1 style="font-size:28px;margin:0">Playlists</h1>' +
      '<p style="margin:4px 0 0;color:var(--muted-2);font-size:13px">' + plural(state.playlists.length, 'playlist') + '</p></div>' +
      '<button class="btn btn-primary" data-action="new-playlist">' + ICONS.plus + '<span>Nouvelle playlist</span></button></div>';
    if (!state.playlists.length) {
      html += emptyHTML('playlist', 'Créez votre première playlist', 'Regroupez vos titres par ambiance, par humeur ou par projet.',
        '<button class="btn btn-primary" data-action="new-playlist">' + ICONS.plus + '<span>Créer une playlist</span></button>');
      return html;
    }
    html += '<div class="pl-grid">' + state.playlists.map(playlistCardHTML).join('') +
      '<button class="pl-card" data-action="new-playlist" style="display:grid;place-items:center;min-height:200px;border:1px dashed var(--line-strong);color:var(--muted)">' +
      '<div style="text-align:center"><div style="font-size:30px;line-height:1">+</div><div style="font-size:13px;margin-top:8px">Nouvelle playlist</div></div></button>' +
      '</div>';
    return html;
  }

  function renderPlaylist() {
    const pl = state.playlists.find(p => p.id === state.playlistId);
    if (!pl) return emptyHTML('playlist', 'Playlist introuvable', 'Elle a peut-être été supprimée.');
    const tracks = pl.trackIds.map(trackById).filter(Boolean);
    const [c1, c2] = pl.color || paletteFor(pl.id);
    let html = '<div class="detail-head">' +
      '<div class="detail-cover" style="background:linear-gradient(135deg,' + c1 + ',' + c2 + ');display:grid;place-items:center;position:relative;overflow:hidden">' +
      '<svg viewBox="0 0 24 24" style="width:40%;height:40%;opacity:.9" aria-hidden="true"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg></div>' +
      '<div class="detail-info"><span class="kicker">Playlist</span><h1>' + esc(pl.name) + '</h1>' +
      '<div class="meta">' + plural(tracks.length, 'titre') + ' · ' + fmtTotal(tracks.reduce((s, t) => s + (t.duration || 0), 0)) + '</div>' +
      '<div class="detail-actions">' +
      (tracks.length ? '<button class="btn btn-primary" data-action="play-playlist" data-id="' + pl.id + '">' + ICONS.play + '<span>Lecture</span></button>' +
        '<button class="btn btn-ghost" data-action="shuffle-playlist" data-id="' + pl.id + '">' + ICONS.shuffle + '<span>Aléatoire</span></button>' : '') +
      '<button class="btn btn-ghost" data-action="rename-playlist" data-id="' + pl.id + '">' + ICONS.pencil + '<span>Renommer</span></button>' +
      '<button class="btn btn-danger" data-action="delete-playlist" data-id="' + pl.id + '">' + ICONS.trash + '<span>Supprimer</span></button>' +
      '</div></div></div>';
    if (!tracks.length) {
      html += emptyHTML('music', 'Playlist vide', 'Ajoutez des titres depuis la bibliothèque via le menu de chaque titre.');
    } else {
      html += trackListHTML(tracks);
    }
    return html;
  }

  function renderSearch() {
    const q = state.query.trim();
    const det = detectOnline(q);
    if (det) {
      return '<div class="section-head" style="margin-bottom:16px"><div><h1 style="font-size:26px;margin:0">Lien détecté</h1>' +
        '<p style="margin:4px 0 0;color:var(--muted-2);font-size:13px">' + (det.source === 'youtube' ? 'YouTube · audio seul' : 'Spotify · lecteur officiel') + '</p></div></div>' +
        '<div class="online-box"><p class="tool-note" style="margin:0 0 14px;word-break:break-all">' + esc(q) + '</p>' +
        '<button class="btn btn-primary" data-action="online-play-link" data-url="' + esc(q) + '">' + ICONS.play + '<span>Écouter ce lien</span></button></div>';
    }
    const tracks = searchTracks(q);
    const artistsMap = new Map();
    state.tracks.forEach(t => {
      if (t.artist.toLowerCase().includes(q.toLowerCase())) {
        artistsMap.set(t.artist, (artistsMap.get(t.artist) || 0) + 1);
      }
    });
    const pls = state.playlists.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
    let html = '<div class="section-head" style="margin-bottom:6px"><div><h1 style="font-size:26px;margin:0">Résultats</h1>' +
      '<p style="margin:4px 0 0;color:var(--muted-2);font-size:13px">pour « ' + esc(q) + ' »</p></div></div>' +
      '<div class="dl-panel" id="dlPanel" hidden></div>';
    if (!tracks.length && !artistsMap.size && !pls.length) {
      html += emptyHTML('music', 'Aucun résultat local', 'Essayez un autre titre, artiste ou playlist — ou cherchez sur YouTube ci-dessous.');
    }
    if (artistsMap.size) {
      html += '<div class="results-label">Artistes</div><div class="artist-grid">' +
        [...artistsMap.entries()].map(([artist, count], i) => {
          const [c1, c2] = paletteFor(artist);
          return '<button class="artist-card" data-action="play-artist" data-artist="' + esc(artist) + '">' +
            '<span class="artist-avatar" style="--acc:' + c1 + ';background:linear-gradient(135deg,' + c1 + ',' + c2 + ')">' + esc(artist[0] || '?') + '</span>' +
            '<b>' + esc(artist) + '</b><span>' + plural(count, 'titre') + '</span></button>';
        }).join('') + '</div>';
    }
    if (tracks.length) {
      html += '<div class="results-label">Titres</div>' + trackListHTML(tracks);
    }
    if (pls.length) {
      html += '<div class="results-label">Playlists</div><div class="pl-grid">' + pls.map(playlistCardHTML).join('') + '</div>';
    }
    const ytReady = (state.bridge && state.bridge.ok === true) || !!state.ytKey;
    const ytPending = state.searchYtLoading && state.searchYtPending === q;
    const ytDone = state.searchYtQuery === q;
    if (ytReady && (ytPending || ytDone)) {
      const ytToolbar = (ytDone && state.searchYt.length && !ytPending)
        ? '<div class="toolbar-left"><button class="btn btn-ghost" data-action="search-yt-download-all">' + ICONS.download + '<span>Tout télécharger</span></button></div>'
        : '';
      html += '<div class="section-head" style="margin:22px 0 12px"><div><h2 style="margin:0;font-size:19px;font-weight:600">YouTube</h2>' +
        '<p style="margin:2px 0 0;font-size:12.5px;color:var(--muted-2)">' +
        (ytPending ? 'Recherche sur YouTube…' : plural(state.searchYt.length, 'résultat') + ' YouTube pour « ' + esc(q) + ' »') +
        '</p></div>' + ytToolbar + '</div>';
      if (ytDone && state.searchYt.length) {
        html += '<div class="yt-grid">' + state.searchYt.map(ytCardHTML).join('') + '</div>';
      } else if (ytDone && !ytPending && !state.searchYt.length) {
        html += '<p class="tool-note">Aucun résultat YouTube pour cette recherche.</p>';
      }
    }
    return html;
  }

  function savedItemHTML(it) {
    const isYT = it.source === 'youtube';
    return '<div class="saved-item' + (isYT ? ' has-dl' : '') + '" data-action="online-open" data-key="' + esc(it.key) + '" role="button" tabindex="0">' +
      '<div class="saved-ico ' + (isYT ? 'yt' : 'sp') + '">' + (isYT ? ICONS.yt : ICONS.music) + '</div>' +
      '<div style="min-width:0"><div class="saved-name">' + esc(it.title || (isYT ? 'Vidéo YouTube' : 'Spotify')) + '</div>' +
      '<div class="saved-sub">' + esc(it.artist || (isYT ? 'YouTube' : 'Spotify')) + '</div></div>' +
      '<span class="badge ' + (isYT ? 'yt' : 'sp') + '">' + (isYT ? 'YouTube' : 'Spotify') + '</span>' +
      (isYT ? '<button class="icon-btn small" data-action="saved-download" data-key="' + esc(it.key) + '" aria-label="Télécharger pour hors-ligne" title="Télécharger hors-ligne">' + ICONS.download + '</button>' : '') +
      '<button class="icon-btn small" data-action="online-delete" data-key="' + esc(it.key) + '" aria-label="Retirer de la sélection">' + ICONS.close + '</button>' +
      '</div>';
  }

  function ytCardHTML(it) {
    return '<div class="yt-card" data-action="yt-play" data-id="' + esc(it.videoId) + '" role="button" tabindex="0">' +
      '<span class="yt-thumb"><img src="' + esc(it.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer"/>' +
      '<span class="yt-play" aria-hidden="true">' + ICONS.play + '</span>' +
      '<button class="icon-btn yt-save-btn" data-action="yt-save" data-id="' + esc(it.videoId) + '" aria-label="Enregistrer dans ma sélection" title="Enregistrer">' + ICONS.bookmark + '</button>' +
      '<button class="icon-btn yt-dl-btn" data-action="yt-download" data-id="' + esc(it.videoId) + '" aria-label="Télécharger pour hors-ligne" title="Télécharger hors-ligne">' + ICONS.download + '</button>' +
      '</span>' +
      '<span class="yt-title">' + esc(it.title) + '</span>' +
      '<span class="yt-channel">' + esc(it.artist) + '</span>' +
      '</div>';
  }

  function bridgeStatusHTML() {
    const b = state.bridge;
    let cls = '', txt = 'Pont local : vérification…';
    if (b && b.ok === true) {
      cls = 'on';
      txt = 'Pont local connecté' + (b.saveDir ? ' · enregistrement dans ' + b.saveDir : '');
    } else if (b && b.ok === false) {
      cls = 'off';
      txt = 'Pont local hors ligne' + (b.error ? ' (' + b.error + ')' : '');
    }
    txt += ' · Auralis ' + APP_VERSION;
    return '<span class="bridge-dot ' + cls + '" aria-hidden="true"></span>' +
      '<span class="bridge-txt">' + esc(txt) + '</span>' +
      '<button class="text-btn" type="button" data-action="bridge-check">Vérifier</button>';
  }

  function renderOnline() {
    const saved = state.online;
    let html = '<div class="section-head" style="margin-bottom:16px"><div><h1 style="font-size:28px;margin:0">En ligne</h1>' +
      '<p style="margin:4px 0 0;color:var(--muted-2);font-size:13px">YouTube et Spotify · lecture en ligne ou hors-ligne</p></div></div>';
    html += '<div class="online-box">' +
      '<label class="online-input">' + ICONS.link +
      '<input id="onlineInput" type="text" value="' + esc(state.onlineQuery || '') + '" placeholder="Collez un lien YouTube ou Spotify, ou tapez une recherche…" autocomplete="off" aria-label="Lien ou recherche"/>' +
      '</label>' +
      '<div class="online-actions">' +
      '<button class="btn btn-primary" data-action="online-play">' + ICONS.play + '<span>Écouter</span></button>' +
      '<button class="btn btn-ghost" data-action="online-download">' + ICONS.download + '<span>Télécharger</span></button>' +
      '<button class="btn btn-ghost" data-action="online-paste">Coller</button>' +
      '</div>' +
      '<p class="tool-note">Détection automatique des liens YouTube et Spotify. La vidéo YouTube est lue en audio seul ; Spotify utilise son lecteur officiel intégré (extraits de 30 s sans compte). « Télécharger » enregistre l\'audio de la vidéo YouTube dans Download/Auralis et l\'ajoute à votre bibliothèque hors-ligne.</p>' +
      '<div class="bridge-row" id="bridgeStatus">' + bridgeStatusHTML() + '</div>' +
      '<details class="yt-key bridge-help"><summary>Activer le téléchargement (pont local Termux)</summary>' +
      '<p class="tool-note" style="margin-top:10px">Le téléchargement passe par un petit serveur local (yt-dlp) qui tourne sur ce téléphone. Dans Termux, lancez :</p>' +
      '<p class="bridge-cmd">sh ~/auralis/yt-bridge/start.sh</p>' +
      '<p class="tool-note">Laissez Termux ouvert, puis revenez ici et touchez « Vérifier ». Le MP3 est enregistré dans <b>Download/Auralis</b> et ajouté à la bibliothèque pour l\'écoute hors-ligne. Téléchargez uniquement des contenus que vous êtes en droit de conserver.</p>' +
      '</details>' +
      '<div class="dl-panel" id="dlPanel" hidden></div>' +
      (state.ytKey
        ? '<div class="yt-key-row"><span class="badge">Recherche YouTube active</span><button class="text-btn" data-action="clear-yt-key">Retirer la clé</button></div>'
        : '<details class="yt-key"><summary>Activer la recherche YouTube (clé API)</summary>' +
          '<div class="yt-key-body"><input id="ytKeyInput" type="password" placeholder="Clé API YouTube Data v3" autocomplete="off" spellcheck="false"/>' +
          '<button class="btn btn-primary" data-action="save-yt-key">Enregistrer</button></div>' +
          '<p class="tool-note">Sans clé, la recherche utilise le pont local (yt-dlp) pour afficher des résultats à choisir ; si le pont est arrêté, elle lance directement les résultats en audio. Avec une clé, la recherche passe par l\'API officielle. La clé reste sur cet appareil : Google Cloud → YouTube Data API v3 → Identifiants → Clé API.</p>' +
          '</details>') +
      '</div>';

    if (state.ytResults.length) {
      const autoQ = state.ytAutoQuery && state.ytAutoQuery === state.ytLastQuery ? state.ytAutoQuery : '';
      html += '<div class="section-head" style="margin-bottom:12px"><div><h2 style="margin:0;font-size:19px;font-weight:600">Résultats YouTube</h2>' +
        '<p style="margin:2px 0 0;font-size:12.5px;color:var(--muted-2)">' + (autoQ ? 'Chargés automatiquement · « ' + esc(autoQ) + ' »' : 'Choisissez ce que vous voulez écouter') + '</p></div>' +
        '<div class="toolbar-left"><button class="btn btn-ghost" data-action="yt-play-all">' + ICONS.play + '<span>Tout lire</span></button>' +
        '<button class="btn btn-ghost" data-action="yt-save-all">' + ICONS.bookmark + '<span>Tout enregistrer</span></button>' +
        '<button class="btn btn-ghost" data-action="yt-download-all">' + ICONS.download + '<span>Tout télécharger</span></button>' +
        '<button class="btn btn-ghost" data-action="yt-clear">Effacer</button></div></div>' +
        '<div class="yt-grid">' + state.ytResults.map(ytCardHTML).join('') + '</div>';
    }

    const savedYt = saved.filter(s => s.source === 'youtube' && s.url);
    html += '<div class="section-head" style="margin-bottom:12px;margin-top:28px"><div><h2 style="margin:0;font-size:19px;font-weight:600">Ma sélection en ligne</h2>' +
      '<p style="margin:2px 0 0;font-size:12.5px;color:var(--muted-2)">' + plural(saved.length, 'lien') + ' enregistré' + (saved.length > 1 ? 's' : '') + '</p></div>' +
      (savedYt.length ? '<div class="toolbar-left"><button class="btn btn-ghost" data-action="saved-download-all">' + ICONS.download + '<span>Tout télécharger</span></button></div>' : '') +
      '</div>';
    if (!saved.length) {
      html += emptyHTML('music', 'Aucun lien enregistré', 'Pendant une lecture en ligne, touchez le marque-page pour la retrouver ici.');
      return html;
    }
    html += '<div class="saved-list">' + saved.map(savedItemHTML).join('') + '</div>';
    return html;
  }

  async function searchYouTubeBridge(q, limit = 12) {
    const res = await fetchWithTimeout(bridgeURL('/search?q=' + encodeURIComponent(q) + '&n=' + limit), {}, 35000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'recherche impossible');
    return (data.items || []).filter(it => it && it.videoId).map(it => ({
      source: 'youtube', kind: 'video', key: 'youtube:' + it.videoId, videoId: it.videoId,
      url: it.url || ('https://www.youtube.com/watch?v=' + it.videoId),
      title: it.title || 'Vidéo YouTube', artist: it.artist || 'YouTube',
      thumb: it.thumb || ('https://i.ytimg.com/vi/' + it.videoId + '/mqdefault.jpg'),
      duration: Number(it.duration) || 0
    }));
  }

  let ytSearching = false;

  async function searchYouTube(q) {
    const query = String(q || '').trim();
    if (!query || ytSearching) return;
    state.onlineQuery = query;
    state.ytLastQuery = query;
    state.ytAutoTried = false;
    saveSettings();
    if (state.ytKey) return searchYouTubeApi(query);
    const bridgeOk = (state.bridge && state.bridge.ok === true) ? true : await refreshBridge(true);
    if (bridgeOk) {
      ytSearching = true;
      toast('Recherche YouTube…');
      try {
        const items = await searchYouTubeBridge(query);
        state.ytResults = items;
        state.ytAutoQuery = '';
        if (state.view === 'online') renderView();
        toast(items.length ? plural(items.length, 'résultat') + ' YouTube.' : 'Aucun résultat YouTube.');
      } catch (e) {
        toast('Recherche YouTube impossible : ' + ((e && e.message) || 'erreur réseau'));
      } finally {
        ytSearching = false;
      }
      return;
    }
    playOnline({ source: 'youtube', kind: 'search', key: 'youtube:search:' + query, query, url: '', title: 'Recherche : ' + query, artist: 'Résultats YouTube' });
    toast('Recherche lue en audio seule. Lancez le pont local pour choisir et télécharger.');
  }

  async function autoLoadYouTube() {
    if (ytSearching || state.ytResults.length || state.ytAutoTried) return;
    if (!state.bridge || state.bridge.ok !== true) return;
    const q = (state.ytLastQuery || 'musique populaire').trim();
    if (!q) return;
    ytSearching = true;
    state.ytAutoTried = true;
    try {
      const items = await searchYouTubeBridge(q, 12);
      if (items.length && !state.ytResults.length) {
        state.ytResults = items;
        state.ytAutoQuery = q;
        if (state.view === 'online') renderView();
      }
    } catch (e) { /* chargement silencieux */ }
    finally { ytSearching = false; }
  }

  async function fetchYouTubeApiItems(q) {
    const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&q=' +
      encodeURIComponent(q) + '&key=' + encodeURIComponent(state.ytKey);
    const res = await fetch(url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : 'recherche impossible';
      throw new Error(msg);
    }
    return (data.items || []).filter(it => it.id && it.id.videoId).map(it => ({
      source: 'youtube', kind: 'video', key: 'youtube:' + it.id.videoId, videoId: it.id.videoId,
      url: 'https://www.youtube.com/watch?v=' + it.id.videoId,
      title: it.snippet.title, artist: it.snippet.channelTitle || 'YouTube',
      thumb: (it.snippet.thumbnails && ((it.snippet.thumbnails.medium || it.snippet.thumbnails.default) || {}).url) ||
        ('https://i.ytimg.com/vi/' + it.id.videoId + '/mqdefault.jpg')
    }));
  }

  async function searchYouTubeApi(q) {
    toast('Recherche YouTube…');
    try {
      const items = await fetchYouTubeApiItems(q);
      state.ytResults = items;
      state.ytAutoQuery = '';
      if (state.view === 'online') renderView();
      toast(items.length ? plural(items.length, 'résultat') + ' YouTube.' : 'Aucun résultat YouTube.');
    } catch (e) {
      toast('YouTube : ' + ((e && e.message) || 'recherche impossible'));
    }
  }

  /* Recherche YouTube depuis la barre de recherche globale (vue Résultats) */
  let searchYtTimer = null, searchYtSeq = 0;

  function scheduleSearchViewYouTube(rawQ) {
    const q = String(rawQ || '').trim();
    clearTimeout(searchYtTimer);
    if (q.length < 2) return;
    const bridgeReady = state.bridge && state.bridge.ok === true;
    if (!bridgeReady && !state.ytKey) {
      if (state.bridge && state.bridge.ok === null) {
        refreshBridge(true).then(ok => {
          if (ok && state.view === 'search' && state.query.trim() === q) scheduleSearchViewYouTube(q);
        });
      }
      return;
    }
    if (state.searchYtQuery === q && state.searchYt.length) return;
    searchYtTimer = setTimeout(() => runSearchViewYouTube(q), 450);
  }

  async function runSearchViewYouTube(q) {
    if (state.view !== 'search' || state.query.trim() !== q) return;
    const seq = ++searchYtSeq;
    state.searchYtLoading = true;
    state.searchYtPending = q;
    if (state.view === 'search') renderView();
    try {
      const bridgeReady = state.bridge && state.bridge.ok === true;
      const items = bridgeReady ? await searchYouTubeBridge(q) : await fetchYouTubeApiItems(q);
      if (seq !== searchYtSeq) return;
      state.searchYt = items;
      state.searchYtQuery = q;
    } catch (e) {
      if (seq !== searchYtSeq) return;
      state.searchYt = [];
      state.searchYtQuery = q;
    } finally {
      if (seq === searchYtSeq) {
        state.searchYtLoading = false;
        if (state.view === 'search' && state.query.trim() === q) renderView();
      }
    }
  }

  function findYtResult(id) {
    const a = state.ytResults.find(x => x.videoId === id);
    if (a) return { it: a, list: state.ytResults };
    const b = state.searchYt.find(x => x.videoId === id);
    if (b) return { it: b, list: state.searchYt };
    return null;
  }

  /* ------------------------------------- YouTube offline (pont local Termux) */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const DL_ACTIVE = ['starting', 'queued', 'running', 'saving'];
  const isDlActive = j => !!j && DL_ACTIVE.includes(j.status);
  const bridgeBase = () => String(state.bridgeUrl || defaultSettings.bridgeUrl).replace(/\/+$/, '');
  const bridgeURL = path => bridgeBase() + path;

  async function fetchWithTimeout(url, opts = {}, ms = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal, cache: 'no-store' });
    } finally {
      clearTimeout(timer);
    }
  }

  let bridgeChecking = null;
  function refreshBridge(force) {
    if (bridgeChecking && !force) return bridgeChecking;
    bridgeChecking = (async () => {
      try {
        const res = await fetchWithTimeout(bridgeURL('/health'), {}, 3500);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const d = await res.json().catch(() => ({}));
        if (d && d.ok === false && d.error) {
          state.bridge = { ok: false, error: d.error };
        } else {
          state.bridge = { ok: true, saveDir: d.saveDirLabel || d.saveDir || '', ytdlp: d.ytdlp || '' };
        }
      } catch (e) {
        state.bridge = { ok: false, error: (e && e.name === 'AbortError') ? 'délai dépassé' : 'injoignable' };
      } finally {
        bridgeChecking = null;
      }
      updateBridgeUI();
      return state.bridge.ok === true;
    })();
    return bridgeChecking;
  }

  function updateBridgeUI() {
    const el = $('#bridgeStatus');
    if (el) el.innerHTML = bridgeStatusHTML();
  }

  function updateDlPanel() {
    const panel = $('#dlPanel');
    const jobs = Object.values(state.dlJobs);
    if (panel) {
      if (!jobs.length) {
        panel.hidden = true;
        panel.innerHTML = '';
      } else {
        panel.hidden = false;
        const activeCount = jobs.filter(isDlActive).length;
        const doneCount = jobs.filter(j => j.status === 'done').length;
        const summary = (activeCount ? activeCount + ' en cours' : '') +
          (doneCount ? (activeCount ? ' · ' : '') + doneCount + ' terminé' + (doneCount > 1 ? 's' : '') : '');
        panel.innerHTML = '<div class="dl-head"><span>Téléchargements hors-ligne</span>' + (summary ? '<span>' + summary + '</span>' : '') + '</div>' + jobs.map(j => {
          const active = isDlActive(j);
          const pct = Math.max(0, Math.min(100, Math.round(j.percent || 0)));
          let status;
          if (j.status === 'error') status = 'Erreur : ' + esc(j.error || 'inconnue');
          else if (j.status === 'done') status = 'Terminé · ajouté à la bibliothèque' + (j.savedTo ? ' · enregistré dans Download/Auralis' : '');
          else if (j.status === 'saving') status = 'Ajout à la bibliothèque…';
          else if (j.status === 'starting' || j.status === 'queued') status = 'Préparation…';
          else status = 'Téléchargement… ' + pct + '%';
          return '<div class="dl-item ' + esc(j.status) + '">' +
            '<div class="dl-row"><span class="dl-name">' + esc(j.title || 'Vidéo YouTube') + '</span>' +
            (active ? '' : '<button class="icon-btn small" data-action="dl-dismiss" data-id="' + esc(j.videoId) + '" aria-label="Retirer" title="Retirer">' + ICONS.close + '</button>') +
            '</div>' +
            (j.status === 'error' ? '' : '<div class="dl-bar"><span style="width:' + (j.status === 'done' ? 100 : pct) + '%"></span></div>') +
            '<div class="dl-status">' + status + '</div>' +
            '</div>';
        }).join('');
      }
    }
    $$('[data-action="yt-download"]').forEach(btn => {
      btn.classList.toggle('busy', isDlActive(state.dlJobs[btn.dataset.id]));
    });
  }

  async function importDownloadedTrack(file, meta) {
    if (meta.videoId && state.tracks.some(t => t.videoId === meta.videoId)) return false;
    const duration = Number(meta.duration) || await readDuration(file);
    const record = {
      id: uid(), title: meta.title || file.name, artist: meta.artist || 'YouTube', album: meta.album || 'YouTube',
      fileName: file.name, size: file.size, type: file.type || 'audio/mpeg', duration,
      addedAt: Date.now(), blob: file,
      source: 'youtube', videoId: meta.videoId || '', sourceUrl: meta.sourceUrl || ''
    };
    await idbPut(record);
    state.tracks.push(record);
    renderSidebar();
    return true;
  }

  async function downloadYouTube(url, titleHint) {
    const det = detectOnline(url);
    if (!det || det.source !== 'youtube' || !det.videoId) {
      toast('Lien de vidéo YouTube requis pour le téléchargement.');
      return;
    }
    const id = det.videoId;
    if (isDlActive(state.dlJobs[id])) { toast('Téléchargement déjà en cours.'); return; }
    const known = state.ytResults.find(x => x.videoId === id) || state.searchYt.find(x => x.videoId === id) ||
      state.online.find(x => x.videoId === id) || {};
    const job = { videoId: id, url: det.url, title: known.title || titleHint || 'Vidéo YouTube', status: 'starting', percent: 0 };
    state.dlJobs[id] = job;
    updateDlPanel();

    const healthy = (state.bridge && state.bridge.ok === true) ? true : await refreshBridge(true);
    if (!healthy) {
      job.status = 'error';
      job.error = 'pont local injoignable (serveur Termux arrêté ?)';
      updateDlPanel();
      toast('Pont local hors ligne : lancez « sh ~/auralis/yt-bridge/start.sh » dans Termux.');
      return;
    }

    let jobId = null;
    try {
      job.status = 'queued';
      updateDlPanel();
      const res = await fetchWithTimeout(bridgeURL('/download'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: det.url })
      }, 15000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.id) throw new Error(data.error || 'refusé par le pont local');
      jobId = data.id;
      job.jobId = jobId;
      job.status = 'running';
      updateDlPanel();

      let meta = null;
      for (;;) {
        await sleep(700);
        const pr = await fetchWithTimeout(bridgeURL('/progress?id=' + encodeURIComponent(jobId)), {}, 8000);
        const st = await pr.json().catch(() => ({}));
        if (st.status === 'running' || st.status === 'queued') {
          job.percent = Number(st.percent) || job.percent || 0;
          if (st.title) job.title = st.title;
          updateDlPanel();
          continue;
        }
        if (st.status === 'error') throw new Error(st.error || 'téléchargement impossible');
        if (st.status === 'done') { meta = st.meta || {}; break; }
        throw new Error('réponse inattendue du pont local');
      }

      job.status = 'saving';
      job.percent = 100;
      if (meta.title) job.title = meta.title;
      updateDlPanel();

      const fileRes = await fetchWithTimeout(bridgeURL('/file?id=' + encodeURIComponent(jobId)), {}, 180000);
      if (!fileRes.ok) throw new Error('fichier indisponible');
      const blob = await fileRes.blob();
      const ext = String(meta.ext || 'mp3').toLowerCase();
      const MIME = {
        mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', opus: 'audio/ogg',
        ogg: 'audio/ogg', webm: 'audio/webm', wav: 'audio/wav', flac: 'audio/flac'
      };
      const artist = meta.artist || 'YouTube';
      const title = meta.title || job.title;
      const fileName = (artist + ' - ' + title + '.' + ext).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(0, 160);
      const file = new File([blob], fileName, { type: MIME[ext] || blob.type || 'audio/mpeg' });
      const added = await importDownloadedTrack(file, {
        title, artist, duration: Number(meta.duration) || 0, album: 'YouTube',
        videoId: meta.videoId || id, sourceUrl: det.url
      });
      job.status = 'done';
      job.percent = 100;
      job.savedTo = meta.savedTo || '';
      updateDlPanel();
      if (['home', 'library', 'search'].includes(state.view)) renderView();
      toast('« ' + title + ' » ' + (added ? 'ajouté à la bibliothèque hors-ligne' : 'déjà dans la bibliothèque') +
        (meta.savedTo ? ' · enregistré dans Download/Auralis' : '') + '.');
    } catch (e) {
      job.status = 'error';
      job.error = (e && e.message) || 'erreur inconnue';
      updateDlPanel();
      toast('Téléchargement impossible : ' + job.error);
    } finally {
      if (jobId) fetchWithTimeout(bridgeURL('/job?id=' + encodeURIComponent(jobId)), { method: 'DELETE' }, 5000).catch(() => {});
    }
  }

  function downloadMany(list) {
    let started = 0;
    (list || []).forEach(it => {
      if (!it || !it.videoId || !it.url) return;
      if (isDlActive(state.dlJobs[it.videoId])) return;
      downloadYouTube(it.url, it.title);
      started++;
    });
    if (!started) toast('Tous les téléchargements sont déjà en cours ou terminés.');
    else toast(plural(started, 'téléchargement') + ' lancé' + (started > 1 ? 's' : '') + ' (file du pont local).');
  }

  function emptyHTML(icon, title, text, extra = '') {
    const ic = {
      music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
      heart: ICONS.heart,
      playlist: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h11M4 12h11M4 17h7"/><circle cx="17.5" cy="16" r="3"/><path d="M20.5 16V8l-3 1"/></svg>'
    }[icon] || ICONS.music;
    return '<div class="empty"><div class="empty-ico">' + ic + '</div><h3>' + title + '</h3><p>' + text + '</p>' + extra + '</div>';
  }

  function chip(value, label, on) {
    return '<button class="chip' + (on ? ' on' : '') + '" data-filter="' + value + '">' + label + '</button>';
  }

  function renderView() {
    const view = $('#view');
    let html = '';
    switch (state.view) {
      case 'library': html = renderLibrary(); break;
      case 'favorites': html = renderFavorites(); break;
      case 'playlists': html = renderPlaylists(); break;
      case 'playlist': html = renderPlaylist(); break;
      case 'search': html = renderSearch(); break;
      case 'online': html = renderOnline(); break;
      default: html = renderHome();
    }
    view.innerHTML = html;
    view.classList.remove('view');
    void view.offsetWidth;
    view.classList.add('view');
    // restore sort control listener (select id)
    const sort = $('#sortSelect');
    if (sort) sort.addEventListener('change', () => { state.sort = sort.value; saveSettings(); renderView(); });
    if (state.view === 'online') {
      bindOnlineInput();
      updateDlPanel();
      refreshBridge(true).then(ok => { if (ok) autoLoadYouTube(); });
    } else if (state.view === 'search') {
      updateDlPanel();
    }
  }

  function bindOnlineInput() {
    const input = $('#onlineInput');
    if (!input) return;
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); handleAction('online-play', input); }
    });
    input.addEventListener('paste', () => {
      setTimeout(() => { if (detectOnline(input.value)) handleAction('online-play', input); }, 40);
    });
  }

  function renderSidebar() {
    const list = $('#sidePlaylistList');
    if (!list) return;
    list.innerHTML = state.playlists.length
      ? state.playlists.map(pl =>
        '<button class="side-item' + (state.view === 'playlist' && state.playlistId === pl.id ? ' on' : '') + '" data-action="open-playlist" data-id="' + pl.id + '">' +
        '<span class="dot"></span><span>' + esc(pl.name) + '</span></button>').join('')
      : '<p class="side-empty">Aucune playlist.<br>Créez-en une pour organiser votre musique.</p>';
  }

  function renderAccentPicker() {
    const picker = $('#accentPicker');
    if (!picker) return;
    picker.innerHTML = Object.entries(ACCENTS).map(([id, [a, b]]) =>
      '<button class="accent-dot' + (state.accent === id ? ' on' : '') + '" data-accent="' + id + '" style="background:linear-gradient(135deg,' + a + ',' + b + ')" title="' + id + '" aria-label="Ambiance ' + id + '"></button>'
    ).join('');
  }

  function setNav() {
    $$('[data-nav]').forEach(btn => btn.classList.toggle('on', btn.dataset.nav === state.view));
    $$('.mobile-nav [data-nav]').forEach(btn => btn.classList.toggle('on', btn.dataset.nav === state.view));
  }

  function navigate(view) {
    state.view = view;
    if (view !== 'playlist') state.playlistId = null;
    state.query = '';
    $('#searchInput').value = '';
    closeMenu();
    renderSidebar();
    renderView();
    setNav();
    $('#main').scrollTop = 0;
    $('#view').focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------------- player */
  function currentTrack() { return trackById(state.currentId); }

  function updatePlayingRows() {
    $$('.track[data-id]').forEach(row => row.classList.toggle('on', row.dataset.id === state.currentId));
    $$('.queue-item[data-id]').forEach(row => row.classList.toggle('on', row.dataset.id === state.currentId));
  }

  function displayTrack() {
    if (state.onlineActive && state.onlineItem) {
      return {
        id: 'online:' + state.onlineItem.key,
        title: state.onlineItem.title || 'En ligne',
        artist: state.onlineItem.artist || (state.onlineItem.source === 'spotify' ? 'Spotify' : 'YouTube')
      };
    }
    return currentTrack();
  }

  function paintMini() {
    const t = displayTrack();
    paintCover($('#miniCover'), t);
    paintCover($('#npCover'), t);
    $('#miniTitle').textContent = t ? t.title : 'Aucun titre';
    $('#miniArtist').textContent = t ? t.artist : 'Importez votre musique';
    let on = false, labelText = 'Favori', labelOn = 'Dans les favoris';
    if (state.onlineActive && state.onlineItem) {
      on = state.online.some(s => s.key === state.onlineItem.key);
      labelText = 'Enregistrer';
      labelOn = 'Dans ma sélection';
    } else if (t) {
      on = isFav(t.id);
    }
    $('#miniHeart').classList.toggle('on', on);
    $('#npHeart').classList.toggle('on', on);
    $('#npHeart').querySelector('span').textContent = on ? labelOn : labelText;
  }

  function setPlaying(playing) {
    state.playing = playing;
    document.body.classList.toggle('is-playing', playing);
    const label = playing ? 'Pause' : 'Lecture';
    $('#btnPlay').setAttribute('aria-label', label);
    $('#btnPlayBig').setAttribute('aria-label', label);
  }

  function startTrack(track, ids, index) {
    if (!track) return;
    if (state.onlineActive) stopOnline(true);
    $('#npSource').hidden = true;
    $('#npBg').style.removeProperty('--np-glow');
    state.queue = ids && ids.length ? ids.slice() : [track.id];
    const idx = state.queue.indexOf(track.id);
    state.queueIndex = idx >= 0 ? idx : 0;
    if (state.queueIndex < 0) state.queueIndex = 0;
    state.currentId = track.id;

    if (audioEl.src) { audioEl.pause(); }
    audioEl.removeAttribute('crossorigin');
    audioEl.src = urlFor(track);
    audioEl.playbackRate = state.speed;
    audioEl.volume = state.muted ? 0 : state.volume;
    audioEl.currentTime = 0;
    initAudioGraph();
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    audioEl.play().catch(err => {
      console.warn('Lecture impossible', err);
      toast('Impossible de lire ce fichier audio.');
    });

    const pc = state.playCounts[track.id] || 0;
    state.playCounts[track.id] = pc + 1;
    state.recent = [track.id, ...state.recent.filter(id => id !== track.id)].slice(0, 60);
    saveSettings();

    // Warm the next track's object URL for a smoother transition.
    if (state.queue.length > 1) {
      const nextId = state.queue[(state.queueIndex + 1) % state.queue.length];
      const nextTrack = trackById(nextId);
      if (nextTrack) { try { urlFor(nextTrack); } catch (e) { /* ignore */ } }
    }

    paintMini();
    updatePlayerMeta(track);
    updateMediaSession(track);
    updatePlayingRows();
    updateNPTimes(0, track.duration || 0);
    setSeekValue(0);
    renderQueueList();
    if ($('#nowPlaying').classList.contains('open')) startViz();
    if (state.view === 'search') renderView();
  }

  function updatePlayerMeta(track) {
    $('#npTitle').textContent = track.title;
    $('#npArtist').textContent = track.artist;
    const [c1, c2] = paletteFor(track.id + track.title);
    $('#npBg').style.setProperty('--np-glow', hexA(c1, 0.32));
    $('#npBg').style.setProperty('--np-glow2', hexA(c2, 0.16));
    document.title = track.title + ' · ' + track.artist + ' — Auralis';
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function playTrack(id, ids) {
    const track = trackById(id);
    if (!track) return;
    startTrack(track, ids || [id]);
  }

  function togglePlay() {
    if (state.onlineActive) {
      if (state.onlineMode === 'native') {
        if (audioEl.paused) {
          initAudioGraph();
          if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
          audioEl.play().catch(() => {});
        } else {
          audioEl.pause();
        }
        return;
      }
      if (state.onlineItem && state.onlineItem.source === 'youtube') toggleOnline();
      return;
    }
    if (!state.currentId) {
      const list = state.tracks.length ? libraryTracks() : [];
      if (!list.length) { toast('Importez d\'abord des titres.'); return; }
      playTrack(list[0].id, list.map(t => t.id));
      return;
    }
    initAudioGraph();
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    if (audioEl.paused) audioEl.play().catch(() => {});
    else audioEl.pause();
  }

  function playNext(auto = false) {
    const q = state.queue;
    if (!q.length) return;
    if (auto && state.repeat === 'one') {
      audioEl.currentTime = 0;
      audioEl.play().catch(() => {});
      return;
    }
    let nextIdx;
    if (state.shuffle && q.length > 1) {
      do { nextIdx = Math.floor(Math.random() * q.length); } while (nextIdx === state.queueIndex);
    } else {
      nextIdx = state.queueIndex + 1;
      if (nextIdx >= q.length) {
        if (state.repeat === 'all' || !auto) nextIdx = 0;
        else {
          setPlaying(false);
          audioEl.pause();
          updatePlayingRows();
          return;
        }
      }
    }
    playQueueIndex(nextIdx);
  }

  function playPrev() {
    if (!state.queue.length) return;
    if (audioEl.currentTime > 3) { audioEl.currentTime = 0; return; }
    let idx = state.queueIndex - 1;
    if (idx < 0) idx = state.queue.length - 1;
    playQueueIndex(idx);
  }

  function playQueueIndex(index) {
    const id = state.queue[index];
    const track = trackById(id);
    if (!track) return;
    state.queueIndex = index;
    startTrack(track, state.queue);
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !('MediaMetadata' in window)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title, artist: track.artist, album: track.album || 'Auralis',
        artwork: [{ src: new URL('icon.svg', location.href).href, sizes: '512x512', type: 'image/svg+xml' }]
      });
    } catch (e) { /* ignore */ }
  }

  /* --------------------------------------------------------------- queue UI */
  function renderQueueList() {
    const el = $('#queueList');
    if (!el) return;
    const clearBtn = $('[data-action="clear-queue"]');
    if (state.onlineActive) {
      if (clearBtn) clearBtn.style.visibility = 'hidden';
      const q = state.onlineQueue;
      $('#queueCount').textContent = plural(q.length, 'titre') + ' en ligne';
      if (!q.length) {
        el.innerHTML = '<div class="queue-empty">Aucun titre en ligne.</div>';
        return;
      }
      el.innerHTML = q.map((it, i) => {
        const pseudo = { id: 'online:' + it.key, title: it.title || 'En ligne', artist: it.artist || '' };
        return '<div class="queue-item' + (i === state.onlineIndex ? ' on' : '') + '" data-action="online-queue-play" data-index="' + i + '" role="button" tabindex="0">' +
          '<span class="qi-idx">' + (i + 1) + '</span>' + coverHTML(pseudo) +
          '<div class="q-meta"><div class="q-name">' + esc(pseudo.title) + '</div><div class="q-art">' + esc(pseudo.artist) + '</div></div>' +
          '<span class="q-dur"></span>' +
          '<button class="icon-btn" data-action="online-queue-remove" data-index="' + i + '" aria-label="Retirer de la file">' + ICONS.close + '</button>' +
          '</div>';
      }).join('');
      return;
    }
    if (clearBtn) clearBtn.style.visibility = '';
    const items = state.queue.map((id, i) => ({ id, i, track: trackById(id) })).filter(x => x.track);
    $('#queueCount').textContent = plural(items.length, 'titre');
    if (!items.length) {
      el.innerHTML = '<div class="queue-empty">La file d\'attente est vide.<br>Ajoutez des titres via le menu.</div>';
      return;
    }
    el.innerHTML = items.map(({ track, i }) =>
      '<div class="queue-item' + (track.id === state.currentId ? ' on' : '') + '" data-id="' + track.id + '" data-action="queue-play" data-index="' + i + '" role="button" tabindex="0">' +
      '<span class="qi-idx">' + (i + 1) + '</span>' + coverHTML(track) +
      '<div class="q-meta"><div class="q-name">' + esc(track.title) + '</div><div class="q-art">' + esc(track.artist) + '</div></div>' +
      '<span class="q-dur">' + (track.duration ? fmtTime(track.duration) : '—') + '</span>' +
      '<button class="icon-btn" data-action="queue-remove" data-index="' + i + '" aria-label="Retirer de la file">' + ICONS.close + '</button>' +
      '</div>').join('');
  }

  /* ----------------------------------------------------------------- EQ UI */
  function renderEQ() {
    const row = $('#presetRow');
    if (!row) return;
    row.innerHTML = Object.keys(EQ_PRESETS).map(name =>
      '<button class="chip' + (state.eq.preset === name ? ' on' : '') + '" data-preset="' + name + '">' +
      name.charAt(0).toUpperCase() + name.slice(1) + '</button>').join('');
    const bands = $('#eqBands');
    bands.innerHTML = EQ_FREQS.map((freq, i) =>
      '<div class="eq-band"><label for="eq' + i + '">' + (freq >= 1000 ? (freq / 1000) + 'k' : freq) + '</label>' +
      '<input id="eq' + i + '" class="range" type="range" min="-12" max="12" step="0.5" value="' + state.eq.gains[i] + '" data-eq="' + i + '" ' + (state.eq.enabled ? '' : 'disabled') + ' aria-label="' + freq + ' Hz"/>' +
      '<output>' + (state.eq.gains[i] > 0 ? '+' : '') + state.eq.gains[i] + ' dB</output></div>'
    ).join('');
    $$('#eqBands input').forEach(input => {
      input.addEventListener('input', () => {
        const i = Number(input.dataset.eq);
        state.eq.gains[i] = Number(input.value);
        state.eq.preset = 'custom';
        input.nextElementSibling.textContent = (input.value > 0 ? '+' : '') + input.value + ' dB';
        $$('#presetRow .chip').forEach(c => c.classList.toggle('on', c.dataset.preset === 'custom'));
        applyEQ();
        saveSettings();
      });
    });
    applyEQ();
    const eqNote = $('#eqOnlineNote');
    if (eqNote) eqNote.hidden = !state.onlineActive;
  }

  /* ------------------------------------------------------------- sleep timer */
  let sleepInterval = null;
  function updateSleepUI() {
    const note = $('#sleepNote');
    if (!note) return;
    if (!state.sleepEnd) { note.textContent = 'Aucun minuteur actif.'; return; }
    const left = Math.max(0, Math.round((state.sleepEnd - Date.now()) / 1000));
    if (left <= 0) {
      state.sleepEnd = null;
      clearInterval(sleepInterval);
      sleepInterval = null;
      if (!audioEl.paused) audioEl.pause();
      if (state.onlineActive && ytPlayer) { try { ytPlayer.pauseVideo(); } catch (e) { /* ignore */ } }
      toast('Minuteur terminé. Bonne nuit !');
      note.textContent = 'Aucun minuteur actif.';
      return;
    }
    const m = Math.floor(left / 60), s = left % 60;
    note.textContent = 'Lecture en pause dans ' + (m ? m + ' min ' : '') + (s ? s + ' s' : '') + '.';
  }
  function setSleep(minutes) {
    if (!minutes) {
      state.sleepEnd = null;
      clearInterval(sleepInterval);
      sleepInterval = null;
      toast('Minuteur désactivé.');
    } else {
      state.sleepEnd = Date.now() + minutes * 60000;
      clearInterval(sleepInterval);
      sleepInterval = setInterval(updateSleepUI, 1000);
      toast('Minuteur réglé sur ' + minutes + ' minutes.');
    }
    updateSleepUI();
    $$('#sleepRow .chip').forEach(c => c.classList.toggle('on', Number(c.dataset.min) === (minutes || 0)));
  }

  /* ------------------------------------------------------------------ modal */
  let modalHandler = null;
  function openModal({ title, sub, value = '', placeholder = '', confirm = 'Créer', onConfirm }) {
    $('#modalTitle').textContent = title;
    $('#modalSub').textContent = sub;
    $('#modalInput').value = value;
    $('#modalInput').placeholder = placeholder;
    $('#modal').querySelector('[data-action="modal-confirm"]').textContent = confirm;
    modalHandler = onConfirm;
    $('#modal').classList.add('open');
    $('#modal').setAttribute('aria-hidden', 'false');
    setTimeout(() => { $('#modalInput').focus(); $('#modalInput').select(); }, 60);
  }
  function closeModal() {
    $('#modal').classList.remove('open');
    $('#modal').setAttribute('aria-hidden', 'true');
    modalHandler = null;
  }
  function confirmModal() {
    const value = $('#modalInput').value.trim();
    if (modalHandler) {
      const ok = modalHandler(value);
      if (ok === false) return;
    }
    closeModal();
    saveSettings();
    renderSidebar();
    renderView();
  }

  /* ------------------------------------------------------------------- menu */
  function openMenu(x, y, trackId) {
    const menu = $('#menu');
    const track = trackById(trackId);
    if (!track) return;
    state.menuTrackId = trackId;
    menu.innerHTML = menuHTML(track);
    menu.classList.add('open');
    menu.setAttribute('aria-hidden', 'false');
    positionMenu(menu, x, y);
  }
  function menuHTML(track) {
    return '<button data-action="play-card" data-id="' + track.id + '">' + ICONS.play + 'Lire</button>' +
      '<button data-action="add-next" data-id="' + track.id + '">' + ICONS.queue + 'Lire ensuite</button>' +
      '<button data-action="add-queue" data-id="' + track.id + '">' + ICONS.plus + 'Ajouter à la file</button>' +
      '<div class="sep"></div>' +
      '<button data-action="favorite" data-id="' + track.id + '">' + ICONS.heart + (isFav(track.id) ? 'Retirer des favoris' : 'Ajouter aux favoris') + '</button>' +
      '<button data-action="pick-playlist" data-id="' + track.id + '">' + ICONS.music + 'Ajouter à une playlist</button>' +
      '<div class="sep"></div>' +
      '<button class="danger" data-action="delete-track" data-id="' + track.id + '">' + ICONS.trash + 'Supprimer de la bibliothèque</button>';
  }
  function positionMenu(menu, x, y) {
    const pad = 10;
    menu.style.left = '0px';
    menu.style.top = '0px';
    const r = menu.getBoundingClientRect();
    const left = clamp(x, pad, window.innerWidth - r.width - pad);
    let top = y;
    if (top + r.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - r.height - pad);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }
  function closeMenu() {
    const menu = $('#menu');
    if (!menu) return;
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden', 'true');
    state.menuTrackId = null;
  }
  function playlistPicker(trackId) {
    const menu = $('#menu');
    const track = trackById(trackId);
    menu.innerHTML = '<div class="menu-title" style="padding:8px 12px 6px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted-2)">Ajouter « ' + esc(track.title) + ' » à</div>' +
      (state.playlists.length ? state.playlists.map(pl =>
        '<button data-action="add-to-playlist" data-id="' + trackId + '" data-pid="' + pl.id + '">' + ICONS.music + esc(pl.name) + '</button>').join('')
        : '<div class="menu-title" style="padding:10px 12px;font-size:12.5px;color:var(--muted-2)">Aucune playlist.</div>') +
      '<div class="sep"></div>' +
      '<button data-action="new-playlist-add" data-id="' + trackId + '">' + ICONS.plus + 'Nouvelle playlist</button>';
  }

  /* --------------------------------------- online players (YouTube / Spotify) */
  let ytApiPromise = null, ytPlayer = null, ytPoll = null;

  function detectOnline(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    let m = raw.match(/(?:youtube\.com\/(?:watch\?[^\s]*\bv=|shorts\/|live\/|embed\/)|youtu\.be\/|music\.youtube\.com\/watch\?[^\s]*\bv=)([A-Za-z0-9_-]{11})/);
    if (m) {
      const lm = raw.match(/[?&]list=([A-Za-z0-9_-]+)/);
      const list = lm ? lm[1] : null;
      return {
        source: 'youtube', kind: 'video', key: 'youtube:' + m[1], videoId: m[1], list,
        url: 'https://www.youtube.com/watch?v=' + m[1] + (list ? '&list=' + list : '')
      };
    }
    m = raw.match(/(?:youtube\.com|music\.youtube\.com)\/playlist\?[^\s]*\blist=([A-Za-z0-9_-]+)/);
    if (m) return { source: 'youtube', kind: 'playlist', key: 'youtube:list:' + m[1], list: m[1], url: 'https://www.youtube.com/playlist?list=' + m[1] };
    m = raw.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/);
    if (m) return { source: 'spotify', kind: m[1], key: 'spotify:' + m[1] + ':' + m[2], spotifyType: m[1], spotifyId: m[2], url: 'https://open.spotify.com/' + m[1] + '/' + m[2] };
    return null;
  }

  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => { ytApiPromise = null; reject(new Error('Délai dépassé')); }, 12000);
      window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(); };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.onerror = () => { clearTimeout(timer); ytApiPromise = null; reject(new Error('API indisponible')); };
        document.head.appendChild(tag);
      }
    });
    return ytApiPromise;
  }

  function setOnlineBadge(source, kind) {
    const badge = $('#npSource');
    if (!badge) return;
    badge.hidden = false;
    if (source === 'spotify') {
      badge.textContent = 'Spotify · lecteur officiel';
      badge.className = 'np-source sp';
    } else if (state.onlineMode === 'native') {
      badge.textContent = 'YouTube · flux continu';
      badge.className = 'np-source yt';
    } else {
      badge.textContent = kind === 'search' ? 'YouTube · recherche audio' : 'YouTube · audio seul';
      badge.className = 'np-source yt';
    }
  }
  function updateOnlineMediaSession(item) {
    if (!('mediaSession' in navigator) || !('MediaMetadata' in window)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title || 'Auralis', artist: item.artist || '', album: 'En ligne',
        artwork: [{ src: new URL('icon.svg', location.href).href, sizes: '512x512', type: 'image/svg+xml' }]
      });
    } catch (e) { /* ignore */ }
  }
  function setOnlineMeta(title, artist) {
    const item = state.onlineItem;
    if (item) { item.title = title || item.title; item.artist = artist || item.artist; }
    paintMini();
    $('#npTitle').textContent = title || '';
    $('#npArtist').textContent = artist || '';
    if (item) {
      const t = { id: 'online:' + item.key, title: title || 'En ligne', artist: artist || '' };
      const [c1, c2] = paletteFor(t.id + t.title);
      $('#npBg').style.setProperty('--np-glow', hexA(c1, 0.32));
      $('#npBg').style.setProperty('--np-glow2', hexA(c2, 0.16));
      document.title = t.title + (artist ? ' · ' + artist : '') + ' — Auralis';
      updateOnlineMediaSession(item);
    }
  }
  function setOnlinePlaying(on) {
    state.onlinePlaying = !!on;
    setPlaying(!!on);
  }
  function updateOnlineTimes(cur, dur) {
    updateNPTimes(cur, dur || 0);
    setSeekValue(dur ? cur / dur : 0);
  }
  function startOnlinePoll() {
    if (ytPoll) return;
    ytPoll = setInterval(() => {
      if (!ytPlayer || !state.onlineActive) return;
      try {
        const cur = ytPlayer.getCurrentTime() || 0;
        const dur = ytPlayer.getDuration() || 0;
        updateOnlineTimes(cur, dur);
      } catch (e) { /* lecteur pas prêt */ }
    }, 400);
  }
  function stopOnlinePoll() {
    if (ytPoll) { clearInterval(ytPoll); ytPoll = null; }
  }
  function syncYTState(s) {
    if (s === 1) {
      setOnlinePlaying(true);
      startOnlinePoll();
    } else if (s === 2) {
      setOnlinePlaying(false);
      stopOnlinePoll();
    } else if (s === 0) {
      setOnlinePlaying(false);
      stopOnlinePoll();
      const item = state.onlineItem;
      if (item && item.kind === 'video' && state.onlineQueue.length > 1) {
        const key = item.key;
        setTimeout(() => { if (state.onlineItem && state.onlineItem.key === key) stepOnlineQueue(1); }, 500);
      }
    } else if (s === 3 || s === 5) {
      startOnlinePoll();
    }
  }
  function updateOnlineMetaFromPlayer() {
    if (!ytPlayer || typeof ytPlayer.getVideoData !== 'function') return;
    let d;
    try { d = ytPlayer.getVideoData(); } catch (e) { return; }
    const item = state.onlineItem;
    if (!item || !d || !d.title) return;
    if (d.video_id) item.videoId = d.video_id;
    const author = d.author || 'YouTube';
    if (item.title !== d.title || item.artist !== author) {
      item.title = d.title;
      item.artist = author;
      setOnlineMeta(item.title, item.artist);
      syncSavedMeta(item);
    }
  }
  function syncSavedMeta(item) {
    let changed = false;
    state.online.forEach(s => {
      if (s.key === item.key) {
        if (item.title && s.title !== item.title) { s.title = item.title; changed = true; }
        if (item.artist && s.artist !== item.artist) { s.artist = item.artist; changed = true; }
        if (item.videoId) s.videoId = item.videoId;
      }
    });
    if (changed) {
      saveSettings();
      updateSaveBtn();
      if (state.view === 'online' && document.activeElement !== $('#onlineInput')) renderView();
    }
  }
  function updateSaveBtn() {
    paintMini();
  }
  function isOnlineSaved(item) {
    return !!(item && state.online.find(s => s.key === item.key));
  }
  function saveOnlineItem(item) {
    if (!item || isOnlineSaved(item)) return false;
    state.online.push({
      key: item.key, source: item.source, kind: item.kind,
      videoId: item.videoId || null, list: item.list || null,
      spotifyType: item.spotifyType || null, spotifyId: item.spotifyId || null,
      query: item.query || null, url: item.url || '',
      title: item.title || (item.source === 'youtube' ? 'Vidéo YouTube' : 'Spotify'),
      artist: item.artist || (item.source === 'youtube' ? 'YouTube' : 'Spotify'),
      addedAt: Date.now()
    });
    return true;
  }
  function toggleSaveOnline() {
    const item = state.onlineItem;
    if (!item) return;
    if (isOnlineSaved(item)) {
      state.online = state.online.filter(s => s.key !== item.key);
      toast('Retiré de ma sélection.');
    } else {
      saveOnlineItem(item);
      toast('Enregistré dans ma sélection en ligne.');
    }
    saveSettings();
    updateSaveBtn();
    if (state.view === 'online') renderView();
  }
  function stopOnline(skipRestore) {
    stopOnlinePoll();
    if (ytPlayer) { try { ytPlayer.destroy(); } catch (e) { /* ignore */ } ytPlayer = null; }
    const ytHost = $('#ytHost'), spHost = $('#spHost');
    if (ytHost) ytHost.innerHTML = '';
    if (spHost) spHost.innerHTML = '';
    if (state.onlineMode === 'native') {
      try { audioEl.pause(); } catch (e) { /* ignore */ }
      audioEl.removeAttribute('src');
      try { audioEl.load(); } catch (e) { /* ignore */ }
    }
    state.onlineActive = false;
    state.onlinePlaying = false;
    state.onlineMode = null;
    state.onlineItem = null;
    state.onlineQueue = [];
    state.onlineIndex = -1;
    $('#npSource').hidden = true;
    setPlaying(false);
    if (!skipRestore) restoreLocalPlayerUI();
  }
  function restoreLocalPlayerUI() {
    paintMini();
    const t = currentTrack();
    if (t) {
      if (!audioEl.src) {
        audioEl.removeAttribute('crossorigin');
        audioEl.src = urlFor(t);
        try { audioEl.load(); } catch (e) { /* ignore */ }
      }
      updatePlayerMeta(t);
      updateMediaSession(t);
      const cur = audioEl.currentTime || 0;
      const dur = audioEl.duration || t.duration || 0;
      updateNPTimes(cur, dur);
      setSeekValue(dur ? cur / dur : 0);
    } else {
      $('#npTitle').textContent = 'Aucun titre';
      $('#npArtist').textContent = 'Importez votre musique pour commencer';
      $('#npBg').style.removeProperty('--np-glow');
      $('#npBg').style.removeProperty('--np-glow2');
      document.title = 'Auralis — Ta musique, réinventée';
      updateNPTimes(0, 0);
      setSeekValue(0);
    }
    renderQueueList();
  }
  function extractOnlineLinks(text) {
    const parts = String(text || '').split(/\s+/).filter(Boolean);
    const found = [];
    const seen = new Set();
    for (const part of parts) {
      const det = detectOnline(part);
      if (det && !seen.has(det.key)) { seen.add(det.key); found.push(det); }
    }
    return found;
  }
  function playOnline(raw, queue) {
    if (!raw) return;
    let items;
    if (Array.isArray(queue) && queue.length) {
      items = queue.map(x => Object.assign({}, x));
    } else {
      // A single link uses your saved online selection as the play queue when possible,
      // so next/previous always have somewhere to go.
      items = [Object.assign({}, raw)];
      state.online.forEach(s => { if (s.key !== raw.key) items.push(Object.assign({}, s)); });
    }
    items.forEach(it => {
      if (it.source === 'youtube' && it.kind === 'search' && !it.key) it.key = 'youtube:search:' + it.query;
    });
    let idx = items.findIndex(x => x.key === raw.key);
    if (idx < 0) { items.unshift(Object.assign({}, raw)); idx = 0; }
    const target = items[idx];
    if (state.onlineActive && state.onlineItem && state.onlineItem.key === target.key) {
      if (target.source === 'youtube') togglePlay();
      return;
    }
    state.onlineQueue = items;
    state.onlineIndex = idx;
    startOnlineItem(target);
  }
  function startOnlineItem(item) {
    if (!audioEl.paused) audioEl.pause();
    if (state.onlineMode === 'native') {
      audioEl.removeAttribute('src');
      try { audioEl.load(); } catch (e) { /* ignore */ }
    }
    stopOnlinePoll();
    if (ytPlayer) { try { ytPlayer.destroy(); } catch (e) { /* ignore */ } ytPlayer = null; }
    $('#ytHost').innerHTML = '';
    $('#spHost').innerHTML = '';
    state.onlineItem = item;
    state.onlineActive = true;
    state.onlinePlaying = false;
    const canNative = item.source === 'youtube' && item.kind === 'video' && !!item.videoId;
    const bridgeKnownOffline = state.bridge && state.bridge.ok === false;
    state.onlineMode = (canNative && state.bridge && state.bridge.ok === true) ? 'native' : 'iframe';
    setPlaying(false);
    setOnlineBadge(item.source, item.kind);
    setOnlineMeta(item.title || (item.source === 'youtube' ? (item.kind === 'search' ? 'Recherche : ' + item.query : 'Chargement…') : 'Chargement…'), item.artist || '');
    updateNPTimes(0, 0);
    setSeekValue(0);
    paintMini();
    renderQueueList();
    if (item.source === 'spotify') playSpotify(item);
    else if (state.onlineMode === 'native') playYouTubeStream(item);
    else if (canNative && !bridgeKnownOffline) {
      // Bridge status unknown yet: check quickly, then use native stream or fallback.
      refreshBridge(true).then(ok => {
        if (state.onlineItem !== item || !state.onlineActive) return;
        if (ok) {
          state.onlineMode = 'native';
          setOnlineBadge(item.source, item.kind);
          playYouTubeStream(item);
        } else {
          playYouTube(item);
        }
      });
    } else playYouTube(item);
  }

  function playYouTubeStream(item) {
    if (state.onlineItem !== item || !state.onlineActive) return;
    const src = bridgeURL('/stream?v=' + encodeURIComponent(item.videoId) + '&ts=' + Date.now());
    item._streamFailed = false;
    audioEl.setAttribute('crossorigin', 'anonymous');
    audioEl.src = src;
    audioEl.playbackRate = state.speed;
    audioEl.volume = state.muted ? 0 : state.volume;
    audioEl.currentTime = 0;
    initAudioGraph();
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    if ($('#nowPlaying').classList.contains('open')) startViz();
    const p = audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        if (state.onlineItem !== item) return;
        // Direct file playback refused: fall back to the YouTube iframe player.
        if (!item._streamFailed) {
          item._streamFailed = true;
          state.onlineMode = 'iframe';
          try { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); } catch (e) { /* ignore */ }
          setOnlineBadge(item.source, item.kind);
          toast('Flux local indisponible, lecture via le lecteur YouTube.');
          playYouTube(item);
        }
      });
    }
  }
  function stepOnlineQueue(dir) {
    if (!state.onlineQueue.length) return;
    const next = state.onlineIndex + dir;
    if (next < 0) { toast('Début de la file en ligne.'); return; }
    if (next >= state.onlineQueue.length) { toast('Fin de la file en ligne.'); return; }
    state.onlineIndex = next;
    startOnlineItem(state.onlineQueue[next]);
  }
  function onlineNext() {
    const item = state.onlineItem;
    if (!item) return;
    if (state.onlineMode === 'native') { stepOnlineQueue(1); return; }
    if (ytPlayer && (item.kind === 'playlist' || item.kind === 'search') && typeof ytPlayer.nextVideo === 'function') {
      try { ytPlayer.nextVideo(); return; } catch (e) { /* fallback file */ }
    }
    stepOnlineQueue(1);
  }
  function onlinePrev() {
    const item = state.onlineItem;
    if (!item) return;
    if (state.onlineMode === 'native') { stepOnlineQueue(-1); return; }
    if (ytPlayer && (item.kind === 'playlist' || item.kind === 'search') && typeof ytPlayer.previousVideo === 'function') {
      try { ytPlayer.previousVideo(); return; } catch (e) { /* fallback file */ }
    }
    stepOnlineQueue(-1);
  }
  async function playYouTube(item) {
    try {
      await loadYouTubeApi();
    } catch (e) {
      if (state.onlineItem === item) toast('Impossible de charger YouTube. Vérifiez votre connexion.');
      return;
    }
    if (state.onlineItem !== item || !state.onlineActive) return;
    const host = $('#ytHost');
    host.innerHTML = '<div id="ytPlayer"></div>';
    const vars = { autoplay: 1, playsinline: 1, controls: 0, rel: 0, modestbranding: 1 };
    const opts = {
      width: '200', height: '200', playerVars: vars,
      events: {
        onReady: e => {
          if (state.onlineItem !== item) return;
          try { e.target.setVolume(Math.round((state.muted ? 0 : state.volume) * 100)); } catch (_) { /* ignore */ }
          syncYTState(e.target.getPlayerState());
          updateOnlineMetaFromPlayer();
        },
        onStateChange: e => {
          if (state.onlineItem !== item) return;
          syncYTState(e.data);
          if (e.data === 1 || e.data === 2) updateOnlineMetaFromPlayer();
        },
        onError: () => {
          if (state.onlineItem !== item) return;
          toast('Vidéo indisponible ou non lisible ici.');
          setOnlinePlaying(false);
        }
      }
    };
    if (item.kind === 'video') opts.videoId = item.videoId;
    else if (item.kind === 'playlist') { vars.listType = 'playlist'; vars.list = item.list; }
    else if (item.kind === 'search') { vars.listType = 'search'; vars.list = item.query; }
    try { ytPlayer = new window.YT.Player('ytPlayer', opts); }
    catch (e) { toast('Lecteur YouTube indisponible.'); }
  }
  function playSpotify(item) {
    const h = (item.kind === 'track' || item.kind === 'episode') ? 152 : 380;
    const src = 'https://open.spotify.com/embed/' + item.spotifyType + '/' + item.spotifyId + '?utm_source=generator&theme=0';
    $('#spHost').innerHTML = '<iframe src="' + src + '" height="' + h + '" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Lecteur Spotify"></iframe>';
    setOnlineMeta(item.title || 'Spotify', item.artist || '');
    if (!$('#nowPlaying').classList.contains('open')) openNP();
    fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(item.url))
      .then(r => (r && r.ok ? r.json() : null))
      .then(d => {
        if (!d || state.onlineItem !== item) return;
        item.title = d.title || item.title || 'Spotify';
        item.artist = d.provider_name || 'Spotify';
        setOnlineMeta(item.title, item.artist);
        syncSavedMeta(item);
      })
      .catch(() => {});
  }
  function toggleOnline() {
    const item = state.onlineItem;
    if (!item || !state.onlineActive) return;
    if (item.source !== 'youtube') return;
    if (!ytPlayer || typeof ytPlayer.getPlayerState !== 'function') return;
    try {
      const s = ytPlayer.getPlayerState();
      if (s === 1 || s === 3) ytPlayer.pauseVideo();
      else ytPlayer.playVideo();
    } catch (e) { /* ignore */ }
  }
  function onlineSeekTo(pct) {
    const item = state.onlineItem;
    if (!item || item.source !== 'youtube') return;
    if (state.onlineMode === 'native') {
      const dur = audioEl.duration || 0;
      if (!dur || !isFinite(dur)) return;
      audioEl.currentTime = clamp(pct, 0, 1) * dur;
      updateOnlineTimes(audioEl.currentTime, dur);
      return;
    }
    if (!ytPlayer) return;
    try {
      const dur = ytPlayer.getDuration() || 0;
      if (!dur) return;
      ytPlayer.seekTo(clamp(pct, 0, 1) * dur, true);
      updateOnlineTimes(clamp(pct, 0, 1) * dur, dur);
    } catch (e) { /* ignore */ }
  }
  function onlineStep(delta) {
    const item = state.onlineItem;
    if (!item || item.source !== 'youtube') return;
    if (state.onlineMode === 'native') {
      const dur = audioEl.duration || 0;
      if (!dur || !isFinite(dur)) return;
      audioEl.currentTime = clamp((audioEl.currentTime || 0) + delta, 0, Math.max(0, dur - 1));
      return;
    }
    if (!ytPlayer) return;
    try {
      const dur = ytPlayer.getDuration() || 0;
      if (!dur) return;
      const cur = ytPlayer.getCurrentTime() || 0;
      ytPlayer.seekTo(clamp(cur + delta, 2, dur - 1), true);
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ toast */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  /* --------------------------------------------------------------- import */
  function readDuration(file) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const a = new Audio();
      let done = false;
      const finish = d => { if (done) return; done = true; URL.revokeObjectURL(url); resolve(d); };
      a.preload = 'metadata';
      a.src = url;
      a.onloadedmetadata = () => finish(isFinite(a.duration) ? a.duration : 0);
      a.onerror = () => finish(0);
      setTimeout(() => finish(0), 6000);
    });
  }

  function parseFileName(name) {
    let base = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    base = base.replace(/^\s*\d{1,3}[\s.\-–—)]+/, '').trim();
    const parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 2 && parts[0] && parts.slice(1).join(' ').trim()) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    }
    return { artist: 'Artiste inconnu', title: base || name };
  }

  const isAudioFile = f => !!f && ((f.type && f.type.startsWith('audio/')) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|wma)$/i.test(f.name || ''));

  async function scanNativeLibrary() {
    let list = [];
    try {
      const raw = window.AuralisNative.listDeviceAudio();
      if (raw) list = JSON.parse(raw);
    } catch (e) { list = []; }
    if (!Array.isArray(list) || !list.length) {
      toast('Aucun fichier audio trouvé. Autorisez l\'accès à l\'audio puis réessayez.');
      return;
    }
    const existing = new Set(state.tracks.map(t => (t.fileName || '') + '|' + (t.size || 0)));
    const todo = list.filter(it => it && it.name && !existing.has(it.name + '|' + (Number(it.size) || 0)));
    if (!todo.length) { toast('Ces titres sont déjà dans la bibliothèque.'); return; }
    const files = [];
    let done = 0;
    for (const it of todo) {
      const name = String(it.name);
      const key = name + '|' + (Number(it.size) || 0);
      if (existing.has(key)) continue;
      const base = (window.AuralisNative && typeof window.AuralisNative.localFileBase === 'function')
        ? window.AuralisNative.localFileBase() : bridgeBase();
      try {
        const res = await fetchWithTimeout(base + '/localfile?id=' + encodeURIComponent(it.id), {}, 30000);
        if (res.ok) {
          const blob = await res.blob();
          const type = it.type || blob.type || 'audio/mpeg';
          files.push(new File([blob], name, { type }));
          existing.add(key);
        }
      } catch (e) { /* fichier illisible */ }
      done++;
      if (done % 15 === 0) toast('Analyse ' + done + '/' + todo.length + '…');
    }
    if (!files.length) { toast('Aucun fichier audio lisible trouvé.'); return; }
    await importFiles(files);
  }

  async function scanFolder() {
    if (window.AuralisNative && typeof window.AuralisNative.listDeviceAudio === 'function') {
      await scanNativeLibrary();
      return;
    }
    if (typeof window.showDirectoryPicker !== 'function') { $('#folderInput').click(); return; }
    let dir;
    try {
      toast('Choisissez le dossier Musique de votre téléphone.');
      dir = await window.showDirectoryPicker({ id: 'auralis-music', mode: 'read' });
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      $('#folderInput').click();
      return;
    }
    toast('Analyse du dossier…');
    const files = [];
    async function walk(handle, depth) {
      if (depth > 6) return;
      for await (const [name, entry] of handle.entries()) {
        if (name.startsWith('.')) continue;
        if (entry.kind === 'file') {
          try { const f = await entry.getFile(); if (isAudioFile(f)) files.push(f); } catch (e) { /* fichier illisible */ }
        } else if (entry.kind === 'directory') {
          await walk(entry, depth + 1);
        }
      }
    }
    try { await walk(dir, 0); } catch (e) { console.warn('Analyse partielle', e); }
    if (!files.length) { toast('Aucun fichier audio trouvé dans ce dossier.'); return; }
    importFiles(files);
  }

  async function importFiles(fileList) {
    const audioFiles = [...fileList].filter(isAudioFile);
    if (!audioFiles.length) { toast('Aucun fichier audio reconnu.'); return; }
    const existing = new Set(state.tracks.map(t => (t.fileName || '') + '|' + (t.size || 0)));
    const files = audioFiles.filter(f => !existing.has((f.name || '') + '|' + (f.size || 0)));
    if (!files.length) { toast('Ces titres sont déjà dans la bibliothèque.'); return; }
    toast('Import de ' + plural(files.length, 'fichier') + '…');
    let added = 0, failed = 0;
    for (const file of files) {
      try {
        const meta = parseFileName(file.name);
        const duration = await readDuration(file);
        const record = {
          id: uid(), title: meta.title, artist: meta.artist, album: 'Import local',
          fileName: file.name, size: file.size, type: file.type, duration,
          addedAt: Date.now(), blob: file
        };
        await idbPut(record);
        state.tracks.push(record);
        added++;
      } catch (e) {
        console.warn(e);
        failed++;
      }
    }
    if (added) {
      saveSettings();
      renderSidebar();
      renderView();
      toast(added + (added > 1 ? ' titres importés.' : ' titre importé.') + (failed ? ' ' + failed + ' échec(s).' : ''));
    } else {
      toast('Import impossible : stockage indisponible.');
    }
  }

  /* ------------------------------------------------------------------ delete */
  async function deleteTrack(id) {
    const track = trackById(id);
    if (!track) return;
    if (!window.confirm('Supprimer « ' + track.title + ' » de la bibliothèque ?')) return;
    const wasCurrent = state.currentId === id;
    try { await idbDelete(id); } catch (e) { console.warn(e); }
    cleanupTrack(track);
    state.tracks = state.tracks.filter(t => t.id !== id);
    state.favorites = state.favorites.filter(f => f !== id);
    state.recent = state.recent.filter(r => r !== id);
    delete state.playCounts[id];
    state.queue = state.queue.filter(q => q !== id);
    state.playlists.forEach(pl => { pl.trackIds = pl.trackIds.filter(t => t !== id); });
    if (wasCurrent) {
      state.currentId = null;
      state.queue = [];
      state.queueIndex = -1;
      audioEl.pause();
      audioEl.removeAttribute('src');
      setPlaying(false);
      $('#miniTitle').textContent = 'Aucun titre';
      $('#miniArtist').textContent = 'Importez votre musique';
      paintCover($('#miniCover'), null);
      $('#npTitle').textContent = 'Aucun titre';
      $('#npArtist').textContent = 'Importez votre musique pour commencer';
      document.title = 'Auralis — Ta musique, réinventée';
    }
    saveSettings();
    updatePlayingRows();
    renderSidebar();
    renderQueueList();
    renderView();
    toast('Titre supprimé.');
    closeMenu();
  }

  /* --------------------------------------------------------------- playlists */
  function newPlaylist(name, trackId) {
    const clean = name.trim();
    if (!clean) { toast('Donnez un nom à la playlist.'); return; }
    const pl = { id: 'p' + uid(), name: clean, color: paletteFor(clean + Date.now()), trackIds: trackId ? [trackId] : [], createdAt: Date.now() };
    state.playlists.push(pl);
    saveSettings();
    renderSidebar();
    if (state.view === 'playlists') renderView();
    toast('Playlist « ' + pl.name + ' » créée.');
    closeMenu();
  }

  function addToPlaylist(trackId, pid) {
    const pl = state.playlists.find(p => p.id === pid);
    if (!pl) return;
    if (pl.trackIds.includes(trackId)) { toast('Déjà dans « ' + pl.name + ' ».'); closeMenu(); return; }
    pl.trackIds.push(trackId);
    saveSettings();
    toast('Ajouté à « ' + pl.name + ' ».');
    closeMenu();
    if (state.view === 'playlist' && state.playlistId === pid) renderView();
  }

  function openPlaylist(id) {
    state.view = 'playlist';
    state.playlistId = id;
    state.query = '';
    $('#searchInput').value = '';
    renderSidebar();
    renderView();
    setNav();
    $('#main').scrollTop = 0;
  }

  /* ------------------------------------------------------------------ EQ save */
  function setEqPreset(name) {
    if (!EQ_PRESETS[name]) return;
    state.eq.preset = name;
    state.eq.gains = [...EQ_PRESETS[name]];
    state.eq.enabled = true;
    applyEQ();
    renderEQ();
    saveSettings();
  }

  /* ------------------------------------------------------------------ render */
  function updateNPTimes(cur, dur) {
    $('#curTime').textContent = fmtTime(cur);
    $('#durTime').textContent = fmtTime(dur);
    $('#curTimeBig').textContent = fmtTime(cur);
    $('#durTimeBig').textContent = fmtTime(dur);
  }
  function setSeekValue(pct) {
    const v = Math.round(clamp(pct, 0, 1) * 1000);
    ['#seek', '#seekBig'].forEach(sel => {
      const el = $(sel);
      if (el && document.activeElement !== el) el.value = v;
      setRangeFill(el, v / 10);
    });
  }

  /* ------------------------------------------------------------------ events */
  function handleAction(action, el) {
    switch (action) {
      case 'import': $('#fileInput').click(); break;
      case 'scan-folder': scanFolder(); break;
      case 'install-pwa': promptInstall(); break;
      case 'toggle-play': togglePlay(); break;
      case 'prev': if (state.onlineActive) onlinePrev(); else playPrev(); break;
      case 'next': if (state.onlineActive) onlineNext(); else playNext(false); break;
      case 'toggle-shuffle':
        if (state.onlineActive) { toast('Aléatoire indisponible en lecture en ligne.'); break; }
        state.shuffle = !state.shuffle;
        $$('#btnShuffle, #npShuffle').forEach(b => b.classList.toggle('on', state.shuffle));
        saveSettings();
        toast(state.shuffle ? 'Lecture aléatoire activée.' : 'Lecture aléatoire désactivée.');
        break;
      case 'toggle-repeat': {
        if (state.onlineActive) { toast('Répétition indisponible en lecture en ligne.'); break; }
        const order = ['off', 'all', 'one'];
        state.repeat = order[(order.indexOf(state.repeat) + 1) % 3];
        $$('#btnRepeat, #npRepeat').forEach(b => {
          b.classList.toggle('on', state.repeat !== 'off');
          b.title = state.repeat === 'one' ? 'Répéter le titre' : state.repeat === 'all' ? 'Répéter tout' : 'Répéter';
        });
        saveSettings();
        toast(state.repeat === 'one' ? 'Répéter le titre.' : state.repeat === 'all' ? 'Répéter la file.' : 'Répétition désactivée.');
        break;
      }
      case 'favorite': {
        const id = el.dataset.id;
        if (!id) break;
        if (isFav(id)) {
          state.favorites = state.favorites.filter(f => f !== id);
          toast('Retiré des favoris.');
        } else {
          state.favorites.push(id);
          toast('Ajouté aux favoris.');
        }
        saveSettings();
        paintMini();
        const row = el.closest('.track');
        if (row) {
          row.querySelector('.heart-btn')?.classList.toggle('on', isFav(id));
        }
        if (state.view === 'favorites') renderView();
        break;
      }
      case 'favorite-current': {
        if (state.onlineActive) { toggleSaveOnline(); break; }
        if (!state.currentId) { toast('Aucun titre en lecture.'); break; }
        if (isFav(state.currentId)) {
          state.favorites = state.favorites.filter(f => f !== state.currentId);
          toast('Retiré des favoris.');
        } else {
          state.favorites.push(state.currentId);
          toast('Ajouté aux favoris.');
        }
        saveSettings();
        paintMini();
        updatePlayingRows();
        break;
      }
      case 'track-menu': {
        const r = el.getBoundingClientRect();
        openMenu(r.left - 170, r.bottom + 6, el.dataset.id);
        break;
      }
      case 'play-card': {
        const id = el.dataset.id;
        if (!id) break;
        const list = getViewTracks();
        const ctx = list.some(t => t.id === id) ? list.map(t => t.id) : [id];
        playTrack(id, ctx);
        closeMenu();
        break;
      }
      case 'add-next': {
        const id = el.dataset.id;
        if (!state.queue.length || state.currentId === null) { playTrack(id, [id]); }
        else {
          state.queue.splice(state.queueIndex + 1, 0, id);
          renderQueueList();
          toast('Sera lu ensuite.');
        }
        closeMenu();
        break;
      }
      case 'add-queue': {
        const id = el.dataset.id;
        if (!state.queue.length) state.queue = state.currentId ? [state.currentId] : [];
        state.queue.push(id);
        renderQueueList();
        toast('Ajouté à la file d\'attente.');
        closeMenu();
        break;
      }
      case 'pick-playlist': playlistPicker(el.dataset.id); break;
      case 'add-to-playlist': addToPlaylist(el.dataset.id, el.dataset.pid); break;
      case 'new-playlist-add': {
        const trackId = el.dataset.id;
        closeMenu();
        openModal({
          title: 'Nouvelle playlist', sub: 'Le titre y sera ajouté automatiquement.', placeholder: 'Ex. Route de nuit',
          confirm: 'Créer', onConfirm: name => { if (!name) return false; newPlaylist(name, trackId); }
        });
        break;
      }
      case 'new-playlist':
        openModal({ title: 'Nouvelle playlist', sub: 'Donnez un nom à votre playlist.', placeholder: 'Ex. Nuits d\'Alger', confirm: 'Créer', onConfirm: name => { if (!name) return false; newPlaylist(name); } });
        break;
      case 'open-playlist': if (el.dataset.id) openPlaylist(el.dataset.id); break;
      case 'play-playlist': {
        const pl = state.playlists.find(p => p.id === el.dataset.id);
        if (!pl || !pl.trackIds.length) { toast('Playlist vide.'); break; }
        const ids = pl.trackIds.filter(id => trackById(id));
        if (!ids.length) break;
        playTrack(ids[0], ids);
        break;
      }
      case 'shuffle-playlist': {
        const pl = state.playlists.find(p => p.id === el.dataset.id);
        if (!pl) break;
        const ids = [...pl.trackIds].filter(id => trackById(id)).sort(() => Math.random() - 0.5);
        if (!ids.length) { toast('Playlist vide.'); break; }
        playTrack(ids[0], ids);
        break;
      }
      case 'rename-playlist': {
        const pl = state.playlists.find(p => p.id === el.dataset.id);
        if (!pl) break;
        openModal({
          title: 'Renommer la playlist', sub: 'Choisissez un nouveau nom.', value: pl.name, confirm: 'Enregistrer',
          onConfirm: name => {
            if (!name) return false;
            pl.name = name; saveSettings(); renderSidebar(); renderView(); toast('Playlist renommée.');
          }
        });
        break;
      }
      case 'delete-playlist': {
        const pl = state.playlists.find(p => p.id === el.dataset.id);
        if (!pl) break;
        if (!window.confirm('Supprimer la playlist « ' + pl.name + ' » ?')) break;
        state.playlists = state.playlists.filter(p => p.id !== pl.id);
        saveSettings();
        if (state.view === 'playlist' && state.playlistId === pl.id) navigate('playlists');
        else { renderSidebar(); renderView(); }
        toast('Playlist supprimée.');
        break;
      }
      case 'shuffle-all': {
        if (!state.tracks.length) { toast('Importez d\'abord des titres.'); break; }
        const ids = state.tracks.map(t => t.id).sort(() => Math.random() - 0.5);
        playTrack(ids[0], ids);
        break;
      }
      case 'play-artist': {
        const artist = el.dataset.artist;
        const list = state.tracks.filter(t => t.artist === artist).map(t => t.id);
        if (list.length) playTrack(list[0], list);
        break;
      }
      case 'open-eq': openNP('eq'); break;
      case 'open-queue': openNP('queue'); break;
      case 'sleep': openNP('tools'); break;
      case 'expand': openNP(); break;
      case 'collapse': closeNP(); break;
      case 'close-np': closeNP(); break;
      case 'toggle-mute':
        state.muted = !state.muted;
        applyVolume();
        saveSettings();
        break;
      case 'toggle-eq':
        state.eq.enabled = !state.eq.enabled;
        applyEQ();
        renderEQ();
        saveSettings();
        break;
      case 'toggle-enhance':
        state.enhance = state.enhance === false;
        applyEnhance();
        saveSettings();
        toast(state.enhance ? 'Amélioration auto activée.' : 'Amélioration auto désactivée.');
        break;
      case 'sleep-set':
        setSleep(Number(el.dataset.min));
        break;
      case 'speed': {
        state.speed = Number(el.dataset.speed);
        audioEl.playbackRate = state.speed;
        $$('#speedRow .chip').forEach(c => c.classList.toggle('on', Number(c.dataset.speed) === state.speed));
        saveSettings();
        toast('Vitesse : ' + String(state.speed).replace('.', ',') + '×.');
        break;
      }
      case 'clear-queue':
        state.queue = state.currentId ? [state.currentId] : [];
        state.queueIndex = state.queue.length ? 0 : -1;
        renderQueueList();
        toast('File d\'attente vidée.');
        break;
      case 'queue-play': {
        const idx = Number(el.dataset.index);
        playQueueIndex(idx);
        break;
      }
      case 'queue-remove': {
        const idx = Number(el.dataset.index);
        removeFromQueue(idx);
        break;
      }
      case 'delete-track': deleteTrack(el.dataset.id); break;
      case 'online-play': {
        const input = $('#onlineInput');
        const text = (input ? input.value : '').trim();
        if (!text) { toast('Collez un lien YouTube ou Spotify ou tapez une recherche.'); break; }
        const links = extractOnlineLinks(text);
        if (links.length) {
          if (input) input.value = '';
          state.onlineQuery = '';
          playOnline(links[0], links);
        } else {
          state.onlineQuery = text;
          searchYouTube(text);
        }
        break;
      }
      case 'online-download': {
        const input = $('#onlineInput');
        const text = (input ? input.value : '').trim();
        let det = text ? detectOnline(text) : null;
        if (text && !det) { toast('Collez un lien YouTube valide pour télécharger.'); break; }
        if (det && (det.source !== 'youtube' || !det.videoId)) { toast('Le téléchargement est réservé aux vidéos YouTube.'); break; }
        if (!det) {
          const cur = state.onlineItem;
          if (cur && cur.source === 'youtube' && cur.videoId && cur.url) det = cur;
        }
        if (!det) { toast('Collez un lien de vidéo YouTube puis touchez Télécharger.'); break; }
        downloadYouTube(det.url);
        break;
      }
      case 'yt-download': {
        const found = findYtResult(el.dataset.id);
        if (found) downloadYouTube(found.it.url, found.it.title);
        break;
      }
      case 'yt-download-all':
        if (!state.ytResults.length) { toast('Aucun résultat YouTube à télécharger.'); break; }
        downloadMany(state.ytResults);
        break;
      case 'search-yt-download-all':
        if (!state.searchYt.length) { toast('Aucun résultat YouTube à télécharger.'); break; }
        downloadMany(state.searchYt);
        break;
      case 'saved-download-all': {
        const list = state.online.filter(s => s.source === 'youtube' && s.url);
        if (!list.length) { toast('Aucun lien YouTube enregistré.'); break; }
        downloadMany(list);
        break;
      }
      case 'saved-download': {
        const it = state.online.find(s => s.key === el.dataset.key);
        if (it && it.source === 'youtube' && it.url) downloadYouTube(it.url);
        break;
      }
      case 'bridge-check':
        refreshBridge(true).then(ok => toast(ok ? 'Pont local connecté.' : 'Pont local hors ligne : lancez le serveur dans Termux.'));
        break;
      case 'dl-dismiss':
        delete state.dlJobs[el.dataset.id];
        updateDlPanel();
        break;
      case 'online-paste': {
        if (!navigator.clipboard || !navigator.clipboard.readText) { toast('Presse-papiers indisponible. Collez avec un appui long.'); break; }
        navigator.clipboard.readText().then(text => {
          const input = $('#onlineInput');
          if (input) input.value = (text || '').trim();
          if (detectOnline(text)) handleAction('online-play', input);
          else toast('Aucun lien YouTube ou Spotify dans le presse-papiers.');
        }).catch(() => toast('Accès au presse-papiers refusé. Collez le lien manuellement.'));
        break;
      }
      case 'online-focus': {
        const input = $('#onlineInput');
        if (input) { input.focus(); input.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        break;
      }
      case 'online-play-link': {
        const det = detectOnline(el.dataset.url || '');
        if (det) playOnline(det);
        else toast('Lien non reconnu.');
        break;
      }
      case 'online-open': {
        const saved = state.online;
        const it = saved.find(s => s.key === el.dataset.key);
        if (it) playOnline(it, saved);
        break;
      }
      case 'online-delete': {
        const key = el.dataset.key;
        state.online = state.online.filter(s => s.key !== key);
        saveSettings();
        if (state.onlineItem && state.onlineItem.key === key) updateSaveBtn();
        if (state.view === 'online') renderView();
        toast('Retiré de ma sélection.');
        break;
      }
      case 'online-close': stopOnline(); break;
      case 'online-toggle': toggleOnline(); break;
      case 'online-save': toggleSaveOnline(); break;
      case 'online-queue-play': {
        const idx = Number(el.dataset.index);
        if (idx >= 0 && idx < state.onlineQueue.length) {
          state.onlineIndex = idx;
          startOnlineItem(state.onlineQueue[idx]);
        }
        break;
      }
      case 'online-queue-remove': {
        const idx = Number(el.dataset.index);
        if (idx < 0 || idx >= state.onlineQueue.length) break;
        const wasCurrent = idx === state.onlineIndex;
        state.onlineQueue.splice(idx, 1);
        if (idx < state.onlineIndex) state.onlineIndex--;
        if (!state.onlineQueue.length) { stopOnline(); break; }
        if (wasCurrent) {
          state.onlineIndex = clamp(state.onlineIndex, 0, state.onlineQueue.length - 1);
          startOnlineItem(state.onlineQueue[state.onlineIndex]);
        } else {
          renderQueueList();
        }
        break;
      }
      case 'online-prev': onlinePrev(); break;
      case 'online-next': onlineNext(); break;
      case 'save-yt-key': {
        const input = $('#ytKeyInput');
        const key = input ? input.value.trim() : '';
        if (key.length < 20) { toast('Clé API invalide ou trop courte.'); break; }
        state.ytKey = key;
        saveSettings();
        state.ytResults = [];
        renderView();
        toast('Recherche YouTube activée.');
        break;
      }
      case 'clear-yt-key':
        state.ytKey = '';
        state.ytResults = [];
        saveSettings();
        renderView();
        toast('Clé API retirée.');
        break;
      case 'yt-play': {
        const found = findYtResult(el.dataset.id);
        if (found) playOnline(found.it, found.list);
        break;
      }
      case 'yt-play-all':
        if (state.ytResults.length) playOnline(state.ytResults[0], state.ytResults);
        break;
      case 'yt-save': {
        const found = findYtResult(el.dataset.id);
        const it = found && found.it;
        if (!it) break;
        if (isOnlineSaved(it)) { toast('Déjà dans ma sélection.'); break; }
        saveOnlineItem(it);
        saveSettings();
        renderView();
        toast('Enregistré dans ma sélection en ligne.');
        break;
      }
      case 'yt-save-all': {
        let added = 0;
        state.ytResults.forEach(it => { if (saveOnlineItem(it)) added++; });
        if (!added) { toast('Tous les résultats sont déjà enregistrés.'); break; }
        saveSettings();
        renderView();
        toast(plural(added, 'lien') + ' enregistré' + (added > 1 ? 's' : '') + '.');
        break;
      }
      case 'yt-clear':
        state.ytResults = [];
        renderView();
        break;
      case 'modal-cancel': closeModal(); break;
      case 'modal-confirm': confirmModal(); break;
    }
  }

  function removeFromQueue(idx) {
    const id = state.queue[idx];
    if (!id) return;
    const isCurrent = state.currentId === id;
    state.queue.splice(idx, 1);
    if (idx < state.queueIndex) state.queueIndex--;
    if (isCurrent) {
      if (state.queue.length) {
        state.queueIndex = clamp(state.queueIndex, 0, state.queue.length - 1);
        startTrack(trackById(state.queue[state.queueIndex]), state.queue);
      } else {
        audioEl.pause();
        state.currentId = null;
        setPlaying(false);
        paintMini();
        updatePlayingRows();
      }
    } else if (state.queueIndex >= state.queue.length) {
      state.queueIndex = state.queue.length - 1;
    }
    renderQueueList();
  }

  /* ------------------------------------------------------------- NP open/close */
  function openNP(tab) {
    if (tab) switchNPTab(tab);
    $('#nowPlaying').classList.add('open');
    $('#nowPlaying').setAttribute('aria-hidden', 'false');
    if (!state.onlineActive) startViz();
    if (state.npTab === 'queue') renderQueueList();
    if (state.npTab === 'eq') renderEQ();
    if (state.npTab === 'tools') updateSleepUI();
  }
  function closeNP() {
    $('#nowPlaying').classList.remove('open');
    $('#nowPlaying').setAttribute('aria-hidden', 'true');
    stopViz();
  }
  function switchNPTab(tab) {
    state.npTab = tab;
    $$('.np-tab').forEach(b => {
      const on = b.dataset.npTab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.np-panel').forEach(p => p.classList.toggle('on', p.dataset.panel === tab));
    if (tab === 'queue') renderQueueList();
    if (tab === 'eq') renderEQ();
    if (tab === 'tools') updateSleepUI();
  }

  /* -------------------------------------------------------------- delegation */
  document.addEventListener('click', e => {
    if ($('#menu').classList.contains('open') && !e.target.closest('#menu') && !e.target.closest('[data-action="track-menu"]')) {
      closeMenu();
    }
    if (e.target.closest('[data-accent]')) {
      const id = e.target.closest('[data-accent]').dataset.accent;
      if (ACCENTS[id]) {
        state.accent = id;
        applyAccent();
        renderAccentPicker();
        saveSettings();
      }
      return;
    }
    if (e.target.closest('[data-nav]')) {
      e.preventDefault();
      navigate(e.target.closest('[data-nav]').dataset.nav);
      return;
    }
    const npTab = e.target.closest('[data-np-tab]');
    if (npTab) { switchNPTab(npTab.dataset.npTab); return; }

    const filterChip = e.target.closest('[data-filter]');
    if (filterChip) { state.filter = filterChip.dataset.filter; renderView(); return; }

    const preset = e.target.closest('[data-preset]');
    if (preset) { setEqPreset(preset.dataset.preset); return; }

    const actionEl = e.target.closest('[data-action]');
    if (actionEl) {
      const inMenu = !!actionEl.closest('#menu');
      const keepMenu = ['pick-playlist', 'new-playlist-add', 'track-menu'].includes(actionEl.dataset.action);
      handleAction(actionEl.dataset.action, actionEl);
      if (inMenu && !keepMenu) closeMenu();
      return;
    }

    const row = e.target.closest('.track[data-id]');
    if (row) {
      const list = getViewTracks();
      const ids = list.map(t => t.id);
      if (ids.includes(row.dataset.id)) playTrack(row.dataset.id, ids);
      else playTrack(row.dataset.id, [row.dataset.id]);
      return;
    }

    if (!e.target.closest('#menu') && !e.target.closest('[data-action="track-menu"]')) closeMenu();
  });

  document.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea, select')) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"]')) {
      e.preventDefault();
      e.target.click();
      return;
    }
    switch (e.code) {
      case 'Space': e.preventDefault(); togglePlay(); break;
      case 'ArrowRight':
        if (state.onlineActive) { onlineStep(5); break; }
        if (audioEl.duration) audioEl.currentTime = Math.min(audioEl.duration, audioEl.currentTime + 5);
        break;
      case 'ArrowLeft':
        if (state.onlineActive) { onlineStep(-5); break; }
        if (audioEl.duration) audioEl.currentTime = Math.max(0, audioEl.currentTime - 5);
        break;
      case 'KeyM': handleAction('toggle-mute'); break;
      case 'KeyS': handleAction('toggle-shuffle'); break;
      case 'KeyF': handleAction('favorite-current'); break;
      case 'Escape': closeMenu(); closeModal(); closeNP(); break;
    }
  });

  $('#searchInput').addEventListener('input', e => {
    const q = e.target.value;
    const det = detectOnline(q);
    if (det) {
      e.target.value = '';
      state.query = '';
      navigate('online');
      playOnline(det);
      return;
    }
    state.query = q;
    if (q.trim()) {
      state.view = 'search';
      closeMenu();
      renderView();
      setNav();
      scheduleSearchViewYouTube(q);
    } else {
      clearTimeout(searchYtTimer);
      state.view = 'home';
      renderView();
      setNav();
    }
  });

  $('#fileInput').addEventListener('change', e => {
    if (e.target.files && e.target.files.length) importFiles(e.target.files);
    e.target.value = '';
  });
  const folderInput = $('#folderInput');
  if (folderInput) folderInput.addEventListener('change', e => {
    if (e.target.files && e.target.files.length) importFiles(e.target.files);
    e.target.value = '';
  });

  /* drag & drop */
  ['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) {
      e.preventDefault();
      document.body.classList.add('dragging');
    }
  }));
  document.addEventListener('dragleave', e => {
    if (!e.relatedTarget) document.body.classList.remove('dragging');
  });
  document.addEventListener('drop', e => {
    if (e.dataTransfer && e.dataTransfer.files.length) {
      e.preventDefault();
      importFiles(e.dataTransfer.files);
      document.body.classList.remove('dragging');
    }
  });

  /* audio events */
  audioEl.addEventListener('play', () => setPlaying(true));
  audioEl.addEventListener('pause', () => setPlaying(false));
  audioEl.addEventListener('ended', () => {
    if (state.onlineActive) {
      if (state.onlineMode !== 'native') return;
      if (state.repeat === 'one') { audioEl.currentTime = 0; audioEl.play().catch(() => {}); return; }
      if (state.onlineIndex + 1 < state.onlineQueue.length) { stepOnlineQueue(1); return; }
      if (state.repeat === 'all' && state.onlineQueue.length) { state.onlineIndex = 0; startOnlineItem(state.onlineQueue[0]); return; }
      setOnlinePlaying(false);
      return;
    }
    playNext(true);
  });
  audioEl.addEventListener('timeupdate', () => {
    const dur = audioEl.duration || 0;
    const cur = audioEl.currentTime || 0;
    updateNPTimes(cur, dur);
    setSeekValue(dur ? cur / dur : 0);
  });
  audioEl.addEventListener('loadedmetadata', () => {
    updateNPTimes(0, audioEl.duration || 0);
  });
  audioEl.addEventListener('error', () => {
    if (!audioEl.src) return;
    if (state.onlineActive) {
      if (state.onlineMode !== 'native') return;
      const item = state.onlineItem;
      if (!item || item._streamFailed) {
        toast('Flux YouTube interrompu. Vérifiez le pont local.');
        setOnlinePlaying(false);
        return;
      }
      item._streamFailed = true;
      state.onlineMode = 'iframe';
      try { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); } catch (e) { /* ignore */ }
      setOnlineBadge(item.source, item.kind);
      toast('Flux local interrompu, lecture via le lecteur YouTube.');
      playYouTube(item);
      return;
    }
    toast('Format audio non pris en charge.');
  });

  function bindSeek(el) {
    el.addEventListener('input', () => {
      const pct = Number(el.value) / 1000;
      if (state.onlineActive) {
        onlineSeekTo(pct);
        setRangeFill(el, pct * 100);
        return;
      }
      if (!audioEl.duration) return;
      audioEl.currentTime = pct * audioEl.duration;
      updateNPTimes(audioEl.currentTime, audioEl.duration);
      setSeekValue(pct);
    });
  }
  bindSeek($('#seek'));
  bindSeek($('#seekBig'));

  $('#volume').addEventListener('input', e => {
    state.volume = Number(e.target.value);
    state.muted = state.volume === 0;
    applyVolume();
    saveSettings();
  });

  /* modal enter key */
  $('#modalInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') confirmModal();
    if (e.key === 'Escape') closeModal();
  });
  $('#modal').addEventListener('click', e => {
    if (e.target.id === 'modal') closeModal();
  });

  /* media session actions */
  function initMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => { if (state.onlineActive) onlinePrev(); else playPrev(); });
      navigator.mediaSession.setActionHandler('nexttrack', () => { if (state.onlineActive) onlineNext(); else playNext(false); });
      navigator.mediaSession.setActionHandler('seekto', d => {
        if (state.onlineActive) {
          if (state.onlineMode === 'native') {
            const dur = audioEl.duration || 0;
            if (dur && isFinite(dur)) audioEl.currentTime = clamp(d.seekTime || 0, 0, dur);
            return;
          }
          if (ytPlayer && typeof ytPlayer.seekTo === 'function') { try { ytPlayer.seekTo(d.seekTime, true); } catch (e) { /* ignore */ } }
          return;
        }
        if (d.fastSeek && 'fastSeek' in audioEl) audioEl.fastSeek(d.seekTime);
        else audioEl.currentTime = d.seekTime;
      });
      navigator.mediaSession.setActionHandler('seekbackward', d => {
        const off = (d && d.seekOffset) || 10;
        if (state.onlineActive) { if (state.onlineMode === 'native') onlineStep(-off); return; }
        if (audioEl.duration) audioEl.currentTime = Math.max(0, audioEl.currentTime - off);
      });
      navigator.mediaSession.setActionHandler('seekforward', d => {
        const off = (d && d.seekOffset) || 10;
        if (state.onlineActive) { if (state.onlineMode === 'native') onlineStep(off); return; }
        if (audioEl.duration) audioEl.currentTime = Math.min(audioEl.duration, audioEl.currentTime + off);
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        if (state.onlineActive) stopOnline();
        else if (!audioEl.paused) audioEl.pause();
      });
    } catch (e) { /* unsupported */ }
  }

  /* accents */
  function applyAccent() {
    const [a, b] = ACCENTS[state.accent] || ACCENTS.violet;
    const root = document.documentElement;
    root.style.setProperty('--accent', a);
    root.style.setProperty('--accent-2', b);
    root.style.setProperty('--accent-soft', hexA(a, 0.16));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#07070f');
  }

  /* visualizer */
  let vizRAF = null, vizRunning = false;
  function drawViz() {
    const canvas = $('#viz');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    const bars = 48;
    const gap = 3;
    const bw = Math.max(2, (w - gap * (bars - 1)) / bars);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#8b5cf6';
    const accent2 = getComputedStyle(document.documentElement).getPropertyValue('--accent-2').trim() || '#22d3ee';
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, accent2);
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < bars; i++) {
      const v = data[Math.floor(i * (data.length * 0.55) / bars)] / 255;
      const bh = Math.max(2, v * h * 0.95);
      const x = i * (bw + gap);
      const y = h - bh;
      const r = Math.min(2.5, bw / 2);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, r);
      else ctx.rect(x, y, bw, bh);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function vizLoop() {
    if (!vizRunning) return;
    drawViz();
    vizRAF = requestAnimationFrame(vizLoop);
  }
  function startViz() {
    if (vizRunning) return;
    vizRunning = true;
    vizLoop();
  }
  function stopViz() {
    vizRunning = false;
    if (vizRAF) { cancelAnimationFrame(vizRAF); vizRAF = null; }
  }

  /* PWA install */
  let deferredInstall = null;
  function initPWAInstall() {
    const btn = $('#installBtn');
    if (!btn) return;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    btn.hidden = standalone;
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstall = e;
      btn.hidden = false;
    });
    window.addEventListener('appinstalled', () => {
      deferredInstall = null;
      btn.hidden = true;
      toast('Auralis installée. Bonne écoute !');
    });
  }
  async function promptInstall() {
    const btn = $('#installBtn');
    if (deferredInstall) {
      try {
        deferredInstall.prompt();
        const choice = await deferredInstall.userChoice;
        if (choice && choice.outcome === 'accepted') toast('Installation lancée…');
        deferredInstall = null;
        if (btn) btn.hidden = true;
        return;
      } catch (e) { /* fallback */ }
    }
    if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) {
      toast('Auralis est déjà installée.');
      return;
    }
    toast('Menu du navigateur → « Ajouter à l\'écran d\'accueil ».');
  }

  /* ------------------------------------------------------------------ init */
  async function init() {
    loadSettings();
    refreshBridge(true);
    applyAccent();
    applyEnhance();
    renderAccentPicker();
    renderSidebar();
    initPWAInstall();
    applyVolume();
    $('#volume').value = state.volume;
    setRangeFill($('#volume'), state.volume * 100);
    $$('#btnShuffle, #npShuffle').forEach(b => b.classList.toggle('on', state.shuffle));
    $$('#btnRepeat, #npRepeat').forEach(b => b.classList.toggle('on', state.repeat !== 'off'));
    if (state.repeat === 'one') $$('#btnRepeat, #npRepeat').forEach(b => b.title = 'Répéter le titre');
    $$('#speedRow .chip').forEach(c => c.classList.toggle('on', Number(c.dataset.speed) === state.speed));
    renderView();
    setNav();
    paintMini();
    initMediaSession();

    try {
      const saved = await idbAll();
      saved.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      state.tracks = saved;
      // drop dangling references
      const ids = new Set(state.tracks.map(t => t.id));
      state.favorites = state.favorites.filter(id => ids.has(id));
      state.recent = state.recent.filter(id => ids.has(id));
      Object.keys(state.playCounts).forEach(id => { if (!ids.has(id)) delete state.playCounts[id]; });
      state.playlists.forEach(pl => { pl.trackIds = pl.trackIds.filter(id => ids.has(id)); });
      renderView();
      renderSidebar();
      if (state.tracks.length) toast(plural(state.tracks.length, 'titre') + ' dans votre bibliothèque.');
    } catch (e) {
      console.warn('Bibliothèque indisponible', e);
      toast('Stockage local indisponible sur ce navigateur.');
    }

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').then(reg => {
        reg.update().catch(() => {});
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      }).catch(() => {});
      let swReloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || swReloaded) return;
        swReloaded = true;
        location.reload();
      });
    }
  }

  init();
})();
(() => {
  'use strict';

  const CLIENT_ID = '9eb8702a0dfb4c70a81441496d1a6d7d';
  const REDIRECT_URI = window.location.origin + window.location.pathname;
  const SCOPES = [
    'user-read-playback-state',
    'user-read-currently-playing',
    'user-modify-playback-state',
    'user-library-read',
    'user-library-modify',
    'playlist-read-private',
    'playlist-read-collaborative',
  ].join(' ');

  const STORE_TOKEN = 'pb_auto_spotify_token';
  const STORE_PKCE = 'pb_auto_spotify_pkce';
  const STORE_CITY = 'pb_auto_city';

  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------- Toast ----------------
  let toastTimer = null;
  function toast(msg, kind = '') {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 3200);
  }

  // ---------------- Clock ----------------
  const dateFmt = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  function updateClock() {
    const now = new Date();
    const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const sec = String(now.getSeconds()).padStart(2, '0');
    $('clockHM').textContent = hm;
    $('clockSec').textContent = sec;
    $('clockDate').textContent = dateFmt.format(now);
    $('nightClock').textContent = hm;
  }
  updateClock();
  setInterval(updateClock, 1000);

  // ---------------- Wake Lock, Night, Fullscreen ----------------
  let wakeLock = null;
  let wantWake = true;
  async function syncWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (wantWake && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock.request('screen');
      } else if (!wantWake && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (_) {}
  }
  document.addEventListener('visibilitychange', syncWakeLock);
  syncWakeLock();

  $('wakeBtn').onclick = () => {
    wantWake = !wantWake;
    $('wakeBtn').classList.toggle('on', wantWake);
    $('wakeBtn').textContent = wantWake ? '☀️ Acesa' : '💤 Normal';
    syncWakeLock();
  };

  $('nightBtn').onclick = () => $('nightOverlay').classList.add('show');
  $('nightOverlay').onclick = () => $('nightOverlay').classList.remove('show');

  $('fullBtn').onclick = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // ---------------- Weather (Open-Meteo, free HTTPS) ----------------
  const WMO = {
    0: ['☀️', 'Céu limpo'],
    1: ['🌤️', 'Poucas nuvens'],
    2: ['⛅', 'Parcialmente nublado'],
    3: ['☁️', 'Nublado'],
    45: ['🌫️', 'Neblina'],
    48: ['🌫️', 'Nevoeiro'],
    51: ['🌦️', 'Garoa leve'],
    53: ['🌦️', 'Garoa'],
    55: ['🌧️', 'Garoa forte'],
    61: ['🌧️', 'Chuva leve'],
    63: ['🌧️', 'Chuva moderada'],
    65: ['⛈️', 'Chuva forte'],
    80: ['🌦️', 'Pancadas leves'],
    81: ['🌧️', 'Pancadas de chuva'],
    82: ['⛈️', 'Chuva intensa'],
    95: ['⛈️', 'Tempestade'],
    96: ['⛈️', 'Tempestade com granizo'],
    99: ['⛈️', 'Tempestade forte'],
  };

  function getSavedCity() {
    try {
      const raw = localStorage.getItem(STORE_CITY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { name: 'São Paulo', lat: -23.5505, lon: -46.6333 };
  }

  function saveCity(c) {
    localStorage.setItem(STORE_CITY, JSON.stringify(c));
    loadWeather();
  }

  async function loadWeather() {
    const city = getSavedCity();
    $('cityName').textContent = city.name;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5`;
      const r = await fetch(url);
      const j = await r.json();
      const cur = j.current || {};
      const [ico, desc] = WMO[cur.weather_code] || ['🌡️', 'Tempo variável'];
      $('weatherIco').textContent = ico;
      $('weatherTemp').textContent = cur.temperature_2m != null ? Math.round(cur.temperature_2m) + '°' : '--°';
      $('weatherDesc').textContent = desc;
      const d = j.daily || {};
      const min0 = d.temperature_2m_min?.[0] != null ? Math.round(d.temperature_2m_min[0]) : '--';
      const max0 = d.temperature_2m_max?.[0] != null ? Math.round(d.temperature_2m_max[0]) : '--';
      $('weatherExtra').textContent = `Máx ${max0}° · Mín ${min0}° · Umidade ${cur.relative_humidity_2m ?? '--'}% · Vento ${Math.round(cur.wind_speed_10m || 0)} km/h`;
      $('nightSub').textContent = `${city.name} · ${Math.round(cur.temperature_2m || 0)}° ${desc}`;

      const now = new Date();
      $('weatherUpdated').textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

      const fc = $('forecast');
      fc.innerHTML = '';
      const dayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
      for (let i = 1; i <= 4 && d.time && d.time[i]; i++) {
        const dt = new Date(d.time[i] + 'T12:00:00');
        const [dIco] = WMO[d.weather_code?.[i]] || ['🌡️'];
        const el = document.createElement('div');
        el.className = 'fc-day';
        el.innerHTML = `<div class="d-name">${dayFmt.format(dt).replace('.', '')}</div><div class="d-ico">${dIco}</div><div class="d-t">${Math.round(d.temperature_2m_max[i])}° / ${Math.round(d.temperature_2m_min[i])}°</div>`;
        fc.appendChild(el);
      }
    } catch (_) {
      $('weatherDesc').textContent = 'Sem conexão para atualizar clima';
    }
  }
  loadWeather();
  setInterval(loadWeather, 15 * 60_000);

  // City modal
  $('cityBtn').onclick = () => {
    $('cityModal').classList.add('show');
    $('cityInput').focus();
  };
  $('cityClose').onclick = () => $('cityModal').classList.remove('show');
  $('cityModal').onclick = (e) => { if (e.target === $('cityModal')) $('cityModal').classList.remove('show'); };

  $('cityForm').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('cityInput').value.trim();
    if (!q) return;
    $('cityResults').innerHTML = '<div style="color:var(--muted);font-size:13px">Buscando cidade...</div>';
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=pt&format=json`);
      const j = await r.json();
      const list = j.results || [];
      if (!list.length) {
        $('cityResults').innerHTML = '<div style="color:var(--muted);font-size:13px">Nenhuma cidade encontrada.</div>';
        return;
      }
      $('cityResults').innerHTML = '';
      list.forEach((c) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'row-item';
        btn.style.cursor = 'pointer';
        btn.style.textAlign = 'left';
        btn.style.color = 'var(--text)';
        const label = [c.name, c.admin1, c.country_code].filter(Boolean).join(', ');
        btn.textContent = label;
        btn.onclick = () => {
          saveCity({ name: c.name, lat: c.latitude, lon: c.longitude });
          $('cityModal').classList.remove('show');
          toast('Cidade atualizada: ' + c.name, 'ok');
        };
        $('cityResults').appendChild(btn);
      });
    } catch (_) {
      $('cityResults').innerHTML = '<div style="color:var(--danger);font-size:13px">Erro ao buscar cidade.</div>';
    }
  };

  // ---------------- Spotify PKCE Auth (100% browser) ----------------
  function b64url(bytes) {
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function getToken() {
    try { return JSON.parse(localStorage.getItem(STORE_TOKEN) || 'null'); } catch (_) { return null; }
  }

  function setToken(t) {
    if (!t) localStorage.removeItem(STORE_TOKEN);
    else localStorage.setItem(STORE_TOKEN, JSON.stringify(t));
  }

  async function startSpotifyLogin() {
    const arr = new Uint8Array(48);
    crypto.getRandomValues(arr);
    const verifier = b64url(arr);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const challenge = b64url(new Uint8Array(digest));
    const stArr = new Uint8Array(18);
    crypto.getRandomValues(stArr);
    const state = b64url(stArr);

    sessionStorage.setItem(STORE_PKCE, JSON.stringify({ verifier, state }));

    const u = new URL('https://accounts.spotify.com/authorize');
    u.searchParams.set('client_id', CLIENT_ID);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('redirect_uri', REDIRECT_URI);
    u.searchParams.set('state', state);
    u.searchParams.set('code_challenge_method', 'S256');
    u.searchParams.set('code_challenge', challenge);
    u.searchParams.set('scope', SCOPES);
    window.location.href = u.toString();
  }

  async function handleOAuthCallbackIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const err = params.get('error');
    if (!code && !err) return;

    window.history.replaceState({}, document.title, window.location.pathname);
    if (err) {
      toast('Login Spotify cancelado: ' + err, 'err');
      return;
    }

    let pkce = null;
    try { pkce = JSON.parse(sessionStorage.getItem(STORE_PKCE) || 'null'); } catch (_) {}
    sessionStorage.removeItem(STORE_PKCE);
    if (!pkce || pkce.state !== state) {
      toast('Sessão de login expirou, tente conectar de novo.', 'err');
      return;
    }

    const body = new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: pkce.verifier,
    });
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const j = await r.json();
    if (!r.ok || !j.access_token) {
      toast('Erro ao autenticar Spotify: ' + (j.error_description || r.status), 'err');
      return;
    }
    setToken({
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: Date.now() + Math.max(60, (j.expires_in || 3600) - 60) * 1000,
    });
    toast('Spotify conectado!', 'ok');
  }

  async function refreshToken() {
    const cur = getToken();
    if (!cur || !cur.refresh_token) throw new Error('NOT_CONNECTED');
    const body = new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: cur.refresh_token,
    });
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const j = await r.json();
    if (!r.ok || !j.access_token) {
      setToken(null);
      updateAuthUI();
      throw new Error('NOT_CONNECTED');
    }
    const next = {
      access_token: j.access_token,
      refresh_token: j.refresh_token || cur.refresh_token,
      expires_at: Date.now() + Math.max(60, (j.expires_in || 3600) - 60) * 1000,
    };
    setToken(next);
    return next.access_token;
  }

  async function validToken() {
    const cur = getToken();
    if (!cur || !cur.access_token) throw new Error('NOT_CONNECTED');
    if (!cur.expires_at || Date.now() >= cur.expires_at) return refreshToken();
    return cur.access_token;
  }

  async function spFetch(method, path, bodyObj = null, retried = false) {
    const tok = await validToken();
    const opts = {
      method,
      headers: { Authorization: 'Bearer ' + tok },
    };
    if (bodyObj !== null) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(bodyObj);
    }
    const r = await fetch('https://api.spotify.com/v1' + path, opts);
    if (r.status === 401 && !retried) {
      await refreshToken();
      return spFetch(method, path, bodyObj, true);
    }
    let json = null;
    if (r.status !== 204) {
      const txt = await r.text();
      try { json = txt ? JSON.parse(txt) : null; } catch (_) {}
    }
    return { status: r.status, ok: r.ok || r.status === 204, json };
  }

  // ---------------- Tabs & Auth Visibility ----------------
  let currentTab = 'now';
  const tabsEl = $('tabs');
  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    currentTab = btn.dataset.tab;
    tabsEl.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
    updateAuthUI();
    if (getToken()) {
      if (currentTab === 'playlists' && !playlistsLoaded) loadPlaylists();
      if (currentTab === 'queue') loadQueue();
    }
  });

  function updateAuthUI() {
    const logged = Boolean(getToken());
    $('authBox').style.display = logged ? 'none' : 'flex';
    $('logoutBtn').style.display = logged ? 'inline-block' : 'none';
    $('redirectUriText').textContent = REDIRECT_URI;
    ['now', 'search', 'playlists', 'queue'].forEach((id) => {
      $('tab-' + id).classList.toggle('active', logged && currentTab === id);
    });
  }

  $('loginBtn').onclick = startSpotifyLogin;
  $('logoutBtn').onclick = () => {
    setToken(null);
    playlistsLoaded = false;
    updateAuthUI();
    toast('Desconectado do Spotify');
  };

  // ---------------- Devices (Alexa priority) ----------------
  let devicesCache = [];
  async function loadDevices() {
    try {
      const r = await spFetch('GET', '/me/player/devices');
      if (!r.ok) return;
      devicesCache = r.json?.devices || [];
      const sel = $('deviceSelect');
      const prev = sel.value;
      sel.innerHTML = '<option value="">Saída: Automática</option>';
      let activeId = '';
      let alexaId = '';
      devicesCache.forEach((d) => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name + (d.is_active ? ' ●' : '');
        sel.appendChild(opt);
        if (d.is_active) activeId = d.id;
        if (/alexa|echo/i.test(d.name)) alexaId = d.id;
      });
      if (prev && devicesCache.some((d) => d.id === prev)) sel.value = prev;
      else if (activeId) sel.value = activeId;
      else if (alexaId) sel.value = alexaId;
    } catch (_) {}
  }

  $('refreshDevicesBtn').onclick = () => loadDevices().then(() => toast('Aparelhos atualizados', 'ok'));

  $('deviceSelect').onchange = async () => {
    const id = $('deviceSelect').value;
    if (!id) return;
    try {
      const r = await spFetch('PUT', '/me/player', { device_ids: [id], play: true });
      if (r.ok) {
        toast('Saída trocada!', 'ok');
        setTimeout(pollPlayer, 600);
      } else {
        toast(r.json?.error?.message || 'Não foi possível trocar saída', 'err');
      }
    } catch (_) {}
  };

  // ---------------- Bulletproof Play (with Echo Dot 502 fix!) ----------------
  async function playUri(uri, contextUri = null) {
    const deviceId = $('deviceSelect').value;
    const isEchoErr = (r) => r && (r.status === 502 || r.status === 500 || r.status === 503);

    await loadDevices();
    let targetActive = false;
    if (deviceId) {
      const match = devicesCache.find((d) => d.id === deviceId);
      targetActive = Boolean(match && match.is_active);
      if (!targetActive) {
        const tr = await spFetch('PUT', '/me/player', { device_ids: [deviceId], play: false });
        if (tr.ok) {
          await sleep(400);
          targetActive = true;
        }
      }
    }

    const body = contextUri
      ? (uri ? { context_uri: contextUri, offset: { uri } } : { context_uri: contextUri })
      : { uris: [uri] };

    const q = deviceId && !targetActive ? `?device_id=${encodeURIComponent(deviceId)}` : '';
    let r = await spFetch('PUT', '/me/player/play' + q, body);
    if (r.ok) {
      setTimeout(pollPlayer, 500);
      return true;
    }

    if (isEchoErr(r) && q) {
      r = await spFetch('PUT', '/me/player/play', body);
      if (r.ok) {
        setTimeout(pollPlayer, 500);
        return true;
      }
    }

    // Echo Dot fallback for single tracks: queue + next
    if (isEchoErr(r) && uri && !contextUri) {
      const qr = await spFetch('POST', `/me/player/queue?uri=${encodeURIComponent(uri)}`);
      if (qr.ok) {
        await sleep(350);
        const nr = await spFetch('POST', '/me/player/next');
        if (nr.ok) {
          setTimeout(pollPlayer, 600);
          return true;
        }
      }
    }

    toast(
      r.status === 404
        ? 'Diga "Alexa, toca Spotify" para acordar o aparelho primeiro.'
        : r.json?.error?.message || `Erro ao tocar (${r.status})`,
      'err'
    );
    return false;
  }

  async function queueUri(uri) {
    const r = await spFetch('POST', `/me/player/queue?uri=${encodeURIComponent(uri)}`);
    if (r.ok) {
      toast('Adicionada na fila!', 'ok');
      return true;
    }
    toast(
      r.status === 404
        ? 'Nenhum aparelho ativo. Diga "Alexa, toca Spotify".'
        : r.json?.error?.message || 'Erro ao adicionar na fila',
      'err'
    );
    return false;
  }

  // ---------------- Now Playing Poll & Controls ----------------
  let playerState = null;
  let likedTrackId = null;
  let isLiked = false;
  let lastProgressTick = Date.now();

  function fmtMs(ms) {
    const s = Math.max(0, Math.floor((ms || 0) / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  async function checkLiked(trackUri) {
    if (!trackUri || trackUri === likedTrackId) return;
    likedTrackId = trackUri;
    try {
      const r = await spFetch('GET', `/me/library/contains?uris=${encodeURIComponent(trackUri)}`);
      if (r.ok && Array.isArray(r.json)) {
        isLiked = Boolean(r.json[0]);
        $('btnLike').textContent = isLiked ? '❤️' : '🤍';
        $('btnLike').classList.toggle('on', isLiked);
      }
    } catch (_) {}
  }

  async function pollPlayer() {
    if (!getToken()) return;
    try {
      const r = await spFetch('GET', '/me/player');
      if (r.status === 204 || !r.json || !r.json.item) {
        playerState = null;
        $('npDeviceBadge').textContent = 'Spotify · Parado';
        $('npTitle').textContent = 'Nada tocando agora';
        $('npArtist').textContent = 'Diga "Alexa, toca Spotify" ou use Buscar';
        $('npAlbum').textContent = '';
        $('btnPlay').textContent = '▶';
        return;
      }
      const st = r.json;
      playerState = st;
      lastProgressTick = Date.now();
      const tr = st.item;
      const cover = tr.album?.images?.[1]?.url || tr.album?.images?.[0]?.url || '';
      if (cover && $('npCover').src !== cover) $('npCover').src = cover;
      $('npDeviceBadge').textContent = (st.device?.name || 'Spotify') + (st.is_playing ? ' · Tocando' : ' · Pausado');
      $('npTitle').textContent = tr.name || '';
      $('npArtist').textContent = (tr.artists || []).map((a) => a.name).join(', ');
      $('npAlbum').textContent = tr.album?.name || '';
      $('btnPlay').textContent = st.is_playing ? '⏸' : '▶';
      $('btnShuffle').classList.toggle('on', Boolean(st.shuffle_state));
      $('btnRepeat').classList.toggle('on', st.repeat_state && st.repeat_state !== 'off');
      $('btnRepeat').textContent = st.repeat_state === 'track' ? '🔂' : '🔁';

      const dur = tr.duration_ms || 0;
      const pos = st.progress_ms || 0;
      $('npSeek').max = dur || 100;
      $('npSeek').value = pos;
      $('npPos').textContent = fmtMs(pos);
      $('npDur').textContent = fmtMs(dur);

      if (st.device && typeof st.device.volume_percent === 'number' && !volDragging) {
        $('volSlider').value = st.device.volume_percent;
        $('volVal').textContent = st.device.volume_percent + '%';
      }
      checkLiked(tr.uri);
    } catch (_) {}
  }

  setInterval(() => {
    if (playerState && playerState.is_playing && playerState.item) {
      const elapsed = Date.now() - lastProgressTick;
      const dur = playerState.item.duration_ms || 0;
      const pos = Math.min(dur, (playerState.progress_ms || 0) + elapsed);
      $('npSeek').value = pos;
      $('npPos').textContent = fmtMs(pos);
    }
  }, 1000);

  $('btnPlay').onclick = async () => {
    const playing = Boolean(playerState && playerState.is_playing);
    const r = await spFetch('PUT', playing ? '/me/player/pause' : '/me/player/play');
    if (r.ok) {
      if (playerState) playerState.is_playing = !playing;
      $('btnPlay').textContent = playing ? '▶' : '⏸';
      setTimeout(pollPlayer, 400);
    } else {
      toast('Diga "Alexa, toca Spotify" para ativar o aparelho.', 'err');
    }
  };

  $('btnNext').onclick = async () => {
    const r = await spFetch('POST', '/me/player/next');
    if (r.ok) setTimeout(pollPlayer, 500);
  };

  $('btnPrev').onclick = async () => {
    const r = await spFetch('POST', '/me/player/previous');
    if (r.ok) setTimeout(pollPlayer, 500);
  };

  $('btnShuffle').onclick = async () => {
    const next = !(playerState && playerState.shuffle_state);
    const r = await spFetch('PUT', `/me/player/shuffle?state=${next}`);
    if (r.ok) setTimeout(pollPlayer, 400);
  };

  $('btnRepeat').onclick = async () => {
    const cur = playerState?.repeat_state || 'off';
    const next = cur === 'off' ? 'context' : cur === 'context' ? 'track' : 'off';
    const r = await spFetch('PUT', `/me/player/repeat?state=${next}`);
    if (r.ok) setTimeout(pollPlayer, 400);
  };

  $('btnLike').onclick = async () => {
    const uri = playerState?.item?.uri;
    if (!uri) {
      toast('Nenhuma música tocando para curtir.', 'err');
      return;
    }
    const r = await spFetch(isLiked ? 'DELETE' : 'PUT', `/me/library?uris=${encodeURIComponent(uri)}`);
    if (r.ok) {
      isLiked = !isLiked;
      $('btnLike').textContent = isLiked ? '❤️' : '🤍';
      $('btnLike').classList.toggle('on', isLiked);
      toast(isLiked ? 'Salva nas Curtidas ❤️' : 'Removida das Curtidas', 'ok');
    } else {
      toast(r.json?.error?.message || `Erro ao curtir (${r.status})`, 'err');
    }
  };

  $('npSeek').onchange = async () => {
    const ms = Math.round(Number($('npSeek').value) || 0);
    await spFetch('PUT', `/me/player/seek?position_ms=${ms}`);
    setTimeout(pollPlayer, 400);
  };

  let volDragging = false;
  let volTimer = null;
  $('volSlider').oninput = () => {
    volDragging = true;
    const v = Number($('volSlider').value);
    $('volVal').textContent = v + '%';
    clearTimeout(volTimer);
    volTimer = setTimeout(async () => {
      await spFetch('PUT', `/me/player/volume?volume_percent=${v}`);
      volDragging = false;
    }, 180);
  };

  // ---------------- Search & Voice Search ----------------
  function switchTab(tabName) {
    currentTab = tabName;
    tabsEl.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    updateAuthUI();
    if (getToken()) {
      if (currentTab === 'playlists' && !playlistsLoaded) loadPlaylists();
      if (currentTab === 'queue') loadQueue();
    }
  }

  $('searchInput').oninput = () => {
    $('clearSearch').classList.toggle('show', $('searchInput').value.length > 0);
  };
  $('clearSearch').onclick = () => {
    $('searchInput').value = '';
    $('clearSearch').classList.remove('show');
    $('searchInput').focus();
  };

  let lastSearchResults = [];

  async function runSearch(rawQuery, fromVoice = false) {
    const q = (rawQuery || '').trim();
    if (!q) return;
    $('searchInput').value = q;
    $('clearSearch').classList.toggle('show', q.length > 0);
    $('searchInput').blur();
    clearChoiceMode();
    $('searchList').innerHTML = '<div class="empty">Buscando...</div>';
    try {
      const qs = new URLSearchParams({ q, type: 'track', limit: '10' }).toString();
      const r = await spFetch('GET', `/search?${qs}`);
      if (!r.ok) {
        lastSearchResults = [];
        $('searchList').innerHTML = `<div class="empty">${r.json?.error?.message || 'Erro na busca'}</div>`;
        return;
      }
      const items = r.json?.tracks?.items || [];
      lastSearchResults = items;
      if (!items.length) {
        $('searchList').innerHTML = '<div class="empty">Nenhuma música encontrada.</div>';
        if (fromVoice) await speakAndResume('Não encontrei nenhuma música com esse nome.', false);
        return;
      }
      renderTrackList($('searchList'), items, null, true);

      if (fromVoice) {
        if (items.length === 1) {
          toast('Tocando: ' + items[0].name, 'ok');
          await playUri(items[0].uri);
          switchTab('now');
        } else {
          const msg = `Encontrei ${items.length} opções. Qual número você quer tocar?`;
          enterChoiceMode(items.length);
          await speakAndResume(msg, true);
        }
      }
    } catch (_) {
      lastSearchResults = [];
      $('searchList').innerHTML = '<div class="empty">Erro ao buscar no Spotify.</div>';
    }
  }

  $('searchForm').onsubmit = async (e) => {
    e.preventDefault();
    await runSearch($('searchInput').value, false);
  };

  // Web Speech API voice search (works natively in Chrome Android over HTTPS)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let activeRec = null;

  function setListeningUI(on) {
    $('voiceBtn').classList.toggle('listening', on);
    $('quickVoiceBtn').classList.toggle('listening', on);
  }

  function startVoiceSearch() {
    if (!getToken()) {
      toast('Conecte sua conta Spotify primeiro.', 'err');
      return;
    }
    if (!SpeechRec) {
      toast('Este navegador não suporta pesquisa por voz. Use o Chrome.', 'err');
      return;
    }
    const resumeKerol = kerolEnabled;
    if (kerolEnabled) pauseKerolTemporarily();

    if (activeRec) {
      try { activeRec.stop(); } catch (_) {}
      activeRec = null;
      setListeningUI(false);
      if (resumeKerol) resumeKerolIfWanted();
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    activeRec = rec;
    let finalText = '';

    rec.onstart = () => {
      setListeningUI(true);
      toast('🎤 Ouvindo... diga um comando ou música');
    };

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const chunk = ev.results[i][0]?.transcript || '';
        if (ev.results[i].isFinal) finalText += chunk + ' ';
        else interim += chunk;
      }
      const preview = (finalText + interim).trim();
      if (preview && currentTab === 'search') {
        $('searchInput').value = preview;
        $('clearSearch').classList.add('show');
      }
    };

    rec.onerror = (ev) => {
      setListeningUI(false);
      activeRec = null;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        toast('Permita o uso do microfone no Chrome para buscar por voz.', 'err');
      } else if (ev.error === 'no-speech') {
        toast('Não ouvi nada. Toque em 🎤 e tente de novo.', 'err');
      } else if (ev.error !== 'aborted') {
        toast('Erro no microfone: ' + ev.error, 'err');
      }
      if (resumeKerol) resumeKerolIfWanted();
    };

    rec.onend = async () => {
      setListeningUI(false);
      activeRec = null;
      const spoken = finalText.trim();
      if (spoken) {
        const cleaned = spoken.replace(/^(?:kerol|carol|karol|carrol|querol|kelol)\b[,:\s-]*/i, '').trim();
        await handleVoiceCommand(cleaned || spoken, true);
      }
      if (resumeKerol && !choiceWaiting) resumeKerolIfWanted();
    };

    try {
      rec.start();
    } catch (_) {
      setListeningUI(false);
      activeRec = null;
      toast('Não foi possível abrir o microfone.', 'err');
      if (resumeKerol) resumeKerolIfWanted();
    }
  }

  $('voiceBtn').onclick = startVoiceSearch;
  $('quickVoiceBtn').onclick = startVoiceSearch;

  // ---------------- Continuous Wake Word ("Kerol") & Smart Disambiguation ----------------
  const WAKE_RE = /\b(?:kerol|carol|karol|carrol|querol|kelol)\b[,:\s-]*(.*)/i;
  let kerolEnabled = false;
  let kerolPaused = false;
  let kerolRec = null;
  let kerolRestartTimer = null;
  let kerolArmedUntil = 0;
  let kerolArmTimer = null;
  let choiceWaiting = false;
  let choiceUntil = 0;
  let choiceTimer = null;
  let lastCmdKey = '';
  let lastCmdAt = 0;

  function normalizeText(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[.,!?;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseSpokenNumber(norm) {
    const numMap = [
      [1, /\b(?:1|um|uma|primeiro|primeira)\b/],
      [2, /\b(?:2|dois|duas|segundo|segunda)\b/],
      [3, /\b(?:3|tres|terceiro|terceira)\b/],
      [4, /\b(?:4|quatro|quarto|quarta)\b/],
      [5, /\b(?:5|cinco|quinto|quinta)\b/],
      [6, /\b(?:6|seis|meia|sexto|sexta)\b/],
      [7, /\b(?:7|sete|setimo|setima)\b/],
      [8, /\b(?:8|oito|oitavo|oitava)\b/],
      [9, /\b(?:9|nove|nono|nona)\b/],
      [10, /\b(?:10|dez|decimo|decima)\b/],
    ];
    for (const [val, re] of numMap) {
      if (re.test(norm)) return val;
    }
    return null;
  }

  function parseSpokenVolume(norm) {
    const digit = norm.match(/\b(\d{1,3})\b/);
    if (digit) return Math.max(0, Math.min(100, Number(digit[1])));
    const words = {
      zero: 0, mudo: 0, dez: 10, quinze: 15, vinte: 20, trinta: 30,
      quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
      oitenta: 80, noventa: 90, cem: 100, maximo: 100,
    };
    for (const [w, v] of Object.entries(words)) {
      if (new RegExp(`\\b${w}\\b`).test(norm)) return v;
    }
    return null;
  }

  function updateKerolUI() {
    const btn = $('kerolBtn');
    const armed = (kerolEnabled && Date.now() < kerolArmedUntil) || choiceWaiting;
    btn.classList.toggle('kerol-on', kerolEnabled && !armed);
    btn.classList.toggle('kerol-armed', armed);
    btn.textContent = choiceWaiting ? '🎤 Qual nº?' : armed ? '🎤 Fale...' : kerolEnabled ? '👂 Kerol ON' : '👂 Kerol';
  }

  function armKerol() {
    kerolArmedUntil = Date.now() + 8000;
    updateKerolUI();
    toast('👂 Kerol ouvindo... diga o comando!', 'ok');
    clearTimeout(kerolArmTimer);
    kerolArmTimer = setTimeout(() => {
      kerolArmedUntil = 0;
      updateKerolUI();
    }, 8100);
  }

  function disarmKerol() {
    kerolArmedUntil = 0;
    clearTimeout(kerolArmTimer);
    updateKerolUI();
  }

  function enterChoiceMode(count) {
    choiceWaiting = true;
    choiceUntil = Date.now() + 14000;
    $('choiceBannerText').textContent = `🎤 Qual número quer tocar? Diga de 1 a ${count}, "fila 2" ou "cancelar"`;
    $('choiceBanner').classList.add('show');
    updateKerolUI();
    clearTimeout(choiceTimer);
    choiceTimer = setTimeout(() => {
      clearChoiceMode();
    }, 14100);
  }

  function clearChoiceMode() {
    choiceWaiting = false;
    choiceUntil = 0;
    clearTimeout(choiceTimer);
    $('choiceBanner').classList.remove('show');
    updateKerolUI();
  }

  $('choiceCancelBtn').onclick = () => {
    clearChoiceMode();
    toast('Seleção cancelada');
  };

  async function speakAndResume(text, listenForChoice) {
    const wasKerol = kerolEnabled;
    if (wasKerol) pauseKerolTemporarily();

    if ('speechSynthesis' in window) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        const guard = setTimeout(finish, 4500);
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'pt-BR';
          u.rate = 1.08;
          u.onend = () => { clearTimeout(guard); finish(); };
          u.onerror = () => { clearTimeout(guard); finish(); };
          window.speechSynthesis.speak(u);
        } catch (_) {
          clearTimeout(guard);
          finish();
        }
      });
    }

    if (listenForChoice) {
      // Refresh the 14s window after speech finishes
      choiceUntil = Date.now() + 14000;
      clearTimeout(choiceTimer);
      choiceTimer = setTimeout(clearChoiceMode, 14100);
      if (wasKerol) {
        resumeKerolIfWanted();
      } else {
        // One-shot choice listener when triggered via manual 🎤 button
        listenOnceForChoice();
      }
    } else if (wasKerol) {
      resumeKerolIfWanted();
    }
  }

  function listenOnceForChoice() {
    if (!SpeechRec || !choiceWaiting) return;
    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    activeRec = rec;
    setListeningUI(true);
    rec.onresult = async (ev) => {
      const spoken = (ev.results[0]?.[0]?.transcript || '').trim();
      if (spoken) await handleChoiceSpoken(spoken);
    };
    rec.onerror = () => {};
    rec.onend = () => {
      setListeningUI(false);
      activeRec = null;
    };
    try { rec.start(); } catch (_) { setListeningUI(false); activeRec = null; }
  }

  async function handleChoiceSpoken(rawText) {
    const norm = normalizeText(rawText).replace(/^(?:kerol|carol|karol|carrol|querol|kelol)\s+/, '');
    if (/^(?:cancelar|cancela|nenhum|nenhuma|deixa|sair|fechar)\b/.test(norm)) {
      clearChoiceMode();
      toast('Busca mantida na tela');
      return true;
    }
    const idx = parseSpokenNumber(norm);
    if (idx && idx >= 1 && idx <= lastSearchResults.length) {
      const tr = lastSearchResults[idx - 1];
      clearChoiceMode();
      if (/\b(?:fila|adicionar|colocar na fila)\b/.test(norm)) {
        await queueUri(tr.uri);
      } else {
        if (await playUri(tr.uri)) {
          toast(`▶ Tocando #${idx}: ${tr.name}`, 'ok');
          switchTab('now');
        }
      }
      return true;
    }
    return false;
  }

  async function handleVoiceCommand(rawCmd, allowControls = true) {
    const cmd = String(rawCmd || '').replace(/[.,!?;:]+$/g, '').trim();
    if (!cmd) return;
    const norm = normalizeText(cmd);
    if (!norm) return;

    if (norm === lastCmdKey && Date.now() - lastCmdAt < 2200) return;
    lastCmdKey = norm;
    lastCmdAt = Date.now();

    // 1) If we are waiting for a track choice OR the user explicitly picks a number from open search results
    if (choiceWaiting && Date.now() < choiceUntil && lastSearchResults.length) {
      if (await handleChoiceSpoken(cmd)) return;
    }
    if (currentTab === 'search' && lastSearchResults.length && /^(?:tocar\s+(?:a\s+|o\s+)?|numero\s+|opcao\s+|fila\s+)/.test(norm)) {
      if (await handleChoiceSpoken(cmd)) return;
    }

    // 2) STRICT CONTROL ACTIONS FIRST (never open search!)
    if (allowControls) {
      // Pause
      if (/^(?:pausar|pausa|pause|parar|para|pare)(?:\s+(?:a\s+)?(?:musica|som|spotify|ai|agora))?$/.test(norm)) {
        clearChoiceMode();
        const r = await spFetch('PUT', '/me/player/pause');
        if (r.ok) { toast('⏸ Pausado', 'ok'); setTimeout(pollPlayer, 350); }
        else toast('Não foi possível pausar', 'err');
        return;
      }

      // Resume / Play (without song name)
      if (/^(?:continuar|continua|retomar|retoma|play|dar play|tocar|toca|voltar a tocar|despausar)(?:\s+(?:a\s+)?(?:musica|som|spotify))?$/.test(norm)) {
        clearChoiceMode();
        const r = await spFetch('PUT', '/me/player/play');
        if (r.ok) { toast('▶ Tocando', 'ok'); setTimeout(pollPlayer, 350); }
        else toast('Diga "Alexa, toca Spotify" para ativar o aparelho.', 'err');
        return;
      }

      // Next track
      if (/^(?:proxima|proximo|pular|pula|avancar|avanca|passar|passa|seguir)(?:\s+(?:a\s+)?(?:musica|faixa|essa|esta|por favor))?$/.test(norm)) {
        clearChoiceMode();
        const r = await spFetch('POST', '/me/player/next');
        if (r.ok) { toast('⏭ Próxima música', 'ok'); setTimeout(pollPlayer, 500); }
        else toast('Não foi possível avançar', 'err');
        return;
      }

      // Previous track
      if (/^(?:anterior|voltar|volta|retroceder|musica anterior|faixa anterior)(?:\s+(?:a\s+)?(?:musica|faixa|por favor))?$/.test(norm)) {
        clearChoiceMode();
        const r = await spFetch('POST', '/me/player/previous');
        if (r.ok) { toast('⏮ Música anterior', 'ok'); setTimeout(pollPlayer, 500); }
        else toast('Não foi possível voltar', 'err');
        return;
      }

      // Like track
      if (/^(?:curtir|curte|curta|favoritar|favorita|gostei|salvar)(?:\s+(?:a\s+|essa\s+|esta\s+)?(?:musica|faixa))?$/.test(norm)) {
        clearChoiceMode();
        $('btnLike').click();
        return;
      }

      // Return to Now Playing tab
      if (/^(?:tocando|tela inicial|inicio|fechar busca|sair da busca)$/.test(norm)) {
        clearChoiceMode();
        switchTab('now');
        return;
      }

      // Volume up / down / exact number
      if (/^(?:aumentar|aumenta|subir|sobe)\s+(?:o\s+)?volume$/.test(norm)) {
        const cur = Number($('volSlider').value) || 50;
        const v = Math.min(100, cur + 15);
        const r = await spFetch('PUT', `/me/player/volume?volume_percent=${v}`);
        if (r.ok) { $('volSlider').value = v; $('volVal').textContent = v + '%'; toast(`🔊 Volume ${v}%`, 'ok'); }
        return;
      }
      if (/^(?:diminuir|diminui|abaixar|abaixa|baixar|baixa)\s+(?:o\s+)?volume$/.test(norm)) {
        const cur = Number($('volSlider').value) || 50;
        const v = Math.max(0, cur - 15);
        const r = await spFetch('PUT', `/me/player/volume?volume_percent=${v}`);
        if (r.ok) { $('volSlider').value = v; $('volVal').textContent = v + '%'; toast(`🔉 Volume ${v}%`, 'ok'); }
        return;
      }
      if (/\bvolume\b/.test(norm) || /^mudo$/.test(norm)) {
        const v = parseSpokenVolume(norm);
        if (v !== null) {
          const r = await spFetch('PUT', `/me/player/volume?volume_percent=${v}`);
          if (r.ok) {
            $('volSlider').value = v;
            $('volVal').textContent = v + '%';
            toast(`🔊 Volume ${v}%`, 'ok');
          }
          return;
        }
      }
    }

    // 3) SEARCH & CHOOSE FLOW (only when not a control action!)
    const query = cmd
      .replace(/^(?:buscar|busca|pesquisar|pesquisa|procurar|procura|tocar|toca|toque|colocar|coloca|coloque|reproduzir)\s+/i, '')
      .trim();

    if (!query) return;
    switchTab('search');
    await runSearch(query, true);
  }

  function startKerolLoop() {
    if (!kerolEnabled || kerolPaused || !SpeechRec) return;
    if (kerolRec) return;

    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    kerolRec = rec;

    rec.onresult = async (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const txt = (res[0]?.transcript || '').trim();
        if (!txt) continue;

        if (!res.isFinal) {
          if (WAKE_RE.test(txt) && Date.now() >= kerolArmedUntil) {
            $('kerolBtn').classList.add('kerol-armed');
          }
          continue;
        }

        // Priority 1: If waiting for user to pick a track number from search results
        if (choiceWaiting && Date.now() < choiceUntil) {
          const handled = await handleChoiceSpoken(txt);
          if (handled) continue;
        }

        const m = txt.match(WAKE_RE);
        if (m) {
          const after = (m[1] || '').trim();
          if (after) {
            disarmKerol();
            await handleVoiceCommand(after, true);
          } else {
            armKerol();
          }
        } else if (Date.now() < kerolArmedUntil) {
          disarmKerol();
          await handleVoiceCommand(txt, true);
        } else {
          updateKerolUI();
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        kerolEnabled = false;
        disarmKerol();
        toast('Permita o microfone no Chrome para usar a Kerol.', 'err');
      }
    };

    rec.onend = () => {
      kerolRec = null;
      if (kerolEnabled && !kerolPaused) {
        clearTimeout(kerolRestartTimer);
        kerolRestartTimer = setTimeout(startKerolLoop, 450);
      }
    };

    try {
      rec.start();
    } catch (_) {
      kerolRec = null;
      if (kerolEnabled && !kerolPaused) {
        clearTimeout(kerolRestartTimer);
        kerolRestartTimer = setTimeout(startKerolLoop, 1000);
      }
    }
  }

  function stopKerolLoop() {
    clearTimeout(kerolRestartTimer);
    if (kerolRec) {
      try { kerolRec.stop(); } catch (_) {}
      kerolRec = null;
    }
  }

  function pauseKerolTemporarily() {
    kerolPaused = true;
    stopKerolLoop();
  }

  function resumeKerolIfWanted() {
    kerolPaused = false;
    if (kerolEnabled) {
      clearTimeout(kerolRestartTimer);
      kerolRestartTimer = setTimeout(startKerolLoop, 350);
    }
  }

  $('kerolBtn').onclick = () => {
    if (!getToken()) {
      toast('Conecte sua conta Spotify primeiro.', 'err');
      return;
    }
    if (!SpeechRec) {
      toast('Este navegador não suporta voz contínua. Use o Chrome.', 'err');
      return;
    }
    kerolEnabled = !kerolEnabled;
    kerolPaused = false;
    if (kerolEnabled) {
      updateKerolUI();
      toast('👂 Kerol ativada! Diga "Kerol, tocar ..."', 'ok');
      startKerolLoop();
    } else {
      disarmKerol();
      stopKerolLoop();
      toast('Escuta da Kerol desligada');
    }
  };

  function renderTrackList(container, tracks, contextUri = null, numbered = false) {
    container.innerHTML = '';
    tracks.forEach((tr, i) => {
      if (!tr || !tr.uri) return;
      const row = document.createElement('div');
      row.className = 'row-item';

      if (numbered) {
        const badge = document.createElement('div');
        badge.className = 'num-badge';
        badge.textContent = String(i + 1);
        row.appendChild(badge);
      }

      const img = document.createElement('img');
      img.className = 'thumb';
      img.src = tr.album?.images?.[2]?.url || tr.album?.images?.[1]?.url || tr.album?.images?.[0]?.url || '';
      img.alt = '';

      const meta = document.createElement('div');
      meta.className = 'meta';
      const title = document.createElement('div');
      title.className = 'item-title';
      title.textContent = tr.name;
      const sub = document.createElement('div');
      sub.className = 'item-sub';
      sub.textContent = (tr.artists || []).map((a) => a.name).join(', ') + ' · ' + fmtMs(tr.duration_ms);
      meta.append(title, sub);

      const acts = document.createElement('div');
      acts.className = 'row-actions';
      const pBtn = document.createElement('button');
      pBtn.className = 'act act-play';
      pBtn.textContent = '▶ Tocar';
      pBtn.onclick = async () => {
        if (await playUri(tr.uri, contextUri)) toast('Tocando: ' + tr.name, 'ok');
      };
      const qBtn = document.createElement('button');
      qBtn.className = 'act act-sec';
      qBtn.textContent = '+ Fila';
      qBtn.onclick = () => queueUri(tr.uri);
      acts.append(pBtn, qBtn);

      row.append(img, meta, acts);
      container.appendChild(row);
    });
  }

  // ---------------- Playlists ----------------
  let playlistsLoaded = false;
  async function loadPlaylists() {
    $('plBackBtn').style.display = 'none';
    $('plTitle').textContent = 'Suas Playlists';
    $('playlistList').innerHTML = '<div class="empty">Carregando playlists...</div>';
    try {
      const r = await spFetch('GET', '/me/playlists?limit=30');
      if (!r.ok) {
        $('playlistList').innerHTML = `<div class="empty">${r.json?.error?.message || 'Erro ao carregar playlists'}</div>`;
        return;
      }
      playlistsLoaded = true;
      const list = $('playlistList');
      list.innerHTML = '';

      // Liked Songs shortcut
      const likedRow = document.createElement('div');
      likedRow.className = 'row-item';
      likedRow.innerHTML = `<div class="thumb" style="display:grid;place-items:center;font-size:22px;background:linear-gradient(135deg,#4f46e5,#2dd4bf)">❤️</div><div class="meta"><div class="item-title">Músicas Curtidas</div><div class="item-sub">Suas faixas favoritas</div></div>`;
      const openLiked = document.createElement('button');
      openLiked.className = 'act act-sec';
      openLiked.textContent = 'Abrir';
      openLiked.onclick = loadLikedTracks;
      likedRow.appendChild(openLiked);
      list.appendChild(likedRow);

      (r.json?.items || []).forEach((pl) => {
        if (!pl) return;
        const row = document.createElement('div');
        row.className = 'row-item';
        const img = document.createElement('img');
        img.className = 'thumb';
        img.src = pl.images?.[0]?.url || '';
        img.alt = '';

        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.style.cursor = 'pointer';
        meta.onclick = () => openPlaylistTracks(pl);
        const title = document.createElement('div');
        title.className = 'item-title';
        title.textContent = pl.name;
        const sub = document.createElement('div');
        sub.className = 'item-sub';
        sub.textContent = (pl.owner?.display_name || 'Spotify') + (pl.tracks?.total != null ? ` · ${pl.tracks.total} músicas` : '');
        meta.append(title, sub);

        const acts = document.createElement('div');
        acts.className = 'row-actions';
        const playBtn = document.createElement('button');
        playBtn.className = 'act act-play';
        playBtn.textContent = '▶ Tocar';
        playBtn.onclick = async () => {
          if (await playUri(null, pl.uri)) toast('Tocando playlist: ' + pl.name, 'ok');
        };
        const openBtn = document.createElement('button');
        openBtn.className = 'act act-sec';
        openBtn.textContent = 'Ver';
        openBtn.onclick = () => openPlaylistTracks(pl);
        acts.append(playBtn, openBtn);

        row.append(img, meta, acts);
        list.appendChild(row);
      });
    } catch (_) {
      $('playlistList').innerHTML = '<div class="empty">Erro ao carregar playlists.</div>';
    }
  }

  async function loadLikedTracks() {
    $('plBackBtn').style.display = 'inline-block';
    $('plTitle').textContent = '❤️ Músicas Curtidas';
    $('playlistList').innerHTML = '<div class="empty">Carregando músicas curtidas...</div>';
    const r = await spFetch('GET', '/me/tracks?limit=30');
    if (!r.ok) {
      $('playlistList').innerHTML = '<div class="empty">Não foi possível carregar.</div>';
      return;
    }
    const tracks = (r.json?.items || []).map((i) => i.track).filter(Boolean);
    renderTrackList($('playlistList'), tracks);
  }

  async function openPlaylistTracks(pl) {
    $('plBackBtn').style.display = 'inline-block';
    $('plTitle').textContent = pl.name;
    $('playlistList').innerHTML = '<div class="empty">Carregando faixas...</div>';
    let r = await spFetch('GET', `/playlists/${encodeURIComponent(pl.id)}/items?limit=30`);
    if (!r.ok && r.status === 404) {
      r = await spFetch('GET', `/playlists/${encodeURIComponent(pl.id)}/tracks?limit=30`);
    }
    if (!r.ok) {
      $('playlistList').innerHTML = '<div class="empty">O Spotify só permite listar faixas de playlists suas. Use "▶ Tocar" na lista para tocar a playlist inteira.</div>';
      return;
    }
    const tracks = (r.json?.items || []).map((i) => i.item || i.track).filter(Boolean);
    if (!tracks.length) {
      $('playlistList').innerHTML = '<div class="empty">Playlist vazia.</div>';
      return;
    }
    renderTrackList($('playlistList'), tracks, pl.uri);
  }

  $('plBackBtn').onclick = loadPlaylists;
  $('plRefreshBtn').onclick = loadPlaylists;

  // ---------------- Queue ----------------
  async function loadQueue() {
    $('queueList').innerHTML = '<div class="empty">Carregando fila...</div>';
    try {
      const r = await spFetch('GET', '/me/player/queue');
      if (!r.ok) {
        $('queueList').innerHTML = '<div class="empty">Não foi possível carregar a fila.</div>';
        return;
      }
      const q = (r.json?.queue || []).slice(0, 20);
      if (!q.length) {
        $('queueList').innerHTML = '<div class="empty">A fila está vazia.</div>';
        return;
      }
      renderTrackList($('queueList'), q);
    } catch (_) {
      $('queueList').innerHTML = '<div class="empty">Erro ao ler fila.</div>';
    }
  }
  $('queueRefreshBtn').onclick = loadQueue;

  // ---------------- Init ----------------
  (async () => {
    await handleOAuthCallbackIfPresent();
    updateAuthUI();
    if (getToken()) {
      await loadDevices();
      await pollPlayer();
    }
    setInterval(() => {
      if (document.visibilityState === 'visible' && getToken()) pollPlayer();
    }, 5000);
    setInterval(() => {
      if (document.visibilityState === 'visible' && getToken()) loadDevices();
    }, 30000);
  })();
})();

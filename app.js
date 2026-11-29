// Müzik Keşif — Spotify dinleme geçmişinden yola çıkıp Last.fm benzerlik verisiyle yeni müzik önerir.
// Not: Spotify, yeni uygulamalar için kendi "recommendations / related-artists" uçlarını kapattı (2024),
// bu yüzden benzerlik verisi Last.fm'den geliyor; Spotify ise geçmişini okumak, şarkıyı bulmak ve çalma listesi için.

const $ = (s) => document.querySelector(s);
const main = $('#main');
const SCOPES = 'user-top-read user-read-recently-played user-library-read playlist-modify-private playlist-modify-public';
const REDIRECT = location.origin + location.pathname;

// ---------- küçük localStorage yardımcıları ----------
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const cfg = () => store.get('cfg', {});
const norm = (s) => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Spotify PKCE girişi (spotify/web-api-examples'tan uyarlandı) ----------
async function login() {
  const verifier = Array.from(crypto.getRandomValues(new Uint8Array(64)), (x) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[x % 62]).join('');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  store.set('verifier', verifier);
  const u = new URL('https://accounts.spotify.com/authorize');
  u.search = new URLSearchParams({ response_type: 'code', client_id: cfg().clientId, scope: SCOPES, code_challenge_method: 'S256', code_challenge: challenge, redirect_uri: REDIRECT });
  location.href = u;
}

async function tokenRequest(body) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg().clientId, ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Spotify giriş hatası: ' + (j.error_description || j.error));
  store.set('token', { access: j.access_token, refresh: j.refresh_token || store.get('token', {}).refresh, exp: Date.now() + j.expires_in * 1000 - 60000 });
}

async function accessToken() {
  const t = store.get('token');
  if (!t) throw new Error('Giriş yapılmamış');
  if (Date.now() > t.exp) { await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh }); return store.get('token').access; }
  return t.access;
}

async function sp(path, opts = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(path.startsWith('http') ? path : 'https://api.spotify.com/v1' + path, {
      ...opts, headers: { Authorization: 'Bearer ' + (await accessToken()), 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, (+r.headers.get('Retry-After') || 2) * 1000)); continue; }
    if (r.status === 401) { store.del('token'); throw new Error('Oturum süresi doldu, tekrar giriş yap.'); }
    if (r.status === 204) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(`Spotify ${r.status}: ${j.error?.message || ''}`); e.status = r.status; throw e; }
    return j;
  }
  throw new Error('Spotify çok fazla istek dedi, biraz sonra dene.');
}

// ---------- Last.fm ----------
async function lfm(method, params) {
  const u = new URL('https://ws.audioscrobbler.com/2.0/');
  u.search = new URLSearchParams({ method, api_key: cfg().lastfmKey, format: 'json', autocorrect: 1, ...params });
  const r = await fetch(u);
  const j = await r.json().catch(() => ({}));
  if (j.error) { if (j.error === 10 || j.error === 26) throw new Error('Last.fm API anahtarı geçersiz.'); return null; }
  return j;
}

// aynı anda en fazla n istek
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { if (/anahtar|Oturum/.test(e.message)) throw e; out[k] = null; } }
  }));
  return out;
}

// ---------- Dinleme profilini çıkar ----------
async function loadProfile(range) {
  const [artists, tracks, recent, saved] = await Promise.all([
    sp(`/me/top/artists?limit=50&time_range=${range}`),
    sp(`/me/top/tracks?limit=50&time_range=${range}`),
    sp('/me/player/recently-played?limit=50').catch(() => ({ items: [] })),
    sp('/me/tracks?limit=50').catch(() => ({ items: [] })),
  ]);
  const known = new Set(); const knownTracks = new Set();
  const addT = (t) => { if (!t) return; t.artists.forEach((a) => known.add(norm(a.name))); knownTracks.add(norm(t.artists[0]?.name) + '|' + norm(t.name)); };
  artists.items.forEach((a) => known.add(norm(a.name)));
  tracks.items.forEach(addT); recent.items.forEach((x) => addT(x.track)); saved.items.forEach((x) => addT(x.track));

  // tohum sanatçılar: en çok dinlenenler + top şarkılarda öne çıkanlar
  const weight = new Map();
  artists.items.forEach((a, i) => weight.set(a.name, (weight.get(a.name) || 0) + (50 - i)));
  tracks.items.forEach((t, i) => { const n = t.artists[0].name; weight.set(n, (weight.get(n) || 0) + (50 - i) / 2); });
  recent.items.forEach((x) => { const n = x.track?.artists[0]?.name; if (n) weight.set(n, (weight.get(n) || 0) + 1); });
  const seeds = [...weight].sort((a, b) => b[1] - a[1]).map(([name, w]) => ({ name, w }));
  return { artists: artists.items, tracks: tracks.items, known, knownTracks, seeds };
}

// ---------- Öneri motoru ----------
async function recommendFromArtists(profile, { seedCount, perArtist, total, status }) {
  const fb = store.get('feedback', { like: [], hide: [] });
  const hidden = new Set(fb.hide.map(norm));
  // beğendiğin önerilen sanatçılar da tohum olarak eklenir → zamanla sana göre öğrenir
  const seeds = [...profile.seeds.slice(0, seedCount), ...fb.like.slice(-10).map((name) => ({ name, w: 30 }))];
  const maxW = Math.max(...seeds.map((s) => s.w));
  status(`${seeds.length} sanatçıya benzeyenler aranıyor…`);
  const sims = await pool(seeds, 6, (s) => lfm('artist.getsimilar', { artist: s.name, limit: 40 }));

  const cand = new Map();
  sims.forEach((res, i) => {
    (res?.similarartists?.artist || []).forEach((a) => {
      const k = norm(a.name);
      if (profile.known.has(k) || hidden.has(k)) return;
      const c = cand.get(k) || { name: a.name, score: 0, because: [] };
      c.score += +a.match * (0.4 + 0.6 * seeds[i].w / maxW);
      if (c.because.length < 3 && !c.because.includes(seeds[i].name)) c.because.push(seeds[i].name);
      cand.set(k, c);
    });
  });
  // birden fazla sevdiğin sanatçıya benzeyen = daha güvenli öneri
  const ranked = [...cand.values()].map((c) => ({ ...c, score: c.score * (1 + 0.35 * (c.because.length - 1)) }))
    .sort((a, b) => b.score - a.score).slice(0, Math.ceil(total / perArtist) + 6);
  return tracksForArtists(ranked, profile, { perArtist, total, status });
}

async function recommendFromTag(tag, profile, { perArtist, total, status }) {
  const hidden = new Set(store.get('feedback', { hide: [] }).hide.map(norm));
  status(`"${tag}" türünde sanatçılar aranıyor…`);
  const page = 1 + Math.floor(Math.random() * 3); // her seferinde farklı derinlikten
  const res = await lfm('tag.gettopartists', { tag, limit: 60, page });
  const list = (res?.topartists?.artist || []).filter((a) => !profile.known.has(norm(a.name)) && !hidden.has(norm(a.name)))
    .sort(() => Math.random() - 0.5).slice(0, Math.ceil(total / perArtist) + 6)
    .map((a) => ({ name: a.name, score: 1, because: [`#${tag}`] }));
  return tracksForArtists(list, profile, { perArtist, total, status });
}

async function tracksForArtists(artists, profile, { perArtist, total, status }) {
  status(`${artists.length} yeni sanatçının en iyi şarkıları Spotify'da bulunuyor…`);
  const groups = await pool(artists, 5, async (a) => {
    const tt = await lfm('artist.gettoptracks', { artist: a.name, limit: perArtist + 4 });
    const names = (tt?.toptracks?.track || []).map((t) => t.name)
      .filter((n) => !profile.knownTracks.has(norm(a.name) + '|' + norm(n))).slice(0, perArtist);
    const found = [];
    for (const n of names) {
      const r = await sp(`/search?type=track&limit=5&q=${encodeURIComponent(`track:${n} artist:${a.name}`)}`).catch(() => null);
      const t = r?.tracks?.items?.find((x) => x.artists.some((y) => norm(y.name) === norm(a.name)));
      if (t && !found.some((f) => f.id === t.id)) found.push({ ...t, _why: a.because, _artist: a.name });
    }
    return found;
  });
  // sanatçıları karıştırmadan sırala ama aynı sanatçı arka arkaya gelmesin
  const out = []; const g = groups.filter(Boolean).filter((x) => x.length);
  for (let round = 0; out.length < total && g.some((x) => x[round]); round++) g.forEach((x) => x[round] && out.length < total && out.push(x[round]));
  return out;
}

async function topTags(profile) {
  const cached = store.get('tags');
  if (cached && Date.now() - cached.t < 864e5) return cached.v;
  const res = await pool(profile.seeds.slice(0, 12), 6, (s) => lfm('artist.gettoptags', { artist: s.name }));
  const score = new Map();
  const junk = /seen live|favorite|favourite|love|beautiful|awesome|best|my |albums i own|^\d+s?$/i;
  res.forEach((r) => (r?.toptags?.tag || []).slice(0, 6).forEach((t) => {
    if (junk.test(t.name)) return; const k = t.name.toLowerCase(); score.set(k, (score.get(k) || 0) + +t.count);
  }));
  const v = [...score].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k]) => k);
  store.set('tags', { t: Date.now(), v });
  return v;
}

// ---------- Çalma listesi ----------
async function savePlaylist(tracks, name) {
  let pl;
  try { pl = await sp('/me/playlists', { method: 'POST', body: JSON.stringify({ name, public: false, description: 'Müzik Keşif önerileri' }) }); }
  catch (e) { const me = await sp('/me'); pl = await sp(`/users/${me.id}/playlists`, { method: 'POST', body: JSON.stringify({ name, public: false, description: 'Müzik Keşif önerileri' }) }); }
  const uris = tracks.map((t) => t.uri);
  for (let i = 0; i < uris.length; i += 100) {
    const body = JSON.stringify({ uris: uris.slice(i, i + 100) });
    try { await sp(`/playlists/${pl.id}/items`, { method: 'POST', body }); }
    catch { await sp(`/playlists/${pl.id}/tracks`, { method: 'POST', body }); }
  }
  return pl;
}

// ---------- Arayüz ----------
function renderSetup(err) {
  const c = cfg();
  main.innerHTML = `
  <div class="box">
    <h2>Kurulum (bir kerelik, ~3 dakika)</h2>
    ${err ? `<p style="color:var(--bad)">${esc(err)}</p>` : ''}
    <ol>
      <li><a href="https://developer.spotify.com/dashboard" target="_blank">developer.spotify.com/dashboard</a> → <b>Create app</b>.
        "Redirect URI" alanına tam olarak şunu yaz: <code>${esc(REDIRECT)}</code> · API olarak <b>Web API</b>'yi seç.</li>
      <li>Oluşan uygulamanın <b>Client ID</b>'sini aşağıya yapıştır.</li>
      <li><a href="https://www.last.fm/api/account/create" target="_blank">last.fm/api/account/create</a> → ücretsiz hesapla bir API key al (callback boş kalabilir).</li>
    </ol>
    <label>Spotify Client ID</label><input id="cid" value="${esc(c.clientId || '')}">
    <label>Last.fm API Key</label><input id="lkey" value="${esc(c.lastfmKey || '')}">
    <p><button id="go">Kaydet ve Spotify ile giriş yap</button></p>
    <p class="mut">Anahtarlar sadece bu tarayıcıda saklanır, hiçbir sunucuya gönderilmez (Spotify ve Last.fm hariç).</p>
  </div>`;
  $('#go').onclick = () => {
    const clientId = $('#cid').value.trim(), lastfmKey = $('#lkey').value.trim();
    if (!clientId || !lastfmKey) return alert('İki alan da gerekli.');
    store.set('cfg', { clientId, lastfmKey }); login();
  };
}

let profile = null, current = [];

async function renderApp() {
  const me = await sp('/me');
  $('#user').innerHTML = `<span class="mut">${esc(me.display_name || me.id)}</span> <button class="ghost" id="out">Çıkış</button>`;
  $('#out').onclick = () => { store.del('token'); store.del('tags'); location.reload(); };
  main.innerHTML = `
  <div class="box">
    <div class="row">
      <div><label>Hangi dönemki zevkine göre?</label>
        <select id="range"><option value="short_term">Son 4 hafta</option><option value="medium_term" selected>Son 6 ay</option><option value="long_term">Tüm zamanlar</option></select></div>
      <div><label>Kaç şarkı?</label><select id="total"><option>20</option><option selected>40</option><option>80</option></select></div>
      <div><label>Sanatçı başına şarkı</label><select id="per"><option>1</option><option selected>2</option><option>3</option></select></div>
      <div><label>Ne kadar sanatçıdan yola çıkılsın?</label><select id="seeds"><option value="8">8 (odaklı)</option><option value="15" selected>15</option><option value="30">30 (geniş)</option></select></div>
      <button id="run">Bana müzik bul</button>
    </div>
    <div id="tagbox" style="margin-top:14px"></div>
    <div class="status" id="status"></div>
  </div>
  <div id="toolbar" class="row" style="margin-bottom:12px;display:none">
    <div class="mut" id="count"></div>
    <button class="ghost" id="save">Spotify'a çalma listesi olarak kaydet</button>
  </div>
  <div class="grid" id="grid"></div>`;
  const status = (t) => ($('#status').textContent = t);
  const opts = () => ({ total: +$('#total').value, perArtist: +$('#per').value, seedCount: +$('#seeds').value, status });
  const ensureProfile = async () => {
    const range = $('#range').value;
    if (!profile || profile.range !== range) { status('Spotify geçmişin okunuyor…'); profile = { ...(await loadProfile(range)), range }; }
    if (!profile.seeds.length) throw new Error('Spotify henüz yeterli dinleme verisi göstermiyor. Başka bir dönem seç.');
  };
  const run = async (fn) => {
    document.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try { await ensureProfile(); current = await fn(); show(); status(current.length ? '' : 'Öneri bulunamadı, ayarları değiştirip tekrar dene.'); }
    catch (e) { status('Hata: ' + e.message); if (/anahtar/.test(e.message)) renderSetup(e.message); }
    finally { document.querySelectorAll('button').forEach((b) => (b.disabled = false)); }
  };
  $('#run').onclick = () => run(() => recommendFromArtists(profile, opts()));
  $('#range').onchange = () => { store.del('tags'); loadTags(); };
  $('#save').onclick = async () => {
    const name = prompt('Çalma listesi adı:', 'Keşif · ' + new Date().toLocaleDateString('tr-TR'));
    if (!name) return;
    try { status('Kaydediliyor…'); const pl = await savePlaylist(current, name); status(''); $('#status').innerHTML = `Kaydedildi → <a href="${pl.external_urls.spotify}" target="_blank">Spotify'da aç</a>`; }
    catch (e) { status('Kaydedilemedi: ' + e.message); }
  };
  const loadTags = async () => {
    try {
      await ensureProfile(); const tags = await topTags(profile);
      $('#tagbox').innerHTML = `<span class="mut" style="font-size:13px">Senin türlerin — birine tıkla, o türde hiç dinlemediğin sanatçıları getireyim:</span>
        <div class="chips">${tags.map((t) => `<button class="chip" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
      $('#tagbox').querySelectorAll('.chip').forEach((b) => (b.onclick = () => run(() => recommendFromTag(b.dataset.tag, profile, opts()))));
    } catch (e) { status('Hata: ' + e.message); }
  };
  loadTags();
}

function show() {
  const fb = store.get('feedback', { like: [], hide: [] });
  $('#toolbar').style.display = current.length ? 'flex' : 'none';
  $('#count').textContent = `${current.length} öneri · ${new Set(current.map((t) => t._artist)).size} yeni sanatçı`;
  $('#grid').innerHTML = current.map((t, i) => `
    <div class="card">
      <img src="${esc(t.album.images?.[1]?.url || t.album.images?.[0]?.url || '')}" data-play="${i}" title="Dinle" loading="lazy">
      <div class="b">
        <div class="t" title="${esc(t.name)}">${esc(t.name)}</div>
        <div class="a">${esc(t.artists.map((a) => a.name).join(', '))}</div>
        <div class="why">Çünkü: ${esc(t._why.join(', '))}</div>
      </div>
      <div class="act">
        <button class="ghost" data-play="${i}">▶</button>
        <button class="ghost" data-like="${i}">${fb.like.includes(t._artist) ? '💚' : '👍'}</button>
        <button class="ghost" data-hide="${i}" title="Bu sanatçıyı bir daha önerme">👎</button>
        <a href="${esc(t.external_urls.spotify)}" target="_blank"><button class="ghost">↗</button></a>
      </div>
    </div>`).join('');
  $('#grid').querySelectorAll('[data-play]').forEach((el) => (el.onclick = () => {
    $('#player').innerHTML = `<iframe src="https://open.spotify.com/embed/track/${current[el.dataset.play].id}?utm_source=generator&theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
  }));
  $('#grid').querySelectorAll('[data-like]').forEach((el) => (el.onclick = () => {
    const f = store.get('feedback', { like: [], hide: [] }); const a = current[el.dataset.like]._artist;
    f.like = f.like.includes(a) ? f.like.filter((x) => x !== a) : [...f.like, a]; store.set('feedback', f); show();
  }));
  $('#grid').querySelectorAll('[data-hide]').forEach((el) => (el.onclick = () => {
    const f = store.get('feedback', { like: [], hide: [] }); const a = current[el.dataset.hide]._artist;
    f.hide.push(a); f.like = f.like.filter((x) => x !== a); store.set('feedback', f);
    current = current.filter((t) => t._artist !== a); show();
  }));
}

// ---------- Başlangıç ----------
(async () => {
  try {
    const code = new URLSearchParams(location.search).get('code');
    if (code) {
      await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: store.get('verifier') });
      history.replaceState({}, '', REDIRECT);
    }
    const c = cfg();
    if (!c.clientId || !c.lastfmKey) return renderSetup();
    if (!store.get('token')) {
      main.innerHTML = `<div class="box"><p>Spotify hesabınla giriş yap, dinlediklerine bakıp sana yeni müzik bulayım.</p>
        <button id="li">Spotify ile giriş yap</button> <button class="ghost" id="cfg">Anahtarları değiştir</button></div>`;
      $('#li').onclick = login; $('#cfg').onclick = () => renderSetup();
      return;
    }
    await renderApp();
  } catch (e) { renderSetup(e.message); }
})();

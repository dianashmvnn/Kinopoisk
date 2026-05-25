// ─── STATE ─────────────────────────────────────────────────────────────────
let currentUser = null;
let currentPath = '/';
let heroMovies = [];
let heroIndex = 0;
let heroTimer = null;
let selectedPlan = null;
let selectedRating = 0;
let searchTimeout = null;

// ─── INIT ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await fetchUser();
  handleRoute();
  window.addEventListener('popstate', handleRoute);
  window.addEventListener('scroll', () => {
    document.getElementById('navbar').classList.toggle('solid', window.scrollY > 40);
  });
});

// ─── ROUTING ────────────────────────────────────────────────────────────────
function navigate(path) {
  if (path !== window.location.pathname) {
    history.pushState({}, '', path);
    handleRoute();
    window.scrollTo(0, 0);
  }
}

function handleRoute() {
  const path = window.location.pathname;
  currentPath = path;
  const app = document.getElementById('app');

  if (path === '/') renderHome(app);
  else if (path === '/movies') renderCatalog(app, '');
  else if (path === '/series') renderCatalog(app, 'Сериал');
  else if (path === '/new') renderCatalog(app, '', 'year');
  else if (path.startsWith('/movie/')) {
    const id = path.split('/')[2];
    renderMoviePage(app, id);
  }
  else if (path === '/subscribe') renderSubscribePage(app);
  else if (path === '/profile') {
    if (!currentUser) { openModal('login-modal'); navigate('/'); }
    else renderProfilePage(app);
  }
  else if (path === '/watchlist') {
    if (!currentUser) { openModal('login-modal'); navigate('/'); }
    else renderWatchlistPage(app);
  }
  else if (path === '/admin') {
    if (!currentUser || currentUser.id !== 1) { navigate('/'); }
    else renderAdminPage(app);
  }
  else renderHome(app);
}

// ─── API ─────────────────────────────────────────────────────────────────────
async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return res.json();
}

async function fetchUser() {
  const data = await api('/api/me');
  currentUser = data.user;
  renderNavActions();
}

// ─── NAV ─────────────────────────────────────────────────────────────────────
function renderNavActions() {
  const el = document.getElementById('nav-actions');
  if (!currentUser) {
    el.innerHTML = `
      <button onclick="navigate('/subscribe')" class="btn-subscribe">Подписка</button>
      <button onclick="openModal('login-modal')" class="btn-login">Войти</button>`;
  } else {
    const initials = currentUser.username.charAt(0).toUpperCase();
    const subLabel = currentUser.subscription === 'premium' ? 'Премиум' : currentUser.subscription === 'basic' ? 'Базовый' : 'Бесплатно';
    el.innerHTML = `
      <div class="user-menu">
        <div class="user-avatar" onclick="toggleDropdown()">${initials}</div>
        <div class="user-dropdown hidden" id="user-dropdown">
          <div style="padding:12px 16px;border-bottom:1px solid var(--border)">
            <div style="font-weight:600;font-size:13px">${currentUser.username}</div>
            <div style="font-size:11px;color:var(--text3);margin-top:2px">${subLabel}</div>
          </div>
          <a onclick="navigate('/profile');closeDropdown()">👤 Профиль</a>
          <a onclick="navigate('/watchlist');closeDropdown()">🎬 Мой список</a>
          ${currentUser.id === 1 ? `<a onclick="navigate('/admin');closeDropdown()">⚙️ Управление</a>` : ''}
          <a onclick="navigate('/subscribe');closeDropdown()">⭐ Подписка</a>
          <a class="logout" onclick="doLogout()">Выйти</a>
        </div>
      </div>`;
  }
}

function toggleDropdown() {
  const d = document.getElementById('user-dropdown');
  if (d) d.classList.toggle('hidden');
}
function closeDropdown() {
  const d = document.getElementById('user-dropdown');
  if (d) d.classList.add('hidden');
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.user-menu')) closeDropdown();
});

// ─── HOME PAGE ───────────────────────────────────────────────────────────────
async function renderHome(app) {
  app.innerHTML = `<div class="loader"><div class="spinner"></div></div>`;
  const data = await api('/api/movies/featured');
  heroMovies = data.featured;

  app.innerHTML = `
    <div class="hero" id="hero-section">
      <div class="hero-bg" id="hero-bg"></div>
      <div class="hero-content" id="hero-content"></div>
    </div>
    <section class="section">
      <div class="section-header">
        <h2 class="section-title">НОВИНКИ</h2>
        <span class="section-more" onclick="navigate('/new')">Все →</span>
      </div>
      <div class="movies-scroll">${data.new.map(cardHTML).join('')}</div>
    </section>
    <section class="section">
      <div class="section-header">
        <h2 class="section-title">ПОПУЛЯРНОЕ</h2>
        <span class="section-more" onclick="navigate('/movies')">Все →</span>
      </div>
      <div class="movies-scroll">${data.popular.map(cardHTML).join('')}</div>
    </section>`;

  renderHero(0);
  clearInterval(heroTimer);
  heroTimer = setInterval(() => renderHero((heroIndex + 1) % heroMovies.length), 6000);
}

function renderHero(idx) {
  heroIndex = idx;
  const m = heroMovies[idx];
  if (!m) return;
  const bg = document.getElementById('hero-bg');
  const content = document.getElementById('hero-content');
  if (!bg || !content) return;

  bg.style.backgroundImage = m.poster ? `url(${m.poster})` : 'linear-gradient(135deg, #1a1a2e, #16213e)';
  content.innerHTML = `
    <div class="hero-badge">
      <span class="hero-tag">${m.genre?.split(',')[0] || 'Кино'}</span>
      ${m.age_rating ? `<span class="hero-tag">${m.age_rating}</span>` : ''}
    </div>
    <h1 class="hero-title">${m.title}</h1>
    <div class="hero-meta">
      <div class="hero-rating"><span class="rating-kp">★ ${m.rating_kp}</span></div>
      <span>${m.year}</span>
      <span>${m.duration ? m.duration + ' мин' : ''}</span>
      <span>${m.country || ''}</span>
    </div>
    <p class="hero-desc">${m.description}</p>
    <div class="hero-actions">
      <button class="btn-primary" onclick="navigate('/movie/${m.id}')">▶ Смотреть</button>
      <button class="btn-secondary" onclick="navigate('/movie/${m.id}')">Подробнее</button>
    </div>
    <div class="hero-dots">${heroMovies.map((_,i) => `<div class="hero-dot ${i===idx?'active':''}" onclick="renderHero(${i})"></div>`).join('')}</div>`;
}

// ─── CATALOG PAGE ─────────────────────────────────────────────────────────────
async function renderCatalog(app, genreFilter = '', sortInit = 'rating') {
  let page = 1, sort = sortInit, genre = genreFilter;
  const genres = ['Драма', 'Комедия', 'Боевик', 'Триллер', 'Фантастика', 'Фэнтези', 'Криминал', 'Ужасы', 'Мелодрама', 'Анимация'];

  app.innerHTML = `
    <div class="catalog-page">
      <h1>${genre ? genre : (sort === 'year' ? 'Новинки' : 'Все фильмы')}</h1>
      <div class="catalog-filters">
        <select class="filter-select" id="sort-select" onchange="catalogSort(this.value)">
          <option value="rating" ${sort==='rating'?'selected':''}>По рейтингу</option>
          <option value="year" ${sort==='year'?'selected':''}>По году</option>
          <option value="views" ${sort==='views'?'selected':''}>Популярные</option>
        </select>
        <button class="genre-btn ${!genre?'active':''}" onclick="catalogGenre('')">Все</button>
        ${genres.map(g => `<button class="genre-btn ${genre===g?'active':''}" onclick="catalogGenre('${g}')">${g}</button>`).join('')}
      </div>
      <div id="movies-grid" class="movies-grid"></div>
      <div id="pagination" class="pagination"></div>
    </div>`;

  async function load() {
    document.getElementById('movies-grid').innerHTML = `<div class="loader" style="grid-column:1/-1"><div class="spinner"></div></div>`;
    const data = await api(`/api/movies?genre=${encodeURIComponent(genre)}&sort=${sort}&page=${page}`);
    document.getElementById('movies-grid').innerHTML = data.movies.length
      ? data.movies.map(m => cardHTML(m, true)).join('')
      : `<div class="empty-state" style="grid-column:1/-1"><div class="icon">🎬</div><p>Фильмы не найдены</p></div>`;
    // Pagination
    let pg = '';
    for (let i = 1; i <= data.pages; i++) {
      pg += `<button class="page-btn ${i===page?'active':''}" onclick="catalogPage(${i})">${i}</button>`;
    }
    document.getElementById('pagination').innerHTML = pg;
  }

  window.catalogSort = v => { sort = v; page = 1; load(); };
  window.catalogGenre = g => {
    genre = g;
    document.querySelectorAll('.genre-btn').forEach(b => b.classList.toggle('active', b.textContent === (g||'Все')));
    page = 1; load();
  };
  window.catalogPage = p => { page = p; load(); window.scrollTo(0,0); };

  load();
}

// ─── MOVIE PAGE ───────────────────────────────────────────────────────────────
async function renderMoviePage(app, id) {
  app.innerHTML = `<div class="loader" style="padding:120px"><div class="spinner"></div></div>`;
  const m = await api(`/api/movies/${id}`);
  if (m.error) { app.innerHTML = `<div class="empty-state"><p>Фильм не найден</p></div>`; return; }

  const genreList = m.genre ? m.genre.split(',').map(g => `<span class="hero-tag">${g.trim()}</span>`).join('') : '';
  const watchlistBtn = m.in_watchlist
    ? `<button class="btn-watchlist active" id="wl-btn" onclick="toggleWatchlist(${m.id})">✓ В моём списке</button>`
    : `<button class="btn-watchlist" id="wl-btn" onclick="toggleWatchlist(${m.id})">+ В мой список</button>`;

  app.innerHTML = `
    <div class="movie-page">
      <div class="movie-hero" style="background-image:url(${m.poster})">
        <div class="movie-hero-content">
          <div class="hero-badge">${genreList}</div>
          <h1 style="font-family:var(--font-display);font-size:clamp(32px,5vw,64px);letter-spacing:2px">${m.title}</h1>
        </div>
      </div>
      <div class="movie-main">
        <div>
          <div class="movie-poster-big">
            ${m.poster ? `<img src="${m.poster}" alt="${m.title}">` : `<div class="card-poster-placeholder">🎬</div>`}
          </div>
        </div>
        <div class="movie-info">
          <h1>${m.title}</h1>
          ${m.title_en ? `<p class="title-en">${m.title_en}</p>` : ''}
          <div class="movie-ratings">
            ${m.rating_kp ? `<div class="rating-box"><div class="label">КиноПоиск</div><div class="value">${m.rating_kp}</div></div>` : ''}
            ${m.rating_imdb ? `<div class="rating-box"><div class="label">IMDb</div><div class="value">${m.rating_imdb}</div></div>` : ''}
          </div>
          <div class="movie-meta-grid">
            ${m.year ? `<div class="meta-item"><span class="meta-label">Год: </span><span class="meta-value">${m.year}</span></div>` : ''}
            ${m.country ? `<div class="meta-item"><span class="meta-label">Страна: </span><span class="meta-value">${m.country}</span></div>` : ''}
            ${m.director ? `<div class="meta-item"><span class="meta-label">Режиссёр: </span><span class="meta-value">${m.director}</span></div>` : ''}
            ${m.duration ? `<div class="meta-item"><span class="meta-label">Длительность: </span><span class="meta-value">${m.duration} мин</span></div>` : ''}
            ${m.age_rating ? `<div class="meta-item"><span class="meta-label">Возраст: </span><span class="meta-value">${m.age_rating}</span></div>` : ''}
            ${m.actors ? `<div class="meta-item" style="grid-column:1/-1"><span class="meta-label">Актёры: </span><span class="meta-value">${m.actors}</span></div>` : ''}
          </div>
          ${m.description ? `<p class="movie-desc">${m.description}</p>` : ''}
          <div class="movie-actions">
            ${m.has_video
              ? (m.is_premium && (!currentUser || currentUser.subscription === 'free')
                  ? `<button class="btn-primary" onclick="navigate('/subscribe')">⭐ Смотреть (Подписка)</button>`
                  : `<button class="btn-primary" onclick="playMovie(${m.id})">▶ Смотреть</button>`)
              : `<button class="btn-secondary" disabled style="opacity:.5">Скоро в сети</button>`}
            ${currentUser ? watchlistBtn : ''}
            ${m.trailer_url ? `<button class="btn-secondary" onclick="window.open('${m.trailer_url}','_blank')">▶ Трейлер</button>` : ''}
          </div>
        </div>
      </div>

      <div class="reviews-section">
        <h2>ОТЗЫВЫ И ОЦЕНКИ</h2>
        ${currentUser ? `
          <div class="review-form">
            <p style="font-size:13px;color:var(--text2);margin-bottom:10px">Ваша оценка:</p>
            <div class="stars-input" id="stars-input">
              ${[1,2,3,4,5,6,7,8,9,10].map(i => `<span class="star-btn ${m.user_review && i <= m.user_review.rating ? 'active':''}" onclick="setRating(${i})">${i <= 5 ? '★' : '★'}</span>`).join('')}
            </div>
            <div class="form-group" style="margin-top:12px">
              <textarea id="review-text" rows="3" placeholder="Напишите отзыв (необязательно)..." style="resize:vertical">${m.user_review?.text || ''}</textarea>
            </div>
            <button class="btn-primary" onclick="submitReview(${m.id})" style="padding:9px 20px;font-size:13px">Оставить оценку</button>
          </div>` : `<p style="color:var(--text2);font-size:13px;margin-bottom:20px">
            <span onclick="openModal('login-modal')" style="color:var(--accent);cursor:pointer">Войдите</span>, чтобы оставить оценку
          </p>`}
        ${m.reviews.length ? m.reviews.map(r => `
          <div class="review-card">
            <div class="review-header">
              <span class="review-user">${r.username}</span>
              <span class="review-stars">${'★'.repeat(Math.round(r.rating/2))}${'☆'.repeat(5 - Math.round(r.rating/2))} ${r.rating}/10</span>
            </div>
            ${r.text ? `<p class="review-text">${r.text}</p>` : ''}
          </div>`).join('')
          : `<div class="empty-state"><div class="icon">💬</div><p>Нет отзывов. Будьте первым!</p></div>`}
      </div>
    </div>`;

  if (m.user_review) selectedRating = m.user_review.rating;
}

function setRating(n) {
  selectedRating = n;
  document.querySelectorAll('.star-btn').forEach((s, i) => {
    s.classList.toggle('active', i < n);
  });
}

async function submitReview(movieId) {
  if (!selectedRating) { showToast('Выберите оценку', 'error'); return; }
  const text = document.getElementById('review-text').value;
  await api(`/api/movies/${movieId}/review`, { method: 'POST', body: { rating: selectedRating, text } });
  showToast('Оценка сохранена!', 'success');
  renderMoviePage(document.getElementById('app'), movieId);
}

// ─── WATCHLIST ────────────────────────────────────────────────────────────────
async function toggleWatchlist(movieId) {
  if (!currentUser) { openModal('login-modal'); return; }
  const btn = document.getElementById('wl-btn');
  const inList = btn.classList.contains('active');
  const method = inList ? 'DELETE' : 'POST';
  const data = await api(`/api/watchlist/${movieId}`, { method });
  btn.classList.toggle('active', data.in_watchlist);
  btn.textContent = data.in_watchlist ? '✓ В моём списке' : '+ В мой список';
  showToast(data.in_watchlist ? 'Добавлено в список' : 'Удалено из списка', 'success');
}

async function renderWatchlistPage(app) {
  app.innerHTML = `<div class="loader" style="padding:120px"><div class="spinner"></div></div>`;
  const data = await api('/api/watchlist');
  app.innerHTML = `
    <div class="catalog-page">
      <h1>МОЙ СПИСОК</h1>
      <div class="movies-grid">
        ${data.movies.length ? data.movies.map(m => cardHTML(m, true)).join('') : `<div class="empty-state" style="grid-column:1/-1"><div class="icon">🎬</div><p>Список пуст. Добавляйте фильмы!</p></div>`}
      </div>
    </div>`;
}

// ─── PLAYER ───────────────────────────────────────────────────────────────────
async function playMovie(movieId) {
  if (!currentUser) { openModal('login-modal'); return; }
  const data = await api(`/api/movies/${movieId}/watch`);
  if (data.error === 'premium_required') {
    showToast('Требуется подписка Премиум', 'error');
    navigate('/subscribe');
    return;
  }
  document.getElementById('player-title').textContent = data.title;
  document.getElementById('video-src').src = data.video_url;
  const player = document.getElementById('main-player');
  player.load();
  document.getElementById('player-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closePlayer() {
  const player = document.getElementById('main-player');
  player.pause();
  player.src = '';
  document.getElementById('player-overlay').classList.add('hidden');
  document.body.style.overflow = '';
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closePlayer();
});

// ─── SUBSCRIBE PAGE ───────────────────────────────────────────────────────────
async function renderSubscribePage(app) {
  app.innerHTML = `
    <div class="subscribe-page">
      <h1>ВЫБЕРИТЕ ПОДПИСКУ</h1>
      <p>Смотрите фильмы без рекламы в высоком качестве</p>
      <div class="plans-grid">
        <div class="plan-card" onclick="selectPlan('basic')">
          <div class="plan-name">Базовый</div>
          <div class="plan-price">199 <span>₽</span></div>
          <div class="plan-period">в месяц</div>
          <ul class="plan-features">
            <li>HD качество (1080p)</li>
            <li>Без рекламы</li>
            <li>1 устройство</li>
            <li>Базовый каталог</li>
          </ul>
          <button class="btn-primary w-full">Выбрать</button>
        </div>
        <div class="plan-card featured" onclick="selectPlan('premium')">
          <div class="plan-featured-label">🔥 Популярный</div>
          <div class="plan-name">Премиум</div>
          <div class="plan-price">399 <span>₽</span></div>
          <div class="plan-period">в месяц</div>
          <ul class="plan-features">
            <li>4K Ultra HD</li>
            <li>Без рекламы</li>
            <li>4 устройства</li>
            <li>Полный каталог</li>
            <li>Эксклюзивный контент</li>
            <li>Загрузка офлайн</li>
          </ul>
          <button class="btn-primary w-full">Выбрать</button>
        </div>
        <div class="plan-card" onclick="selectPlan('premium_year')">
          <div class="plan-name">Премиум Год</div>
          <div class="plan-price">2990 <span>₽</span></div>
          <div class="plan-period">в год • экономия 30%</div>
          <ul class="plan-features">
            <li>Всё из Премиум</li>
            <li>Выгода 1 798 ₽</li>
            <li>Приоритетная поддержка</li>
          </ul>
          <button class="btn-primary w-full">Выбрать</button>
        </div>
      </div>
    </div>`;
}

function selectPlan(plan) {
  if (!currentUser) { openModal('login-modal'); return; }
  selectedPlan = plan;
  const names = { basic: 'Базовый — 199 ₽/мес', premium: 'Премиум — 399 ₽/мес', premium_year: 'Премиум Год — 2990 ₽/год' };
  document.getElementById('pay-plan-info').textContent = `Тариф: ${names[plan]}`;
  openModal('pay-modal');
}

function formatCard(input) {
  let v = input.value.replace(/\D/g, '').substring(0, 16);
  input.value = v.replace(/(.{4})/g, '$1 ').trim();
}

async function submitPayment(e) {
  e.preventDefault();
  if (!selectedPlan) return;
  const btn = document.getElementById('pay-btn');
  btn.textContent = 'Обработка...'; btn.disabled = true;
  const card = document.getElementById('card-number').value.replace(/\s/g, '');
  await new Promise(r => setTimeout(r, 1500)); // Simulate payment
  const data = await api('/api/subscribe', { method: 'POST', body: { plan: selectedPlan, card } });
  btn.textContent = 'Оплатить'; btn.disabled = false;
  if (data.ok) {
    closeModal('pay-modal');
    currentUser.subscription = data.subscription;
    renderNavActions();
    showToast('Подписка активирована! 🎉', 'success');
    navigate('/');
  } else {
    document.getElementById('pay-error').textContent = data.error || 'Ошибка оплаты';
  }
}

// ─── PROFILE PAGE ─────────────────────────────────────────────────────────────
async function renderProfilePage(app) {
  const u = currentUser;
  const expires = u.sub_expires ? new Date(u.sub_expires).toLocaleDateString('ru-RU') : null;
  app.innerHTML = `
    <div class="profile-page">
      <div class="profile-header">
        <div class="profile-avatar">${u.username.charAt(0).toUpperCase()}</div>
        <div>
          <div class="profile-name">${u.username}</div>
          <div class="profile-sub">${u.email}</div>
        </div>
      </div>
      <div class="profile-section">
        <h3>Подписка</h3>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div>
            <span class="sub-badge ${u.subscription}">${u.subscription === 'premium' ? '⭐ Премиум' : u.subscription === 'basic' ? 'Базовый' : 'Бесплатный'}</span>
            ${expires ? `<p style="font-size:12px;color:var(--text3);margin-top:6px">Действует до ${expires}</p>` : ''}
          </div>
          <button class="btn-primary" onclick="navigate('/subscribe')">Улучшить план</button>
        </div>
      </div>
      <div class="profile-section">
        <h3>Быстрые ссылки</h3>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn-secondary" onclick="navigate('/watchlist')">🎬 Мой список</button>
          <button class="btn-secondary" onclick="navigate('/movies')">🎥 Каталог</button>
        </div>
      </div>
    </div>`;
}

// ─── ADMIN PAGE ───────────────────────────────────────────────────────────────
async function renderAdminPage(app) {
  const data = await api('/api/movies?page=1&sort=rating');
  app.innerHTML = `
    <div class="admin-page">
      <h1>⚙️ Панель управления</h1>
      <div class="admin-form">
        <h2>Добавить фильм</h2>
        <div class="form-grid">
          <div class="form-group"><label>Название (рус)</label><input id="a-title" placeholder="Название"></div>
          <div class="form-group"><label>Название (eng)</label><input id="a-title-en" placeholder="Title"></div>
          <div class="form-group"><label>Год</label><input id="a-year" type="number" placeholder="2024"></div>
          <div class="form-group"><label>Длительность (мин)</label><input id="a-duration" type="number" placeholder="120"></div>
          <div class="form-group"><label>Жанр</label><input id="a-genre" placeholder="Драма, Триллер"></div>
          <div class="form-group"><label>Страна</label><input id="a-country" placeholder="США"></div>
          <div class="form-group"><label>Режиссёр</label><input id="a-director" placeholder="Имя Фамилия"></div>
          <div class="form-group"><label>Актёры</label><input id="a-actors" placeholder="Актёр 1, Актёр 2"></div>
          <div class="form-group"><label>Рейтинг КП</label><input id="a-kp" type="number" step="0.1" placeholder="8.5"></div>
          <div class="form-group"><label>Рейтинг IMDb</label><input id="a-imdb" type="number" step="0.1" placeholder="8.3"></div>
          <div class="form-group"><label>Возрастной рейтинг</label><input id="a-age" placeholder="16+"></div>
          <div class="form-group">
            <label>Требует подписку</label>
            <select id="a-premium" class="filter-select" style="width:100%">
              <option value="false">Нет (бесплатный)</option>
              <option value="true">Да (Premium)</option>
            </select>
          </div>
        </div>
        <div class="form-group"><label>URL постера</label><input id="a-poster" placeholder="https://..."></div>
        <div class="form-group"><label>Файл видео (в папке static/videos/)</label><input id="a-video" placeholder="movie.mp4"></div>
        <div class="form-group"><label>URL трейлера</label><input id="a-trailer" placeholder="https://youtube.com/..."></div>
        <div class="form-group"><label>Описание</label><textarea id="a-desc" rows="4" placeholder="Описание фильма..."></textarea></div>
        <button class="btn-primary" onclick="adminAddMovie()">Добавить фильм</button>
      </div>
      <h2 style="font-family:var(--font-display);font-size:22px;margin-bottom:16px">Фильмы в базе (${data.total})</h2>
      <table class="admin-table">
        <thead><tr><th>ID</th><th>Название</th><th>Год</th><th>КП</th><th>Premium</th><th>Видео</th><th></th></tr></thead>
        <tbody>${data.movies.map(m => `
          <tr>
            <td>${m.id}</td>
            <td><a onclick="navigate('/movie/${m.id}')" style="color:var(--accent);cursor:pointer">${m.title}</a></td>
            <td>${m.year}</td>
            <td>${m.rating_kp}</td>
            <td>${m.is_premium ? '⭐' : '—'}</td>
            <td>${m.has_video !== false ? '✓' : '✗'}</td>
            <td><button class="btn-danger" onclick="adminDeleteMovie(${m.id})">Удалить</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

async function adminAddMovie() {
  const body = {
    title: document.getElementById('a-title').value,
    title_en: document.getElementById('a-title-en').value,
    year: parseInt(document.getElementById('a-year').value) || 2024,
    duration: parseInt(document.getElementById('a-duration').value) || 0,
    genre: document.getElementById('a-genre').value,
    country: document.getElementById('a-country').value,
    director: document.getElementById('a-director').value,
    actors: document.getElementById('a-actors').value,
    rating_kp: parseFloat(document.getElementById('a-kp').value) || 0,
    rating_imdb: parseFloat(document.getElementById('a-imdb').value) || 0,
    age_rating: document.getElementById('a-age').value || '16+',
    is_premium: document.getElementById('a-premium').value === 'true',
    poster: document.getElementById('a-poster').value,
    video_file: document.getElementById('a-video').value,
    trailer_url: document.getElementById('a-trailer').value,
    description: document.getElementById('a-desc').value,
  };
  if (!body.title) { showToast('Введите название', 'error'); return; }
  const data = await api('/api/admin/movies', { method: 'POST', body });
  if (data.ok) { showToast('Фильм добавлен!', 'success'); renderAdminPage(document.getElementById('app')); }
  else showToast(data.error || 'Ошибка', 'error');
}

async function adminDeleteMovie(id) {
  if (!confirm('Удалить фильм?')) return;
  await api(`/api/admin/movies/${id}`, { method: 'DELETE' });
  showToast('Удалено', 'success');
  renderAdminPage(document.getElementById('app'));
}

// ─── SEARCH ───────────────────────────────────────────────────────────────────
function handleSearch(q) {
  clearTimeout(searchTimeout);
  const dropdown = document.getElementById('search-results');
  if (!q.trim()) { dropdown.innerHTML = ''; return; }
  searchTimeout = setTimeout(async () => {
    const data = await api(`/api/movies?q=${encodeURIComponent(q)}&page=1`);
    dropdown.innerHTML = data.movies.slice(0, 6).map(m => `
      <div class="search-item" onclick="navigate('/movie/${m.id}');document.getElementById('search-results').innerHTML='';document.getElementById('search-input').value=''">
        ${m.poster ? `<img src="${m.poster}" alt="">` : '<div style="width:36px;height:52px;background:var(--bg3);border-radius:4px"></div>'}
        <div class="search-item-info">
          <div class="search-item-title">${m.title}</div>
          <div class="search-item-sub">${m.year} · ${m.genre?.split(',')[0] || ''}</div>
        </div>
        <span style="font-size:12px;color:var(--gold)">★ ${m.rating_kp}</span>
      </div>`).join('') || '<div style="padding:14px;color:var(--text3);font-size:13px">Ничего не найдено</div>';
  }, 300);
}

document.addEventListener('click', e => {
  if (!e.target.closest('.nav-search')) document.getElementById('search-results').innerHTML = '';
});

// ─── AUTH ─────────────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
  document.querySelectorAll('.tab-btn').forEach((b, i) => b.classList.toggle('active', (i === 0) === (tab === 'login')));
}

async function submitLogin(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = await api('/api/login', { method: 'POST', body: { email: fd.get('email'), password: fd.get('password') } });
  if (data.error) { document.getElementById('login-error').textContent = data.error; return; }
  currentUser = data.user;
  renderNavActions();
  closeModal('login-modal');
  showToast(`Добро пожаловать, ${data.user.username}!`, 'success');
  await fetchUser();
  handleRoute();
}

async function submitRegister(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = await api('/api/register', { method: 'POST', body: { username: fd.get('username'), email: fd.get('email'), password: fd.get('password') } });
  if (data.error) { document.getElementById('register-error').textContent = data.error; return; }
  currentUser = data.user;
  renderNavActions();
  closeModal('login-modal');
  showToast(`Добро пожаловать, ${data.user.username}!`, 'success');
  await fetchUser();
}

async function doLogout() {
  await api('/api/logout', { method: 'POST' });
  currentUser = null;
  renderNavActions();
  navigate('/');
  showToast('Вы вышли из аккаунта', 'success');
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function cardHTML(m, grid = false) {
  return `
    <div class="movie-card${grid ? '' : ''}" onclick="navigate('/movie/${m.id}')">
      <div class="card-poster-wrap">
        ${m.poster ? `<img class="card-poster" src="${m.poster}" alt="${m.title}" loading="lazy">` : `<div class="card-poster-placeholder">🎬</div>`}
        <div class="card-overlay"><div class="play-icon">▶</div></div>
        ${m.rating_kp ? `<div class="card-rating">★ ${m.rating_kp}</div>` : ''}
        ${m.is_premium ? `<div class="card-badge premium-badge">⭐</div>` : ''}
      </div>
      <div class="card-info">
        <div class="card-title">${m.title}</div>
        <div class="card-sub">${[m.year, m.genre?.split(',')[0]].filter(Boolean).join(' · ')}</div>
      </div>
    </div>`;
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
  document.body.style.overflow = '';
}

let toastTimer;
function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

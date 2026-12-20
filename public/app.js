
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;',
  '"': '&quot;', "'": '&#39;'
}[c]));

async function api(path) {
  const r = await fetch(path, {
    headers: { Accept: 'application/json' }
  });
  if (!r.ok) throw new Error('Request failed');
  return r.json();
}

if (document.getElementById('movieGrid')) {
  let active = 'All';
  let movies = [];
  let heroMovies = [];
  let slideIndex = 0;
  let slideTimer;

  const grid = document.getElementById('movieGrid');
  const search = document.getElementById('searchInput');
  const track = document.getElementById('sliderTrack');
  const dots = document.getElementById('sliderDots');
  const position = document.getElementById('sliderPosition');

  function languages(m) {
    return String(m.language || '')
      .split(',')
      .map(x => x.trim())
      .filter(Boolean);
  }

  function render() {
    const q = search.value.trim().toLowerCase();

    const items = movies.filter(m => {
      const langs = languages(m);

      const languageMatch =
        active === 'All' ||
        (active === 'Other'
          ? !langs.some(x =>
              ['Kannada', 'Hindi', 'Tamil', 'Telugu']
                .includes(x)
            )
          : langs.some(x =>
              x.toLowerCase() === active.toLowerCase()
            ));

      const searchText = [
        m.title, m.language, m.genre, m.year
      ].join(' ').toLowerCase();

      return languageMatch && searchText.includes(q);
    });

    document.getElementById('movieCount').textContent =
      items.length + ' TITLES';

    document.getElementById('emptyState').classList.toggle(
      'hidden', items.length > 0
    );

    grid.innerHTML = items.map(m => `
      <article class="movie-card" tabindex="0"
        data-id="${esc(m.id)}">
        <div class="poster-wrap">
          ${m.poster
            ? `<img loading="lazy"
                src="${esc(m.poster)}"
                alt="${esc(m.title)} poster"
                onerror="this.outerHTML='<div class=\\\\'poster-placeholder\\\\'>POSTER UNAVAILABLE</div>'">`
            : '<div class="poster-placeholder">NEXORA</div>'}
        </div>
        <h3>${esc(m.title)}</h3>
        <div class="movie-meta">
          ${esc(m.language)} · ${esc(m.year)}
          ${m.genre ? ' · ' + esc(m.genre) : ''}
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('.movie-card').forEach(card => {
      card.addEventListener('click', () =>
        openMovie(card.dataset.id)
      );

      card.addEventListener('keydown', e => {
        if (e.key === 'Enter') openMovie(card.dataset.id);
      });
    });
  }

  function openMovie(id) {
    const m = movies.find(x => String(x.id) === String(id));
    if (!m) return;

    document.getElementById('modalPoster').src = m.poster || '';
    document.getElementById('modalPoster').alt =
      m.title + ' poster';

    document.getElementById('modalTitle').textContent = m.title;

    document.getElementById('modalMeta').textContent =
      [m.language, m.year, m.genre]
        .filter(Boolean).join(' · ');

    document.getElementById('modalDescription').textContent =
      m.description || 'Movie details will be added soon.';

    const link = document.getElementById('watchLink');
    link.href = m.link || '#';
    link.style.display = m.link ? 'inline-flex' : 'none';

    document.getElementById('movieModal')
      .classList.remove('hidden');
  }

  function closeMovie() {
    document.getElementById('movieModal')
      .classList.add('hidden');
  }

  document.getElementById('modalClose').onclick = closeMovie;

  document.querySelector('.modal-backdrop')
    .onclick = closeMovie;

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMovie();
  });

  search.addEventListener('input', render);

  document.querySelectorAll('.filter').forEach(b => {
    b.addEventListener('click', () => {
      active = b.dataset.filter;

      document.querySelectorAll('.filter').forEach(x =>
        x.classList.toggle('active', x === b)
      );

      render();
    });
  });

  document.getElementById('year').textContent =
    new Date().getFullYear();

  // Latest five movie slider
  function renderHero() {
    if (!track || !dots) return;

    heroMovies = movies.slice(0, 5);
    slideIndex = 0;

    if (!heroMovies.length) {
      track.innerHTML = `
        <div class="slider-loading">
          No movies available yet.
        </div>`;
      dots.innerHTML = '';
      if (position) position.textContent = '00 / 00';
      return;
    }

    track.innerHTML = heroMovies.map((m, i) => `
      <article class="hero-slide ${i === 0 ? 'active' : ''}"
        style="background-image:url('${esc(m.poster || '')}')">
        <div class="hero-slide-overlay">
          <small>${esc(m.language || 'MOVIE')}</small>
          <h2>${esc(m.title)}</h2>
          <span>${esc(m.year || '')}</span>
          <button type="button" class="hero-view-btn"
            data-hero-id="${esc(m.id)}">
            View details ↗
          </button>
        </div>
      </article>
    `).join('');

    dots.innerHTML = heroMovies.map((m, i) => `
      <button type="button"
        class="hero-dot ${i === 0 ? 'active' : ''}"
        data-slide="${i}"
        aria-label="Show movie ${i + 1}">
      </button>
    `).join('');

    track.querySelectorAll('[data-hero-id]').forEach(btn => {
      btn.onclick = () => openMovie(btn.dataset.heroId);
    });

    dots.querySelectorAll('[data-slide]').forEach(btn => {
      btn.onclick = () => {
        showSlide(Number(btn.dataset.slide));
        startSlider();
      };
    });

    showSlide(0);
    startSlider();
  }

  function showSlide(index) {
    if (!heroMovies.length) return;

    slideIndex =
      (index + heroMovies.length) % heroMovies.length;

    track.querySelectorAll('.hero-slide').forEach((el, i) => {
      el.classList.toggle('active', i === slideIndex);
    });

    dots.querySelectorAll('.hero-dot').forEach((el, i) => {
      el.classList.toggle('active', i === slideIndex);
    });

    if (position) {
      position.textContent =
        String(slideIndex + 1).padStart(2, '0') +
        ' / ' +
        String(heroMovies.length).padStart(2, '0');
    }
  }

  function startSlider() {
    clearInterval(slideTimer);

    if (heroMovies.length > 1) {
      slideTimer = setInterval(() => {
        showSlide(slideIndex + 1);
      }, 4000);
    }
  }

  const prev = document.getElementById('sliderPrev');
  const next = document.getElementById('sliderNext');

  if (prev) {
    prev.onclick = () => {
      showSlide(slideIndex - 1);
      startSlider();
    };
  }

  if (next) {
    next.onclick = () => {
      showSlide(slideIndex + 1);
      startSlider();
    };
  }

  Promise.all([
    api('/api/movies'),
    api('/api/config')
  ]).then(([data, cfg]) => {
    movies = data.movies || [];

    const url = cfg.telegram || 'https://t.me/';

    ['telegramTop', 'telegramBanner'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.href = url;
    });

    render();
    renderHero();

  }).catch(() => {
    document.getElementById('emptyState').textContent =
      'Unable to load movies. Please try again later.';

    document.getElementById('emptyState')
      .classList.remove('hidden');
  });
}

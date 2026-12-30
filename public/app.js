
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

async function api(path) {
  const response = await fetch(path, {
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

(() => {
  const $ = id => document.getElementById(id);
  const grid = $('movieGrid');
  if (!grid) return;

  let movies = [];
  let activeLanguage = 'All';
  let activeGenre = '';
  let heroMovies = [];
  let slideIndex = 0;
  let slideTimer = null;

  const search = $('searchInput');
  const trendingRow = $('trendingRow');
  const recentRow = $('recentRow');
  const heroImage = $('heroImage');

  const getLanguages = movie =>
    String(movie.language || '')
      .split(',')
      .map(x => x.trim())
      .filter(Boolean);

  const getDate = movie =>
    new Date(movie.created_at || movie.createdAt || 0).getTime() || 0;

  function posterCard(movie) {
    const details = [
      movie.language || 'Movie',
      movie.year || '',
      movie.genre || ''
    ].filter(Boolean).join(' · ');

    return `
      <article class="nh-poster-card" tabindex="0"
        role="button" data-open="${esc(movie.id)}">
        <div class="nh-poster">
          ${movie.poster ? `
            <img loading="lazy"
              src="${esc(movie.poster)}"
              alt="${esc(movie.title)} poster"
              onerror="this.style.display='none';this.nextElementSibling.hidden=false">
          ` : ''}
          <div class="nh-poster-fallback"
            ${movie.poster ? 'hidden' : ''}>NEXORA</div>

          <span class="nh-hd">HD</span>

          <div class="nh-poster-overlay">
            <span>${esc(movie.language || 'Movie')}</span>
            <b>${esc(movie.year || '')}</b>
          </div>
        </div>
        <h3>${esc(movie.title || 'Untitled')}</h3>
        <p>${esc(details)}</p>
      </article>`;
  }

  function bindPosterClicks(root) {
    root.querySelectorAll('[data-open]').forEach(card => {
      const open = () => openMovie(card.dataset.open);

      card.addEventListener('click', open);
      card.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      });
    });
  }

  function renderRows() {
    // Keep the featured hero movie out of the two poster rows so the same
    // uploaded poster is not repeated immediately below the large banner.
    const featuredId = heroMovies[0]?.id ?? movies[0]?.id;
    const lowerMovies = movies.filter(movie =>
      String(movie.id) !== String(featuredId)
    );
    const trending = lowerMovies.slice(0, 8);
    const recent = [...lowerMovies]
      .sort((a, b) => getDate(b) - getDate(a))
      .slice(0, 8);

    trendingRow.innerHTML = trending.length
      ? trending.map(posterCard).join('')
      : '<p class="nh-loading">No movies added yet.</p>';

    recentRow.innerHTML = recent.length
      ? recent.map(posterCard).join('')
      : '<p class="nh-loading">No recent movies yet.</p>';

    bindPosterClicks(trendingRow);
    bindPosterClicks(recentRow);
  }

  function renderAll() {
    const query = (search?.value || '').trim().toLowerCase();

    const items = movies.filter(movie => {
      const langs = getLanguages(movie);

      const languageMatch = activeLanguage === 'All' ||
        (activeLanguage === 'Other'
          ? !langs.some(x =>
              ['Kannada', 'Hindi', 'Tamil', 'Telugu'].includes(x))
          : langs.some(x =>
              x.toLowerCase() === activeLanguage.toLowerCase()));

      const genreMatch = !activeGenre ||
        String(movie.genre || '').toLowerCase()
          .includes(activeGenre.toLowerCase());

      const text = [
        movie.title,
        movie.language,
        movie.genre,
        movie.year,
        movie.description
      ].join(' ').toLowerCase();

      return languageMatch && genreMatch && text.includes(query);
    });

    $('movieCount').textContent = `${items.length} titles`;
    $('emptyState').hidden = items.length !== 0;

    grid.innerHTML = items.map(posterCard).join('');
    bindPosterClicks(grid);
  }

  function renderGenres() {
    const genres = [...new Set(
      movies.flatMap(movie =>
        String(movie.genre || '')
          .split(',')
          .map(x => x.trim())
          .filter(Boolean)
      )
    )].slice(0, 8);

    const defaults = [
      'Action', 'Comedy', 'Romance', 'Thriller',
      'Drama', 'Adventure', 'Sci-Fi', 'Others'
    ];

    const values = genres.length ? genres : defaults;
    const icons = ['▣', '☻', '♡', '◉', '▤', '✧', '◎', '✦'];

    $('genreRow').innerHTML = values.map((genre, i) => `
      <button class="nh-genre" type="button"
        data-genre="${esc(genre)}">
        <span>${icons[i % icons.length]}</span>
        ${esc(genre)}
      </button>
    `).join('');

    $('genreRow').querySelectorAll('[data-genre]')
      .forEach(button => {
        button.addEventListener('click', () => {
          activeGenre =
            activeGenre === button.dataset.genre
              ? '' : button.dataset.genre;

          $('genreRow').querySelectorAll('[data-genre]')
            .forEach(item =>
              item.classList.toggle(
                'active',
                item.dataset.genre === activeGenre
              )
            );

          $('allMovies').scrollIntoView({ behavior: 'smooth' });
          renderAll();
        });
      });
  }

  function openMovie(id) {
    const movie = movies.find(
      item => String(item.id) === String(id)
    );
    if (!movie) return;

    const poster = $('modalPoster');
    poster.src = movie.poster || '';
    poster.alt = `${movie.title || 'Movie'} poster`;

    $('modalTitle').textContent = movie.title || '';
    $('modalMeta').textContent = [
      movie.language,
      movie.year,
      movie.genre
    ].filter(Boolean).join(' · ');

    $('modalDescription').textContent =
      movie.description || 'Movie details will be added soon.';

    const link = $('watchLink');
    const variants = Array.isArray(movie.variants) ? movie.variants : [];
    link.href = movie.link || '#';
    link.hidden = !movie.link || variants.some(v => v.link);
    let variantsBox = $('modalVariants');
    if (!variantsBox) {
      variantsBox = document.createElement('div');
      variantsBox.id = 'modalVariants';
      link.parentElement.insertBefore(variantsBox, link);
    }
    variantsBox.innerHTML = variants.length
      ? '<p class="nh-modal-meta">CHOOSE DOWNLOAD QUALITY</p>' +
        '<div class="nh-hero-tags">' + variants.map(v =>
          v.link
            ? '<a class="nh-explore" href="' + esc(v.link) + '" target="_blank" rel="noopener">Download ' + esc(v.quality || 'Unknown') + (v.languages ? ' · ' + esc(v.languages) : '') + ' ↗</a>'
            : '<span>' + esc(v.quality || 'Unknown') + (v.languages ? ' · ' + esc(v.languages) : '') + ' · link pending</span>'
        ).join('') + '</div>'
      : '';

    $('movieModal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeMovie() {
    $('movieModal').hidden = true;
    document.body.style.overflow = '';
  }

  $('modalClose').onclick = closeMovie;

  document.querySelector('.nh-modal-backdrop')
    .addEventListener('click', closeMovie);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMovie();
  });

  function showSlide(index) {
    if (!heroMovies.length) return;

    slideIndex =
      (index + heroMovies.length) % heroMovies.length;

    const movie = heroMovies[slideIndex];

    // Render the poster in its native portrait ratio and animate each transition.
    heroImage.classList.remove('is-portrait', 'is-changing');
    void heroImage.offsetWidth;
    heroImage.classList.add('is-changing');
    const posterUrl = movie.poster ? String(movie.poster).replace(/["\\]/g, '') : '';
    heroImage.style.backgroundImage = posterUrl
      ? `url("${posterUrl}")`
      : 'linear-gradient(120deg,#24143d,#11111b)';
    if (posterUrl) {
      const posterProbe = new Image();
      posterProbe.onload = () => {
        if (heroMovies[slideIndex]?.poster === movie.poster && posterProbe.naturalHeight >= posterProbe.naturalWidth) {
          heroImage.classList.add('is-portrait');
        }
      };
      posterProbe.src = posterUrl;
    }

    heroImage.querySelector('.nh-hero-copy').innerHTML = `
      <p class="nh-kicker">NEXORA PRESENTS</p>

      <h1>${esc(movie.title || 'Untitled')}</h1>

      <p>${esc(movie.description ||
        'Discover movies and series in your language.')}</p>

      <div class="nh-hero-tags">
        <span>${esc(movie.language || 'All Languages')}</span>
        <span>${esc(movie.genre || 'Movie')}</span>
        <span>${esc(movie.year || '')}</span>
      </div>

      <button class="nh-explore" id="heroExplore" type="button">
        ▶ &nbsp; View Details &nbsp; →
      </button>
    `;

    $('heroExplore').onclick = () => openMovie(movie.id);

    $('sliderDots').innerHTML = heroMovies.map((_, i) => `
      <button type="button"
        class="${i === slideIndex ? 'active' : ''}"
        data-dot="${i}"
        aria-label="Slide ${i + 1}">
      </button>
    `).join('');

    $('sliderDots').querySelectorAll('[data-dot]')
      .forEach(button => {
        button.onclick = () => {
          showSlide(Number(button.dataset.dot));
          startSlider();
        };
      });
  }

  function startSlider() {
    clearInterval(slideTimer);
    slideTimer = null;
    if (heroMovies.length < 2 || document.hidden) return;
    slideTimer = setInterval(() => showSlide(slideIndex + 1), 4500);
  }

  function renderHero() {
    const seen = new Set();
    heroMovies = movies.filter(movie => {
      const key = String(movie.id || movie.poster || movie.title || '');
      if (!key || seen.has(key) || !movie.poster) return false;
      seen.add(key);
      return true;
    }).slice(0, 5);

    if (!heroMovies.length) return;
    showSlide(0);
    startSlider();
  }

  $('sliderPrev').onclick = () => {
    showSlide(slideIndex - 1);
    startSlider();
  };

  $('sliderNext').onclick = () => {
    showSlide(slideIndex + 1);
    startSlider();
  };

  document.addEventListener('visibilitychange', startSlider);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInterval(slideTimer);
      slideTimer = null;
    } else {
      startSlider();
    }
  });

  $('heroExplore').onclick = () =>
    $('trending').scrollIntoView({ behavior: 'smooth' });

  const searchBox = $('siteSearch');
  const searchToggle = $('searchToggle');

  function openSearch() {
    if (!searchBox || !search) return;
    searchBox.classList.add('expanded');
    searchToggle?.setAttribute('aria-expanded', 'true');
    searchToggle?.setAttribute('aria-label', 'Close movie search');
    search.focus();
  }

  function closeSearch() {
    if (!searchBox) return;
    searchBox.classList.remove('expanded');
    searchToggle?.setAttribute('aria-expanded', 'false');
    searchToggle?.setAttribute('aria-label', 'Open movie search');
  }

  searchToggle?.addEventListener('click', () => {
    if (searchBox?.classList.contains('expanded')) {
      if (search?.value.trim()) {
        search.value = '';
        renderAll();
      } else {
        closeSearch();
      }
    } else {
      openSearch();
    }
  });

  search?.addEventListener('input', renderAll);

  search?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('allMovies')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (event.key === 'Escape') {
      if (search.value.trim()) {
        search.value = '';
        renderAll();
      } else {
        closeSearch();
        search.blur();
      }
    }
  });

  document.querySelectorAll('.nh-filter')
    .forEach(button => {
      button.addEventListener('click', () => {
        activeLanguage = button.dataset.filter;

        document.querySelectorAll('.nh-filter')
          .forEach(item =>
            item.classList.toggle('active', item === button)
          );

        renderAll();
      });
    });

  $('menuToggle').onclick = () =>
    document.querySelector('.nh-desktop-nav')
      .classList.toggle('open');

  async function loadMovies() {
    try {
      const data = await api('/api/movies');
      movies = Array.isArray(data.movies) ? data.movies : [];

      renderHero();
      renderRows();
      renderGenres();
      renderAll();

      try {
        const config = await api('/api/config');
        $('telegramTop').href =
          config.telegram || 'https://t.me/';
      } catch {
        $('telegramTop').href = 'https://t.me/';
      }

    } catch (error) {
      trendingRow.innerHTML =
        '<p class="nh-loading">Unable to load movies.</p>';

      recentRow.innerHTML = '';
      $('emptyState').hidden = false;
      $('emptyState').textContent =
        'Unable to load movies. Please try again later.';
    }
  }

  $('year').textContent = new Date().getFullYear();

  loadMovies();
})();

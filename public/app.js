
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

async function api(path) {
  const response = await fetch(path, {
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

(() => {
  const grid = document.getElementById('movieGrid');
  if (!grid) return;

  let movies = [];
  let activeLanguage = 'All';
  let activeGenre = '';
  let heroMovies = [];
  let slideIndex = 0;
  let slideTimer = null;

  const search = document.getElementById('searchInput');
  const trendingRow = document.getElementById('trendingRow');
  const recentRow = document.getElementById('recentRow');
  const heroImage = document.getElementById('heroImage');

  const getLanguages = movie =>
    String(movie.language || '').split(',').map(x => x.trim()).filter(Boolean);

  function posterCard(movie) {
    return `
      <article class="nh-poster-card" tabindex="0" role="button"
        data-open="${esc(movie.id)}">
        <div class="nh-poster">
          ${movie.poster
            ? `<img loading="lazy" src="${esc(movie.poster)}"
                alt="${esc(movie.title)} poster"
                onerror="this.style.display='none';this.nextElementSibling.hidden=false">`
            : ''}
          <div class="nh-poster-fallback" ${movie.poster ? 'hidden' : ''}>NEXORA</div>
          <span class="nh-hd">HD</span>
          <div class="nh-poster-overlay">
            <span>${esc(movie.language || 'Movie')}</span>
            <b>${esc(movie.year || '')}</b>
          </div>
        </div>
        <h3>${esc(movie.title)}</h3>
        <p>${esc(movie.language || 'Language not set')} · ${esc(movie.year || 'Year N/A')}</p>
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
    const items = movies.slice(0, 8);
    trendingRow.innerHTML = items.length
      ? items.map(posterCard).join('')
      : '<p class="nh-loading">No movies added yet.</p>';

    recentRow.innerHTML = items.length
      ? items.map(posterCard).join('')
      : '<p class="nh-loading">No recent movies yet.</p>';

    bindPosterClicks(trendingRow);
    bindPosterClicks(recentRow);
  }

  function renderAll() {
    const query = search.value.trim().toLowerCase();

    const items = movies.filter(movie => {
      const langs = getLanguages(movie);

      const languageMatch = activeLanguage === 'All' ||
        (activeLanguage === 'Other'
          ? !langs.some(x => ['Kannada','Hindi','Tamil','Telugu'].includes(x))
          : langs.some(x => x.toLowerCase() === activeLanguage.toLowerCase()));

      const genreMatch = !activeGenre ||
        String(movie.genre || '').toLowerCase().includes(activeGenre.toLowerCase());

      const text = [movie.title,movie.language,movie.genre,movie.year]
        .join(' ').toLowerCase();

      return languageMatch && genreMatch && text.includes(query);
    });

    document.getElementById('movieCount').textContent = `${items.length} titles`;
    document.getElementById('emptyState').hidden = items.length !== 0;
    grid.innerHTML = items.map(posterCard).join('');
    bindPosterClicks(grid);
  }

  function renderGenres() {
    const genres = [...new Set(movies.flatMap(movie =>
      String(movie.genre || '').split(',').map(x => x.trim()).filter(Boolean)
    ))].slice(0, 8);

    const defaults = ['Action','Comedy','Romance','Thriller','Drama','Adventure','Sci-Fi','Others'];
    const values = genres.length ? genres : defaults;

    document.getElementById('genreRow').innerHTML = values.map((genre, i) =>
      `<button class="nh-genre" type="button" data-genre="${esc(genre)}">
        <span>${['▣','☻','♡','◉','▤','✧','◎','✦'][i % 8]}</span>${esc(genre)}
      </button>`
    ).join('');

    document.querySelectorAll('[data-genre]').forEach(button => {
      button.addEventListener('click', () => {
        activeGenre = activeGenre === button.dataset.genre ? '' : button.dataset.genre;

        document.querySelectorAll('[data-genre]').forEach(item =>
          item.classList.toggle('active', item.dataset.genre === activeGenre));

        document.getElementById('allMovies').scrollIntoView({behavior:'smooth'});
        renderAll();
      });
    });
  }

  function openMovie(id) {
    const movie = movies.find(item => String(item.id) === String(id));
    if (!movie) return;

    const poster = document.getElementById('modalPoster');
    poster.src = movie.poster || '';
    poster.alt = `${movie.title} poster`;

    document.getElementById('modalTitle').textContent = movie.title || '';
    document.getElementById('modalMeta').textContent =
      [movie.language,movie.year,movie.genre].filter(Boolean).join(' · ');

    document.getElementById('modalDescription').textContent =
      movie.description || 'Movie details will be added soon.';

    const link = document.getElementById('watchLink');
    link.href = movie.link || '#';
    link.hidden = !movie.link;

    document.getElementById('movieModal').hidden = false;
  }

  function closeMovie() {
    document.getElementById('movieModal').hidden = true;
  }

  document.getElementById('modalClose').onclick = closeMovie;
  document.querySelector('.nh-modal-backdrop').onclick = closeMovie;

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMovie();
  });

  function renderHero() {
    heroMovies = movies.slice(0, 5);

    if (!heroMovies.length) {
      document.getElementById('sliderDots').innerHTML = '';
      return;
    }

    showSlide(0);
    startSlider();
  }

  function showSlide(index) {
    if (!heroMovies.length) return;

    slideIndex = (index + heroMovies.length) % heroMovies.length;
    const movie = heroMovies[slideIndex];

    heroImage.style.backgroundImage = movie.poster
      ? `linear-gradient(90deg,rgba(247,246,255,.98) 0%,rgba(247,246,255,.86) 34%,rgba(20,15,35,.05) 75%),url("${String(movie.poster).replace(/["\\]/g,'')}")`
      : 'linear-gradient(120deg,#e9e2ff,#c9baf7)';

    heroImage.querySelector('.nh-hero-copy').innerHTML = `
      <p class="nh-kicker">NEXORA PRESENTS</p>
      <h1>${esc(movie.title || 'YOUR NEXT')} <span>STORY</span><br>STARTS HERE</h1>
      <p>${esc(movie.description || 'Discover movies and series in your language.')}</p>
      <div class="nh-hero-tags">
        <span>${esc(movie.genre || 'Movies')}</span>
        <span>${esc(movie.language || 'All languages')}</span>
        <span>${esc(movie.year || '')}</span>
      </div>
      <button class="nh-explore" id="heroExplore" type="button">
        ▶ &nbsp; Explore Movies &nbsp; →
      </button>`;

    document.getElementById('heroExplore').onclick = () => openMovie(movie.id);

    document.getElementById('sliderDots').innerHTML =
      heroMovies.map((_,i) =>
        `<button type="button" class="${i === slideIndex ? 'active' : ''}"
          data-dot="${i}" aria-label="Slide ${i+1}"></button>`
      ).join('');

    document.querySelectorAll('[data-dot]').forEach(button => {
      button.onclick = () => {
        showSlide(Number(button.dataset.dot));
        startSlider();
      };
    });
  }

  function startSlider() {
    clearInterval(slideTimer);
    if (heroMovies.length > 1) {
      slideTimer = setInterval(() => showSlide(slideIndex + 1), 5000);
    }
  }

  document.getElementById('sliderPrev').onclick = () => {
    showSlide(slideIndex - 1);
    startSlider();
  };

  document.getElementById('sliderNext').onclick = () => {
    showSlide(slideIndex + 1);
    startSlider();
  };

  document.getElementById('heroExplore').onclick = () =>
    document.getElementById('trending').scrollIntoView({behavior:'smooth'});

  search.addEventListener('input', renderAll);

  document.querySelectorAll('.nh-filter').forEach(button => {
    button.addEventListener('click', () => {
      activeLanguage = button.dataset.filter;

      document.querySelectorAll('.nh-filter').forEach(item =>
        item.classList.toggle('active', item === button));

      renderAll();
    });
  });

  document.getElementById('menuToggle').onclick = () =>
    document.querySelector('.nh-desktop-nav').classList.toggle('open');

  Promise.all([api('/api/movies'),api('/api/config')]).then(([data,config]) => {
    movies = data.movies || [];

    document.getElementById('telegramTop').href =
      config.telegram || 'https://t.me/';

    renderRows();
    renderGenres();
    renderAll();
    renderHero();
  }).catch(() => {
    trendingRow.innerHTML = '<p class="nh-loading">Unable to load movies.</p>';
    recentRow.innerHTML = '';
    document.getElementById('emptyState').hidden = false;
    document.getElementById('emptyState').textContent =
      'Unable to load movies. Please try again later.';
  });

  document.getElementById('year').textContent = new Date().getFullYear();
})();

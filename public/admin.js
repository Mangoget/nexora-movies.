
const $ = id => document.getElementById(id);

const form = $('movieForm');
let currentMovies = [];

async function request(path, method = 'GET', body) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function message(text, isError = false) {
  $('adminMessage').textContent = text;
  $('adminMessage').classList.toggle('error-note', isError);
}

function setSignedIn(on) {
  $('loginPanel').classList.toggle('hidden', on);
  $('adminPanel').classList.toggle('hidden', !on);
  $('logoutBtn').classList.toggle('hidden', !on);
}

function clearForm() {
  form.reset();
  $('movieId').value = '';
  $('year').value = new Date().getFullYear();

  $('editorHeading').textContent = 'Add a movie';
  $('saveBtn').innerHTML = 'Publish movie <span>↗</span>';

  $('posterPreview').innerHTML =
    '<span>POSTER PREVIEW</span>';
}

function previewPoster() {
  const url = $('poster').value.trim();

  $('posterPreview').innerHTML = '';

  if (url && /^https?:\/\//i.test(url)) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Movie poster preview';

    img.onerror = () => {
      $('posterPreview').textContent =
        'IMAGE COULD NOT LOAD';
    };

    $('posterPreview').appendChild(img);
  } else {
    $('posterPreview').textContent = 'POSTER PREVIEW';
  }
}

async function list() {
  const data = await request('/api/movies');
  currentMovies = data.movies || [];

  const movies = currentMovies;

  $('statMovies').textContent = movies.length;
  $('libraryCount').textContent = movies.length;

  $('adminRows').innerHTML = movies.length
    ? movies.map(movie => `
      <article class="admin-movie-row">

        <div class="admin-movie-thumb">
          ${
            movie.poster
              ? `<img src="${esc(movie.poster)}"
                  alt=""
                  loading="lazy"
                  onerror="this.style.display='none'">`
              : 'N+'
          }
        </div>

        <div class="admin-movie-info">
          <b>${esc(movie.title)}</b>
          <small>
            ${esc(movie.language)} · ${esc(movie.year)}
          </small>
        </div>

        <div class="admin-row-actions">
          <button type="button"
            data-edit="${esc(movie.id)}">
            Edit
          </button>

          <button type="button"
            class="delete"
            data-delete="${esc(movie.id)}">
            Delete
          </button>
        </div>

      </article>
    `).join('')
    : '<p class="admin-empty">No movies published yet.</p>';

  document.querySelectorAll('[data-edit]').forEach(button => {
    button.onclick = () => {
      const movie = movies.find(
        item => String(item.id) === button.dataset.edit
      );
      edit(movie);
    };
  });

  document.querySelectorAll('[data-delete]').forEach(button => {
    button.onclick = async () => {
      if (!confirm('Delete this movie permanently?')) return;

      try {
        await request(
          '/api/movies/' + encodeURIComponent(button.dataset.delete),
          'DELETE'
        );

        await list();
        message('Movie deleted successfully.');
      } catch (error) {
        message(error.message, true);
      }
    };
  });
}

function edit(movie) {
  if (!movie) return;

  const fields = {
    movieId: 'id',
    title: 'title',
    year: 'year',
    language: 'language',
    genre: 'genre',
    poster: 'poster',
    description: 'description',
    link: 'link'
  };

  Object.entries(fields).forEach(([field, key]) => {
    $(field).value = movie[key] || '';
  });

  $('editorHeading').textContent = 'Edit movie';
  $('saveBtn').innerHTML = 'Save changes <span>↗</span>';

  previewPoster();

  document.querySelector('.admin-editor')
    .scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
}

async function start() {
  try {
    const session = await request('/api/session');

    if (session.authenticated) {
      setSignedIn(true);

      const config = await request('/api/config');

      $('telegramUrl').value = config.telegram || '';

      $('statChannel').textContent =
        config.telegram ? 'SET' : 'NOT SET';

      await list();

      message('Signed in. Your changes are shared with all visitors.');
    } else {
      setSignedIn(false);
    }

  } catch (error) {
    setSignedIn(false);
    message(
      'Could not connect. Check deployment and database setup.',
      true
    );
  }
}

// Login
$('loginBtn').onclick = async () => {
  const password = $('adminPassword').value;
  if (!password) {
    message('Enter your admin password.', true);
    $('adminPassword').focus();
    return;
  }
  const button = $('loginBtn');
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    await request('/api/login', 'POST', { password });
    $('adminPassword').value = '';
    await start();
  } catch (error) {
    message(error.message || 'Login failed. Check ADMIN_PASSWORD in Cloudflare.', true);
  } finally {
    button.disabled = false;
    button.innerHTML = 'Sign in <span>↗</span>';
  }
};

$('adminPassword').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    $('loginBtn').click();
  }
});

// Logout
$('logoutBtn').onclick = async () => {
  try {
    await request('/api/logout', 'POST', {});
    setSignedIn(false);
    message('You are signed out.');
  } catch (error) {
    message(error.message, true);
  }
};

// Poster preview
$('poster').addEventListener('input', previewPoster);

// Save or update movie
form.addEventListener('submit', async event => {
  event.preventDefault();

  const movie = {
    title: $('title').value.trim(),
    year: $('year').value,
    language: $('language').value.trim(),
    genre: $('genre').value.trim(),
    poster: $('poster').value.trim(),
    description: $('description').value.trim(),
    link: $('link').value.trim()
  };

  try {
    const movieId = $('movieId').value;

    if (movieId) {
      await request(
        '/api/movies/' + encodeURIComponent(movieId),
        'PUT',
        movie
      );
    } else {
      await request('/api/movies', 'POST', movie);
    }

    clearForm();
    await list();

    message('Movie saved successfully. Website database updated.');

  } catch (error) {
    message(error.message, true);
  }
});

// Clear form
$('resetBtn').onclick = clearForm;

// Telegram settings
$('configForm').addEventListener('submit', async event => {
  event.preventDefault();

  try {
    const telegram = $('telegramUrl').value.trim();

    await request('/api/config', 'PUT', {
      telegram
    });

    $('statChannel').textContent = 'SET';

    message('Telegram channel URL updated successfully.');

  } catch (error) {
    message(error.message, true);
  }
});

// Start dashboard
start();

const connectBotBtn = document.getElementById('connectBotBtn');

if (connectBotBtn) {
  connectBotBtn.addEventListener('click', async () => {
    const status = document.getElementById('botStatus');

    connectBotBtn.disabled = true;
    status.textContent = 'Connecting Telegram bot...';

    try {
      await request('/api/telegram/filter-webhook', 'POST', {});
      status.textContent =
        'Telegram webhook connected successfully. Open @MG_filterbot and send /start.';
    } catch (error) {
      status.textContent = 'Connection failed: ' + error.message;
    } finally {
      connectBotBtn.disabled = false;
    }
  });
}



// Connect NEXORA Poster Maker Bot
const connectPosterBotBtn = document.getElementById('connectPosterBotBtn');

if (connectPosterBotBtn) {
  connectPosterBotBtn.addEventListener('click', async () => {
    const status = document.getElementById('posterBotStatus');
    connectPosterBotBtn.disabled = true;
    status.textContent = 'Connecting Poster Maker Bot...';

    try {
      await request('/api/telegram/poster-webhook', 'POST', {});
      status.textContent = 'Poster Maker Bot connected. Open @NEXORA_Poster_Maker_Bot and send /start.';
    } catch (error) {
      status.textContent = 'Connection failed: ' + error.message;
    } finally {
      connectPosterBotBtn.disabled = false;
    }
  });
}

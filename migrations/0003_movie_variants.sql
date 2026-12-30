CREATE TABLE IF NOT EXISTS movie_variants (
  id TEXT PRIMARY KEY,
  movie_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  quality TEXT NOT NULL DEFAULT 'Unknown',
  languages TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(movie_id) REFERENCES movies(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_movie_variants_movie_id ON movie_variants(movie_id);

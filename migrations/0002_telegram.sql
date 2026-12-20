
-- NEXORA Telegram file sharing tables

CREATE TABLE IF NOT EXISTS telegram_pending_files (
  id TEXT PRIMARY KEY,
  owner_chat_id TEXT NOT NULL,
  owner_user_id TEXT NOT NULL,
  file_id TEXT NOT NULL,
  file_unique_id TEXT,
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  media_type TEXT NOT NULL DEFAULT 'document',
  message_id INTEGER,
  group_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS telegram_groups (
  id TEXT PRIMARY KEY,
  share_code TEXT NOT NULL UNIQUE,
  owner_chat_id TEXT NOT NULL,
  owner_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS telegram_group_files (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  file_id TEXT NOT NULL,
  file_unique_id TEXT,
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  media_type TEXT NOT NULL DEFAULT 'document',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_id) REFERENCES telegram_groups(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS telegram_user_state (
  user_id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  state TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tg_pending_owner
ON telegram_pending_files(owner_user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_tg_groups_owner
ON telegram_groups(owner_user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_tg_group_files_group
ON telegram_group_files(group_id, position);

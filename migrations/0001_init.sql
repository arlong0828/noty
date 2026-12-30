CREATE TABLE users (
  u_mail TEXT PRIMARY KEY,
  password TEXT NOT NULL,
  create_at TEXT NOT NULL
);

-- Only a hash of the session token is stored, so a leaked database cannot be used to log in.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  u_mail TEXT NOT NULL REFERENCES users (u_mail) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE note_books (
  nb_id TEXT PRIMARY KEY,
  nb_name TEXT NOT NULL,
  create_by TEXT NOT NULL REFERENCES users (u_mail) ON DELETE CASCADE,
  create_time TEXT NOT NULL,
  set_type_id TEXT,
  color TEXT,
  auto_type_name TEXT,
  last_update_time TEXT NOT NULL,
  isdelete INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_notebooks_owner ON note_books (create_by);

CREATE TABLE notes (
  note_id TEXT PRIMARY KEY,
  note_name TEXT NOT NULL,
  content TEXT NOT NULL,
  create_by TEXT NOT NULL REFERENCES users (u_mail) ON DELETE CASCADE,
  book_id TEXT REFERENCES note_books (nb_id) ON DELETE SET NULL,
  create_time TEXT NOT NULL,
  last_update_time TEXT NOT NULL,
  isdelete INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_notes_owner ON notes (create_by);
CREATE INDEX idx_notes_book ON notes (book_id);

CREATE TABLE favorites (
  u_mail TEXT NOT NULL REFERENCES users (u_mail) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('note', 'notebook')),
  item_id TEXT NOT NULL,
  create_time TEXT NOT NULL,
  PRIMARY KEY (u_mail, item_type, item_id)
);

CREATE TABLE trash_bin (
  tb_id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type TEXT NOT NULL CHECK (item_type IN ('note', 'notebook')),
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  deleted_by TEXT NOT NULL REFERENCES users (u_mail) ON DELETE CASCADE,
  deleted_time TEXT NOT NULL,
  book_id TEXT,
  set_type_id TEXT,
  UNIQUE (item_type, item_id)
);
CREATE INDEX idx_trash_owner ON trash_bin (deleted_by);

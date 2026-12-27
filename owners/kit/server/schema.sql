-- An owner's side in SQL. The same file runs in Cloudflare D1 (server/) and in SQLite (server-cs/).
-- Answers are only ever added: a changed mind is a new row, and the triggers refuse anything else.
CREATE TABLE IF NOT EXISTS answered (
  owner TEXT NOT NULL, job TEXT NOT NULL, n INTEGER NOT NULL,
  shape TEXT NOT NULL, spares TEXT NOT NULL,
  answer TEXT NOT NULL CHECK (answer IN ('clear', 'move', 'visit', 'withdrawn')),
  ok TEXT NOT NULL, max_depth_cm INTEGER, until TEXT NOT NULL,
  decided TEXT NOT NULL CHECK (decided IN ('map', 'person')), at TEXT NOT NULL, token TEXT NOT NULL,
  ask TEXT NOT NULL, place TEXT NOT NULL, day TEXT NOT NULL, who TEXT NOT NULL,
  PRIMARY KEY (owner, job, n));
CREATE INDEX IF NOT EXISTS answered_by_place ON answered (owner, place, day);
CREATE TRIGGER IF NOT EXISTS answered_is_final BEFORE UPDATE ON answered BEGIN SELECT RAISE(ABORT, 'An answer is never changed. Add a new one.'); END;
CREATE TRIGGER IF NOT EXISTS answered_stays BEFORE DELETE ON answered BEGIN SELECT RAISE(ABORT, 'An answer is never deleted.'); END;

-- Places where a person took a yes back. Nobody gets a yes from the map near them until the person lifts it.
CREATE TABLE IF NOT EXISTS held (owner TEXT NOT NULL, job TEXT NOT NULL, lon REAL NOT NULL, lat REAL NOT NULL, radius_m REAL NOT NULL, PRIMARY KEY (owner, job));

-- The private map and the signing key. No route of the server ever reads these out.
CREATE TABLE IF NOT EXISTS line (owner TEXT NOT NULL, wkt TEXT NOT NULL, depth_cm INTEGER NOT NULL, person TEXT NOT NULL DEFAULT 'no', note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS me (owner TEXT PRIMARY KEY, settings TEXT NOT NULL, key TEXT NOT NULL);

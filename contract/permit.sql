-- The lock as a database sees it. SQLite, D1, and with "text" for dates almost anything else.
-- job.shape is the fingerprint of the hole as it is now; got holds only answers whose signature was checked.
CREATE TABLE job  (id TEXT PRIMARY KEY, shape TEXT NOT NULL, ends TEXT NOT NULL);
CREATE TABLE need (job TEXT NOT NULL REFERENCES job(id), owner TEXT NOT NULL, PRIMARY KEY (job, owner));
CREATE TABLE got  (job TEXT NOT NULL, owner TEXT NOT NULL, n INTEGER NOT NULL, shape TEXT NOT NULL,
                   answer TEXT NOT NULL CHECK (answer IN ('clear', 'move', 'visit', 'withdrawn')),
                   until TEXT NOT NULL, token TEXT NOT NULL, PRIMARY KEY (job, owner, n));

-- Answers are only ever added. A changed mind is a new row with a higher n.
CREATE TRIGGER got_is_final BEFORE UPDATE ON got BEGIN SELECT RAISE(ABORT, 'An answer is never changed. Add a new one.'); END;
CREATE TRIGGER got_stays BEFORE DELETE ON got BEGIN SELECT RAISE(ABORT, 'An answer is never deleted.'); END;

-- A view, so no program and no agent can write "open" anywhere.
CREATE VIEW permit AS
SELECT j.id AS job,
  CASE WHEN EXISTS (SELECT 1 FROM need WHERE need.job = j.id)
        AND NOT EXISTS (
          SELECT 1 FROM need o
          LEFT JOIN got g ON g.job = o.job AND g.owner = o.owner
               AND g.n = (SELECT max(n) FROM got WHERE job = o.job AND owner = o.owner)
          WHERE o.job = j.id
            AND (g.answer IS NULL OR g.answer <> 'clear' OR g.shape <> j.shape
                 OR g.until < j.ends OR g.until < date('now')))
       THEN 'open' ELSE 'locked' END AS state
FROM job j;

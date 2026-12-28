"""Where the wardrobe is kept: plain files on your own computer, Postgres when online."""
import json
import os
import secrets
import threading
import time
from contextlib import contextmanager
from pathlib import Path

TABLES = ("items", "wears", "trips", "plans")
WINDOW, MAX_FAILS = 900, 8  # wrong passwords allowed per address in 15 minutes


def without_samples(db):
    """The changes that removing the sample clothes makes."""
    gone = {k for k, v in db["items"].items() if v.get("sample")}
    wears = {k: {**w, "items": [i for i in w["items"] if i not in gone]} for k, w in db["wears"].items()}
    return gone, {"items": {k: v for k, v in db["items"].items() if k not in gone},
                  "wears": {k: w for k, w in wears.items() if w["items"]}, "trips": {}, "plans": {}}


class Files:
    def __init__(self, folder, samples):
        self.dir, self.samples, self.lock = Path(folder), samples, threading.RLock()
        self.file, self.images, self.fails = self.dir / "wardrobe.json", self.dir / "images", {}

    def load(self):
        with self.lock:
            if not self.file.exists():
                self._write({"items": {i["id"]: i for i in self.samples()}, "wears": {}, "trips": {}})
            return {**{t: {} for t in TABLES}, **json.loads(self.file.read_text())}

    def _write(self, db):
        self.images.mkdir(parents=True, exist_ok=True)
        tmp = self.file.with_suffix(".tmp")
        tmp.write_text(json.dumps(db, ensure_ascii=False, indent=1))
        tmp.replace(self.file)

    def put(self, table, key, row):
        with self.lock:
            db = self.load()
            db[table][key] = row
            self._write(db)

    def delete(self, table, key):
        with self.lock:
            db = self.load()
            row = db[table].pop(key, None)
            self._write(db)
        return row

    def clear_samples(self):
        with self.lock:
            gone, db = without_samples(self.load())
            self._write(db)
        return len(gone)

    def save_image(self, name, raw):
        self.images.mkdir(parents=True, exist_ok=True)
        (self.images / name).write_bytes(raw)

    def image(self, name):
        f = self.images / Path(name).name
        return f.read_bytes() if f.is_file() else None

    def delete_image(self, name):
        (self.images / Path(name).name).unlink(missing_ok=True)

    def session_key(self):
        f = self.dir / "session.key"
        if not f.exists():
            self.dir.mkdir(parents=True, exist_ok=True)
            fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            os.write(fd, secrets.token_hex(32).encode())
            os.close(fd)
        return f.read_text()

    def may_try(self, who):
        """Counts one sign-in attempt; False once an address has used up its tries."""
        with self.lock:
            tries = [t for t in self.fails.get(who, []) if t > time.time() - WINDOW]
            if len(tries) < MAX_FAILS:
                self.fails[who] = tries + [time.time()]
            return len(tries) < MAX_FAILS

    def forgive(self, who):
        with self.lock:
            self.fails.pop(who, None)


class Postgres:
    SCHEMA = """
    CREATE TABLE IF NOT EXISTS wardrobe_rows (tbl text, id text, body jsonb NOT NULL, PRIMARY KEY (tbl, id));
    CREATE TABLE IF NOT EXISTS wardrobe_images (name text PRIMARY KEY, data bytea NOT NULL);
    CREATE TABLE IF NOT EXISTS wardrobe_settings (key text PRIMARY KEY, value text NOT NULL);
    CREATE TABLE IF NOT EXISTS wardrobe_tries (who text NOT NULL, at timestamptz NOT NULL DEFAULT now());
    """

    def __init__(self, url, samples):
        self.url, self.samples, self.ready, self.key = url, samples, False, None

    @contextmanager
    def db(self):
        import psycopg
        # One short connection per request; prepared statements off so Neon's pooler is happy.
        with psycopg.connect(self.url, connect_timeout=15, prepare_threshold=None) as c:
            if not self.ready:
                c.execute("SELECT pg_advisory_xact_lock(7203118)")
                c.execute(self.SCHEMA)
                c.execute("INSERT INTO wardrobe_settings VALUES ('session', %s) ON CONFLICT DO NOTHING", (secrets.token_hex(32),))
                if c.execute("INSERT INTO wardrobe_settings VALUES ('seeded', '1') ON CONFLICT DO NOTHING").rowcount:
                    for i in self.samples():
                        self._put(c, "items", i["id"], i)
                c.commit()
                self.ready = True
            yield c

    @staticmethod
    def _put(c, table, key, row):
        c.execute("INSERT INTO wardrobe_rows VALUES (%s, %s, %s::jsonb) ON CONFLICT (tbl, id) DO UPDATE SET body = EXCLUDED.body",
                  (table, key, json.dumps(row, ensure_ascii=False)))

    @staticmethod
    def _load(c):
        out = {t: {} for t in TABLES}
        for table, key, body in c.execute("SELECT tbl, id, body FROM wardrobe_rows ORDER BY tbl, id"):
            out[table][key] = body
        return out

    def load(self):
        with self.db() as c:
            return self._load(c)

    def put(self, table, key, row):
        with self.db() as c:
            self._put(c, table, key, row)

    def delete(self, table, key):
        with self.db() as c:
            row = c.execute("DELETE FROM wardrobe_rows WHERE tbl = %s AND id = %s RETURNING body", (table, key)).fetchone()
        return row[0] if row else None

    def clear_samples(self):
        with self.db() as c:
            gone, new = without_samples(self._load(c))
            c.execute("DELETE FROM wardrobe_rows WHERE tbl <> 'items' OR id = ANY(%s)", (list(gone),))
            for key, row in new["wears"].items():
                self._put(c, "wears", key, row)
        return len(gone)

    def save_image(self, name, raw):
        with self.db() as c:
            c.execute("INSERT INTO wardrobe_images VALUES (%s, %s)", (name, raw))

    def image(self, name):
        with self.db() as c:
            row = c.execute("SELECT data FROM wardrobe_images WHERE name = %s", (name,)).fetchone()
        return bytes(row[0]) if row else None

    def delete_image(self, name):
        with self.db() as c:
            c.execute("DELETE FROM wardrobe_images WHERE name = %s", (name,))

    def session_key(self):
        if not self.key:
            with self.db() as c:
                self.key = c.execute("SELECT value FROM wardrobe_settings WHERE key = 'session'").fetchone()[0]
        return self.key

    def may_try(self, who):
        with self.db() as c:
            c.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (who,))
            c.execute("DELETE FROM wardrobe_tries WHERE at < now() - make_interval(secs => %s)", (WINDOW,))
            if c.execute("SELECT count(*) FROM wardrobe_tries WHERE who = %s", (who,)).fetchone()[0] >= MAX_FAILS:
                return False
            c.execute("INSERT INTO wardrobe_tries (who) VALUES (%s)", (who,))
        return True

    def forgive(self, who):
        with self.db() as c:
            c.execute("DELETE FROM wardrobe_tries WHERE who = %s", (who,))

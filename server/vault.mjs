import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHmac,
} from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { PilotError } from "./engine.mjs";

export const day = 86400000;
export const token = () => randomBytes(24).toString("base64url");
export function vaultKey(directory, configured, required) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!configured && !required) {
    const file = join(directory, ".vault-key");
    try {
      writeFileSync(file, randomBytes(32).toString("hex"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    configured = readFileSync(file, "utf8").trim();
  }
  if (!/^[0-9a-f]{64}$/i.test(configured || ""))
    throw Error(
      "Configure WHIZPIC_DATA_KEY com 32 bytes aleatórios em hexadecimal.",
    );
  return Buffer.from(configured, "hex");
}
export function seal(key, id, data) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(id));
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(data)),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function unseal(key, id, text) {
  const bytes = Buffer.from(text, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(bytes.subarray(-16));
  return JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]),
  );
}

// One SQL statement per transition. The revision fences workers and concurrent devices.
export function createVault({ directory, url, key }) {
  const secret = vaultKey(directory, key, !!url);
  const derive = (s) => createHmac("sha256", secret).update(s).digest("hex");
  let sql, close, pool;
  const ready = (async () => {
    if (url) {
      pool = new pg.Pool({
        connectionString: url,
        max: 4,
        connectionTimeoutMillis: 8000,
      });
      pool.on("error", () =>
        console.error("Conexão com o banco interrompida."),
      );
      close = () => pool.end();
      sql = async (q, args = []) => (await pool.query(q, args)).rows;
    } else {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(join(directory, "whizpic.sqlite"));
      db.exec(
        "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;",
      );
      close = () => db.close();
      sql = async (q, args = []) => {
        const ordered = [];
        const query = q.replace(/\$(\d+)/g, (_, i) => {
          ordered.push(args[i - 1]);
          return "?";
        });
        return db.prepare(query).all(...ordered);
      };
    }
    await sql(
      "CREATE TABLE IF NOT EXISTS wp_private (id TEXT PRIMARY KEY,kind TEXT NOT NULL,owner TEXT NOT NULL,rev INTEGER NOT NULL,expires BIGINT NOT NULL,due BIGINT NOT NULL,body TEXT NOT NULL)",
    );
    await sql("CREATE INDEX IF NOT EXISTS wp_queue ON wp_private(kind,due)");
    await sql("CREATE INDEX IF NOT EXISTS wp_family ON wp_private(owner,kind)");
    await sql(
      "CREATE UNIQUE INDEX IF NOT EXISTS wp_active_book ON wp_private(owner) WHERE kind='book' AND due>0",
    );
    const stamp = derive("whizpic-check-v1");
    await sql(
      "INSERT INTO wp_private VALUES ('key','system','',1,0,0,$1) ON CONFLICT DO NOTHING",
      [stamp],
    );
    if (
      (await sql("SELECT body FROM wp_private WHERE id='key'"))[0].body !==
      stamp
    )
      throw Error("Chave incompatível com o banco de dados.");
  })();
  const query = async (q, args) => {
    await ready;
    return sql(q, args);
  };
  const pack = ({ id, kind, owner }) => JSON.stringify([id, kind, owner]);
  const decode = (row) =>
    row && {
      ...row,
      expires: Number(row.expires),
      due: Number(row.due),
      body: unseal(secret, pack(row), row.body),
    };
  async function get(id, owner) {
    return decode(
      (
        await query(
          "SELECT * FROM wp_private WHERE id=$1 AND kind<>'system'" +
            (owner === undefined ? "" : " AND owner=$2"),
          owner === undefined ? [id] : [id, owner],
        )
      )[0],
    );
  }
  async function put(row) {
    const { id, kind, owner = "", rev = 0, expires = 0, due = 0, body } = row;
    const blob = seal(secret, pack({ id, kind, owner }), body);
    const rows = await query(
      rev
        ? "UPDATE wp_private SET expires=$4,due=$5,body=$6,rev=rev+1 WHERE id=$1 AND kind=$2 AND owner=$3 AND rev=$7 RETURNING rev"
        : "INSERT INTO wp_private VALUES($1,$2,$3,1,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING rev",
      [id, kind, owner, expires, due, blob, ...(rev ? [rev] : [])],
    ).catch((error) => {
      if (error.code === "23505" || error.errcode === 2067)
        throw new PilotError(
          "Aguarde a criação em andamento para iniciar outra.",
          409,
        );
      throw error;
    });
    if (!rows.length)
      throw new PilotError(
        "Esta etapa mudou. Reabra o livro para continuar.",
        409,
      );
    row.rev = rows[0].rev;
    return row;
  }
  const remove = async (id, owner) =>
    (
      await query(
        "DELETE FROM wp_private WHERE id=$1 AND owner=$2 AND kind<>'system' RETURNING id",
        [id, owner],
      )
    ).length;
  const audit = (actor, action, subject = "") =>
    put({
      id: "event:" + token(),
      kind: "event",
      owner: "",
      expires: Date.now() + 90 * day,
      body: { actor, action, subject, at: Date.now() },
    });
  async function snapshot(consume) {
    await ready;
    if (!pool) {
      const { DatabaseSync } = await import("node:sqlite");
      const read = new DatabaseSync(join(directory, "whizpic.sqlite"), {
        readOnly: true,
      });
      try {
        for (const row of read
          .prepare("SELECT * FROM wp_private WHERE kind<>'system'")
          .iterate())
          await consume(row);
      } finally {
        read.close();
      }
      return;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query(
        "DECLARE archive_cursor CURSOR FOR SELECT * FROM wp_private WHERE kind<>'system'",
      );
      while (true) {
        const { rows } = await client.query("FETCH 1 FROM archive_cursor");
        if (!rows.length) break;
        await consume(rows[0]);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
  return {
    snapshot,
    ready,
    get,
    put,
    remove,
    audit,
    query,
    derive,
    decode,
    mode: url ? "PostgreSQL" : "SQLite",
    close: async () => {
      try {
        await ready;
      } finally {
        await close?.();
      }
    },
  };
}

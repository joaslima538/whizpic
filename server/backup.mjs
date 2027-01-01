import {
  mkdir,
  readdir,
  readFile,
  writeFile,
  rename,
  rm,
  open,
  stat,
} from "node:fs/promises";
import { join, resolve, dirname, sep, basename } from "node:path";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createHmac, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createVault, seal, unseal, day } from "./vault.mjs";

const pattern = /^whizpic-\d{4}-\d{2}-\d{2}\.wpb$/;
const tables = "id,kind,owner,rev,expires,due,body";
const fileName =
  /^(?:[\w-]+\.(?:pdf|json)|proofs\/[0-9a-f-]{36}\/(?:run\.json|[0-9a-f-]{36}\.jpg))$/;
const utc = (ms) => new Date(ms).toISOString().slice(0, 10);
async function* files(directory, prefix = "") {
  for (const entry of await readdir(join(directory, prefix), {
    withFileTypes: true,
  })) {
    const name = prefix + entry.name;
    if (
      entry.isDirectory() &&
      (name === "proofs" || /^proofs\/[a-f0-9-]{36}$/.test(name))
    )
      yield* files(directory, name + "/");
    if (entry.isFile() && fileName.test(name)) yield name;
  }
}
export function createBackup(db, directory, folder) {
  const status = { enabled: !!folder };
  const key = Buffer.from(db.derive("backup-v1"), "hex");
  let timer, busy;
  if (
    folder &&
    (resolve(folder) === resolve(directory) ||
      resolve(folder).startsWith(resolve(directory) + sep))
  )
    throw Error("Separe o diretório de backup dos dados ativos.");
  async function tombstone(id) {
    if (!folder) return;
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(
      join(folder, "deleted-" + db.derive(id)),
      id.startsWith("revoked:") ? id : String(Date.now()),
      { mode: 0o600 },
    );
  }
  async function snapshot(now) {
    await mkdir(folder, { mode: 0o700, recursive: true });
    const name = "whizpic-" + utc(now) + ".wpb";
    const target = join(folder, name);
    const tmp = target + "." + randomUUID() + ".tmp";
    const names = await readdir(folder);
    if (!names.includes(name)) {
      const file = await open(tmp, "wx", 0o600);
      const mac = createHmac("sha256", key);
      let count = 0;
      async function line(value) {
        const text = seal(key, name + ":" + count++, value) + "\n";
        mac.update(text);
        await file.writeFile(text);
      }
      try {
        // SQL snapshot in a read transaction. Stream rows and files, never export the key.
        await db.snapshot(async (row) => line({ row }));
        for await (const path of files(directory))
          await line({
            path,
            bytes: await readFile(join(directory, path), "base64"),
          });
        await file.writeFile("end:" + mac.digest("hex") + "\n");
        await file.sync();
        await file.close();
        await rename(tmp, target);
      } catch (e) {
        await file.close();
        await rm(tmp, { force: true });
        throw e;
      }
    }
    for (const f of names) {
      if (pattern.test(f) && f.slice(8, 18) < utc(now - 7 * day))
        await rm(join(folder, f));
      if (
        /^deleted-[a-f0-9]{64}$/.test(f) &&
        (await stat(join(folder, f))).mtimeMs < now - 90 * day
      )
        await rm(join(folder, f));
    }
    status.last = utc(now);
    delete status.error;
    return target;
  }
  function run(now = Date.now()) {
    if (!folder) return;
    busy ??= snapshot(now).finally(() => (busy = null));
    return busy;
  }
  function start() {
    if (!folder) return;
    const check = () =>
      run().catch(() => {
        status.error = true;
        console.error("Cópia diária indisponível.");
      });
    void check();
    timer = setInterval(check, 3600000).unref();
  }
  return { run, tombstone, start, status, stop: () => clearInterval(timer) };
}

export async function restore(db, directory, archive) {
  const name = basename(archive);
  if (!pattern.test(name)) throw Error("Arquivo de backup inválido.");
  const key = Buffer.from(db.derive("backup-v1"), "hex");
  if (
    (await db.query("SELECT id FROM wp_private WHERE kind<>'system' LIMIT 1"))
      .length
  )
    throw Error("Use um banco vazio.");
  for await (const file of files(directory))
    throw Error("Use um diretório vazio.");
  const excluded = new Set(await readdir(dirname(archive)));
  // Validate the entire archive before importing anything into the isolated destination.
  for (const apply of [false, true]) {
    const mac = createHmac("sha256", key);
    let count = 0,
      ended = false;
    for await (const line of createInterface({
      input: createReadStream(archive),
      crlfDelay: Infinity,
    })) {
      if (ended) throw Error("Backup inválido.");
      if (line.startsWith("end:")) {
        if (line !== "end:" + mac.digest("hex"))
          throw Error("Falha de integridade.");
        ended = true;
        continue;
      }
      mac.update(line + "\n");
      const { row, path, bytes } = unseal(key, name + ":" + count++, line);
      if (!apply) continue;
      if (row) {
        if (
          (row.kind !== "revocation" &&
            excluded.has("deleted-" + db.derive(row.id))) ||
          (row.expires > 0 && row.expires <= Date.now())
        )
          continue;
        const decoded = db.decode(row);
        if (
          row.kind === "book" &&
          excluded.has("deleted-" + db.derive("originals:" + row.id))
        ) {
          delete decoded.body.book;
          decoded.body.purged = Date.now();
          decoded.rev = 0;
          await db.put(decoded);
          continue;
        }
        await db.query(
          "INSERT INTO wp_private (" +
            tables +
            ") VALUES ($1,$2,$3,$4,$5,$6,$7)",
          tables.split(",").map((k) => row[k]),
        );
      } else {
        if (!fileName.test(path)) throw Error("Caminho inválido.");
        if (
          path.startsWith("proofs/") &&
          excluded.has("deleted-" + db.derive("proof:" + path.split("/")[1]))
        )
          continue;
        const dest = join(directory, path);
        await mkdir(dirname(dest), { recursive: true, mode: 0o700 });
        await writeFile(dest, Buffer.from(bytes, "base64"), {
          flag: "wx",
          mode: 0o600,
        });
      }
    }
    if (!ended) throw Error("Backup incompleto.");
  }
  // A signed cookie may have been revoked after the snapshot.
  for (const entry of excluded) {
    if (!/^deleted-[a-f0-9]{64}$/.test(entry)) continue;
    const id = await readFile(join(dirname(archive), entry), "utf8");
    if (
      /^revoked:[a-f0-9]{64}$/.test(id) &&
      entry === "deleted-" + db.derive(id) &&
      !(await db.get(id))
    ) {
      await db.put({
        id,
        kind: "revocation",
        expires: Date.now() + 30 * day,
        body: {},
      });
    }
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [action, archive] = process.argv.slice(2);
  const directory = process.env.WHIZPIC_DATA_DIR;
  if (!directory || !process.env.WHIZPIC_DATA_KEY)
    throw Error("Defina o diretório privado e a chave do backup.");
  const db = createVault({
    directory,
    key: process.env.WHIZPIC_DATA_KEY,
    url: process.env.DATABASE_URL,
  });
  try {
    await db.ready;
    if (action === "restore" && archive) await restore(db, directory, archive);
    else if (action === "save" && process.env.WHIZPIC_BACKUP_DIR)
      await createBackup(db, directory, process.env.WHIZPIC_BACKUP_DIR).run();
    else throw Error("Use save ou restore arquivo.wpb");
    console.log("Operação concluída.");
  } finally {
    await db.close();
  }
}

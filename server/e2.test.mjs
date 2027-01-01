import sharp from "sharp";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { Secret, TOTP } from "otpauth";
import pg from "pg";
import { createVault, day } from "./vault.mjs";
import { createQueue } from "./book-queue.mjs";
import { createFamily } from "./family.mjs";
import { createPilotServer } from "./index.mjs";
import { PilotError } from "./engine.mjs";
import { createBackup, restore } from "./backup.mjs";

const image =
  "data:image/jpeg;base64," +
  (await readFile(new URL("./style-3d.jpg", import.meta.url), "base64"));
const input = {
  story: "concha",
  age: 6,
  characters: [{ name: "Lia", photos: [image] }],
  contact: {
    guardian: "Teste responsável",
    phone: "11991234567",
    email: "demo@example.org",
  },
  legal: "piloto-2",
  consent: true,
};
const engine = {
  profile: async () => ({ appearance: "Cachos", signature: "Teste" }),
  portrait: async () => image,
  illustration: async () => ({ image, critical: false, visualReview: [] }),
};
const key = randomBytes(32).toString("hex");
const pgURL = process.env.WHIZPIC_TEST_DATABASE;
// Release workers before dropping database schemas or deleting data directories.
const teardown = new WeakMap();
function cleanup(t, fn) {
  if (!teardown.has(t)) {
    const entries = [];
    teardown.set(t, entries);
    t.after(async () => {
      for (const task of entries.reverse()) await task();
    });
  }
  teardown.get(t).push(fn);
}
async function workspace(t) {
  const directory = await mkdtemp(join(tmpdir(), "wp-e2-"));
  cleanup(t, () =>
    rm(directory, { recursive: true, force: true, maxRetries: 4 }),
  );
  return directory;
}
async function schema(t) {
  if (!pgURL) return;
  const name = "wp_test_" + randomBytes(8).toString("hex");
  const pool = new pg.Pool({ connectionString: pgURL });
  await pool.query("CREATE SCHEMA " + name);
  cleanup(t, async () => {
    await pool.query("DROP SCHEMA " + name + " CASCADE");
    await pool.end();
  });
  const url = new URL(pgURL);
  url.searchParams.set("options", "-c search_path=" + name);
  return url.href;
}
async function poll(read, until) {
  for (let i = 0; i < 160; i++) {
    const item = await read();
    if (until(item)) return item;
    await wait(30);
  }
  assert.fail("tempo de espera excedido");
}
async function pilot(t, opts = {}) {
  const directory = await workspace(t);
  const url = await schema(t);
  const srv = createPilotServer({
    dataDirectory: directory,
    studioSessions: true,
    adminCode: "local-only-admin",
    engine,
    retryDelay: 20,
    databaseURL: url,
    dataKey: key,
    ...opts,
  });
  await srv.storageReady;
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  cleanup(t, async () => {
    await new Promise((r) => srv.close(r));
    await srv.flushOperations();
  });
  const origin = "http://127.0.0.1:" + srv.address().port;
  const client = () => {
    let cookie = "";
    return async (
      path,
      body,
      method = body ? "POST" : "GET",
      status = 200,
      extra = {},
    ) => {
      const res = await fetch(origin + path, {
        method,
        headers: { ...extra, cookie, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const value = res.headers.get("content-type").includes("json")
        ? await res.json()
        : Buffer.from(await res.arrayBuffer());
      assert.equal(
        res.status,
        status,
        path + " • " + (value?.error || res.status),
      );
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return value;
    };
  };
  return { client, directory, url, tick: srv.runShopTasks };
}

test("E2 • conta por contato, acesso privado em dois aparelhos, links, PDF e revogação", async (t) => {
  const { client } = await pilot(t);
  const user = client(),
    guest = client(),
    second = client();
  await user("/api/pilot/status");
  await guest("/api/pilot/status");
  await user("/api/pilot/book", { ...input, contact: null }, "POST", 400);
  await user("/api/pilot/book", { ...input, legal: "antigo" }, "POST", 400);
  const { id } = await user("/api/pilot/book", input, "POST", 202);
  const path = "/api/pilot/jobs/" + id,
    book = "/api/family/books/" + id;
  const { portraits } = await poll(
    () => user(path),
    (j) => j.state === "portraits",
  );
  const { url } = await user(book + "/draft", {});
  await guest(url, null, "GET", 404);
  await user(url.replace(/until=\d+/, "until=0"), null, "GET", 404);
  await user(url.replace(/until=\d+/, "until=9999999999999"), null, "GET", 404);
  assert.equal((await user(url)).characters[0].photos[0], image);
  const receipt = await user((await user(book + "/receipt", {})).url);
  assert.ok(receipt.at && receipt.granted && receipt.version === "piloto-2");
  const old = await user("/api/family/access", {});
  const { code } = await user("/api/family/access", {});
  await second("/api/family/login", old, "POST", 401);
  await second("/api/family/login", { code });
  assert.equal((await second("/api/family/books")).books[0].id, id);
  await second(url, null, "GET", 404);
  await second(
    path + "/cover",
    { versions: portraits.map((p) => p.version) },
    "POST",
    202,
  );
  await poll(
    () => user(path),
    (j) => j.state === "cover",
  );
  await user(path + "/pages", { approved: true }, "POST", 202);
  await poll(
    () => second(path),
    (j) => j.state === "done",
  );
  assert.deepEqual((await user(path + "?cover=1&pages=2")).result.pages, []);
  const pdf = (await second(book + "/pdf", {})).url;
  const bytes = await second(pdf);
  assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
  await guest(pdf, null, "GET", 404);
  await guest(book, {}, "DELETE", 404);
  await second("/api/family/logout", {});
  await second(pdf, null, "GET", 401);
  await second("/api/family/login", { code });
  await user(book, {}, "DELETE");
  await second(pdf, null, "GET", 404);
  await user(url, null, "GET", 404);
  assert.equal((await second("/api/family/books")).books.length, 0);
  assert.match(
    (await user("/privacidade/piloto-2")).toString(),
    /Aviso provisório/,
  );
});

test("E2 • reinício após a primeira página, disputa entre workers, falha temporária e retenção", async (t) => {
  const dir = await workspace(t);
  const url = await schema(t);
  const options = { directory: dir, key, url };
  const db = createVault(options);
  const calls = [];
  let queue,
    interrupt = true,
    retry = true;
  const fake = {
    ...engine,
    illustration: async ({ index }) => {
      calls.push(index);
      if (index === 1 && interrupt) {
        interrupt = false;
        queue.stop();
        throw new Error("interrompida");
      }
      if (index === 1 && retry) {
        retry = false;
        throw new PilotError("ocupado", 503);
      }
      return { image, critical: false };
    },
  };
  const start = (db) =>
    createQueue({
      db,
      engine: fake,
      log: async () => {},
      reserve: () => () => {},
      retryDelay: 10,
    });
  queue = start(db);
  const { id } = await queue.submit("owner", input);
  const read = async () => (await queue.find(id, "owner")).body;
  const j = await poll(read, (j) => j.state === "portraits");
  await queue.advance("owner", id, "cover", {
    versions: j.book.portraits.map((p) => p.version),
  });
  await poll(read, (j) => j.state === "cover");
  const results = await Promise.allSettled(
    [1, 2].map(() => queue.advance("owner", id, "pages", { approved: true })),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  await poll(read, (j) => !interrupt && j.result.pages.length === 1);
  await db.close();
  const restarted = createVault(options);
  await restarted.query("UPDATE wp_private SET due=1 WHERE id=$1", [
    "book:" + id,
  ]);
  queue = start(restarted);
  const other = start(restarted);
  cleanup(t, async () => {
    queue.stop();
    other.stop();
    await restarted.close();
  });
  await Promise.all([queue.wake(), other.wake()]);
  const result = await poll(read, (j) => j.state === "done");
  assert.deepEqual(calls, [-1, 0, 1, 1, 1]);
  assert.equal(result.result.pages.length, 2);
  assert.ok(result.history.some((s) => s.status === "failed"));
  const stored = (
    await restarted.query("SELECT body FROM wp_private WHERE kind='book'")
  )[0].body;
  assert.doesNotMatch(stored, /demo@example|data:image|concha/);
  const row = await queue.find(id, "owner");
  const now = Date.now();
  row.expires = 0;
  row.body.delivered = now;
  await restarted.put(row);
  const family = createFamily({ db: restarted, queue });
  await family.clean(now + 89 * day);
  assert.ok((await read()).book);
  await family.clean(now + 90 * day);
  assert.equal((await read()).book, undefined);
  assert.equal((await read()).result.pages.length, 2);
});

test("E2 • cópias diárias, restauração isolada, integridade, apagamentos e rotação de sete dias", async (t) => {
  const directory = await workspace(t),
    folder = await workspace(t);
  const db = createVault({ directory, key, url: await schema(t) });
  const target = await workspace(t);
  const dest = createVault({ directory: target, key, url: await schema(t) });
  cleanup(t, async () => {
    await db.close();
    await dest.close();
  });
  await db.put({ id: "book:1", owner: "a", kind: "book", body: input });
  await db.put({ id: "book:2", owner: "b", kind: "book", body: input });
  await writeFile(join(directory, "catalog.json"), "texto privado");
  const backup = createBackup(db, directory, folder);
  const file = await backup.run();
  const bytes = await readFile(file);
  assert.doesNotMatch(
    bytes.toString(),
    /texto privado|data:image|demo@example/,
  );
  await backup.tombstone("book:1");
  const revoked = "revoked:" + db.derive("session");
  await backup.tombstone(revoked);
  await writeFile(file, bytes.subarray(0, bytes.length - 14));
  await assert.rejects(restore(dest, target, file));
  await writeFile(file, bytes);
  await restore(dest, target, file);
  assert.equal((await dest.get("book:2")).body.characters[0].photos[0], image);
  assert.equal(await dest.get("book:1"), undefined);
  assert.equal((await dest.get(revoked)).kind, "revocation");
  assert.equal(
    await readFile(join(target, "catalog.json"), "utf8"),
    "texto privado",
  );
  await assert.rejects(restore(dest, target, file), /vazio/);
  for (let i = 1; i <= 9; i++) await backup.run(Date.now() + day * i);
  assert.equal(
    (await readdir(folder)).filter((f) => f.endsWith(".wpb")).length,
    8,
  );
});

test("E2 • atendimento, produção e administração têm permissões diferentes e trilha sem fotos", async (t) => {
  const accounts = ["support", "production", "admin"].map((role) => ({
    user: role,
    role,
    code: randomBytes(16).toString("hex"),
    secret: new Secret({ size: 20 }).base32,
  }));
  const { client } = await pilot(t, {
    adminAccounts: JSON.stringify(accounts),
  });
  for (const a of accounts) {
    const api = client();
    await api("/api/admin/session", {
      user: a.user,
      code: a.code,
      token: new TOTP({ secret: a.secret }).generate(),
    });
    const full = a.role === "admin";
    const report = await api("/api/admin/queue");
    assert.equal((await api("/api/admin/dashboard")).role, a.role);
    await api("/api/admin/proofs", null, "GET", full ? 200 : 403);
    await api("/api/admin/retention", { days: 5 }, "POST", full ? 200 : 403);
    if (full) {
      assert.ok(report.events.some((e) => e.action === "acesso negado"));
      assert.equal((await api("/api/admin/queue")).days, 5);
    } else assert.deepEqual(report.events, []);
    assert.doesNotMatch(JSON.stringify(report), /data:image|demo@example/);
  }
});

test("E2 • limita novas tentativas e não reenvia automaticamente uma chamada sem resposta confirmada", async (t) => {
  let calls = 0,
    unknown = false;
  const { client } = await pilot(t, {
    engine: {
      ...engine,
      portrait: async () => {
        calls++;
        if (unknown)
          throw Object.assign(new PilotError("tempo esgotado", 502), {
            retryable: false,
          });
        throw new PilotError("ocupado", 503);
      },
    },
  });
  const api = client();
  await api("/api/pilot/status");
  for (const limit of [3, 1]) {
    calls = 0;
    const { id } = await api("/api/pilot/book", input, "POST", 202);
    await poll(
      () => api("/api/pilot/jobs/" + id),
      (j) => j.state === "failed",
    );
    assert.equal(calls, limit);
    unknown = true;
  }
});

test("E3 • rascunho autorizado, outro aparelho, quatro personagens, troca de foto e limite administrativo", async (t) => {
  const moments = [];
  const { client } = await pilot(t, {
    engine: {
      ...engine,
      profile: async (p) => {
        moments.push(p.name);
        return { signature: p.name, appearance: "Teste" };
      },
      portrait: async (p) => p.photos[0],
      plan: async () => ({
        plan: {
          title: "O mapa",
          cover: {},
          pages: Array.from({ length: 12 }, () => ({
            body: "Lia, Theo, Clara e Davi.",
            heading: "O mapa",
          })),
        },
      }),
      illustration: async ({ index, portraits, plan }) => {
        assert.deepEqual(
          portraits,
          people.map((p) => p.photos[0]),
        );
        assert.deepEqual(plan.cover.characters, ["P1", "P2", "P3", "P4"]);
        moments.push(index);
        return { image, critical: false };
      },
    },
  });
  const people = ["Lia", "Theo", "Clara", "Davi"].map((name, i) => ({
    name,
    photos: [
      "data:image/jpeg;base64," +
        Buffer.from([255, 216, 255, i, 255, 217]).toString("base64"),
    ],
    gender: i % 2 ? "masculino" : "feminino",
  }));
  const form = {
    ...input,
    characters: people,
    story: "custom",
    idea: "",
    guide: { step: 1, active: true, answers: ["Na praia", "", "", ""] },
  };
  const a = client(),
    b = client(),
    outsider = client(),
    admin = client();
  const draft = "/api/family/draft",
    create = "/api/pilot/book";
  await admin("/api/admin/session", { code: "local-only-admin" });
  await admin("/api/admin/preview-limit", { limit: 0 }, "POST", 400);
  await admin("/api/admin/preview-limit", { limit: 2 });
  assert.equal((await admin("/api/admin/queue")).limit, 2);
  for (const invalid of [
    { consent: false },
    { contact: { ...input.contact, phone: "mensagem11998765432" } },
    { characters: [...people, people[0]] },
    { characters: [...people.slice(0, 3), { name: "Davi", photos: [] }] },
    { characters: [{ ...people[0], gender: "invalido" }] },
  ])
    await a(draft, { ...form, ...invalid }, "POST", 400);
  const first = await a(draft, { ...form, characters: people.slice(0, 3) });
  const saved = await a(draft, { ...form, ...first });
  await a(draft, { ...form, ...first }, "POST", 409);
  await outsider(draft, { ...form, ...saved }, "POST", 404);
  assert.deepEqual(moments, []);
  const { id } = saved;
  const path = "/api/pilot/jobs/" + id;
  const login = await a("/api/family/access", {});
  await b("/api/family/login", login);
  const read = async () =>
    b((await b("/api/family/books/" + id + "/draft", {})).url);
  const restored = await read();
  assert.deepEqual(restored.guide, form.guide);
  assert.deepEqual(restored.characters, people);
  assert.equal(restored.state, "draft");
  assert.equal(restored.contact.email, input.contact.email);
  const start = {
    ...form,
    ...saved,
    idea: "Uma aventura na praia com um mapa secreto.",
  };
  assert.equal((await b(create, start, "POST", 202)).id, id);
  const stage = (state) =>
    poll(
      () => a(path),
      (r) => r.state === state,
    );
  const portraits = await stage("portraits");
  assert.equal(portraits.generation, 1);
  const versions = portraits.portraits.map((p) => p.version);
  await a(
    path + "/confirm",
    { person: 0, version: versions[0], approved: true },
    "POST",
    202,
  );
  const synced = await b(path);
  assert.ok(synced.portraits[0].confirmedAt);
  assert.equal(synced.portraits[1].confirmedAt, undefined);
  await b(
    path + "/confirm",
    { person: 2, version: versions[1], approved: true },
    "POST",
    400,
  );
  await a(path + "/cover", { versions: versions.slice(0, 3) }, "POST", 400);
  await a(path + "/cover", { versions }, "POST", 202);
  const cover = await stage("cover");
  assert.match(cover.result.title, /Lia, Theo, Clara e Davi/);
  await a(path + "/pages", { approved: true, generation: 1 }, "POST", 202);
  const complete = await stage("done");
  assert.equal(complete.result.pages.length, 2);
  assert.deepEqual(moments, ["Lia", "Theo", "Clara", "Davi", -1, 0, 1]);
  assert.equal((await a("/api/family/books")).books.length, 1);
  people[0].photos = [image];
  await b(create, { ...start, revision: complete.revision }, "POST", 202);
  const retry = await stage("portraits");
  assert.equal(retry.generation, 2);
  assert.equal(retry.result, undefined);
  await a(path + "?generation=1", null, "GET", 409);
  await a(path + "/cover", { versions }, "POST", 400);
  await a(
    path + "/portrait",
    { person: 1, version: retry.portraits[1].version },
    "POST",
    429,
  );
  await b(create, { ...start, revision: retry.revision }, "POST", 429);
  await b(draft, { ...start, revision: retry.revision }, "POST", 409);
  assert.equal((await a("/api/family/books")).books.length, 1);
});

for (const custom of [false, true])
  test(
    "E4 • " +
      (custom ? "Crie do Zero" : "Coleção") +
      " • quatro rostos, retomada na página 8, 16 folhas e leitura privada",
    async (t) => {
      const { default: sharp } = await import("sharp");
      const image =
        "data:image/jpeg;base64," +
        (
          await sharp(new URL("./style-3d.jpg", import.meta.url).pathname)
            .resize(128)
            .jpeg()
            .toBuffer()
        ).toString("base64");
      const calls = [];
      const names = ["Ana", "Isa", "Rui", "Léo"];
      const people = names.map((name, i) => ({
        name,
        photos: [
          "data:image/jpeg;base64," +
            Buffer.from([255, 216, 255, i, 255, 217]).toString("base64"),
        ],
      }));
      let failed = false;
      const { client } = await pilot(t, {
        engine: {
          ...engine,
          portrait: async () => image,
          plan: async () => {
            assert.ok(custom);
            return {
              accepted: true,
              plan: {
                title: "O jardim",
                cover: {},
                pages: Array.from({ length: 12 }, (_, i) => ({
                  body: names.join(", ") + " e o jardim " + i,
                  heading: "Cena",
                })),
              },
            };
          },
          illustration: async ({
            index,
            anchor,
            portraits,
            brief,
            baseArt,
            verifyCast,
          }) => {
            calls.push(index);
            assert.equal(verifyCast, true);
            assert.deepEqual(brief.characters, people);
            assert.deepEqual(
              portraits,
              names.map(() => image),
            );
            assert.equal(!!baseArt, !custom);
            if (index >= 0) assert.equal(anchor, image);
            if (index === 7 && !failed) {
              failed = true;
              return { critical: true, image };
            }
            return { critical: false, image };
          },
        },
      });
      const admin = client(),
        user = client(),
        stranger = client();
      await admin("/api/admin/session", { code: "local-only-admin" });
      await user("/api/pilot/status");
      await stranger("/api/pilot/status");
      const api = "/api/admin/editions",
        create = "/api/pilot/book",
        queue = "/api/admin/queue";
      let data = {
        ...input,
        story: "custom",
        characters: people,
        idea: "Quatro amigos cuidam do jardim das abelhas.",
        dedication: "Para minha turma, com amor.",
      };
      if (!custom) {
        const edition = {
          action: "publish",
          approved: true,
          title: "{1} e o quintal",
          intro: "A horta de {2}",
          age: "4 a 8 anos",
          names: ["Nina", "Bia", "Dani", "Tom"],
          price: 13790,
          art: Array(13).fill(image),
          pages: Array.from({ length: 12 }, (_, i) => ({
            body:
              "{1}, {2}, {3} e {4} viram {1} plantar a semente " +
              (i + 1) +
              ".",
            direction: "Horta",
          })),
        };
        await user(api, edition, "POST", 401);
        for (const invalid of [
          { names: [] },
          { pages: edition.pages.slice(1) },
          { price: -1 },
          { title: "Nina e o quintal" },
          { approved: false },
          { art: [] },
          {
            pages: edition.pages.map((p) => ({
              ...p,
              body: "{1}, {2} e {3}.",
            })),
          },
        ])
          await admin(api, { ...edition, ...invalid }, "POST", 400);
        const published = await admin(api, edition, "POST", 201);
        const entry = (await user("/api/collections")).find(
          (b) => b.id === published.id,
        );
        assert.equal(entry.story.length, 12);
        assert.equal(entry.names.length, 4);
        assert.equal((await user(entry.pdf)).subarray(0, 4).toString(), "%PDF");
        data = {
          ...data,
          story: "catalog-" + published.id,
          edition: published.version,
        };
        await user(
          create,
          { ...data, characters: people.slice(1) },
          "POST",
          400,
        );
        await user(create, { ...data, edition: "anterior" }, "POST", 409);
      }
      const { id } = await user(create, data, "POST", 202);
      const path = "/api/pilot/jobs/" + id,
        book = "/api/family/books/" + id;
      const stage = (state) =>
        poll(
          () => user(path),
          (j) => j.state === state,
        );
      const { portraits } = await stage("portraits");
      if (!custom) {
        const original = await admin(api, {
          action: "load",
          id: data.story.slice(8),
        });
        const edit = {
          ...original,
          action: "publish",
          approved: true,
          price: 3999,
          title: "Outra história",
        };
        await admin(api, edit, "POST", 201);
        await admin(api, edit, "POST", 409);
        await admin(
          "/api/admin/collections/" + original.id,
          { active: false },
          "PATCH",
        );
      }
      await user(
        path + "/cover",
        { versions: portraits.map((p) => p.version) },
        "POST",
        202,
      );
      const cover = await stage("cover");
      names.forEach((n) => assert.ok(cover.result.title.includes(n)));
      if (!custom) assert.equal(cover.result.price, 13790);
      await user(path + "/pages", { approved: true }, "POST", 202);
      await stage("done");
      await user((await user(book + "/print", {})).url, null, "GET", 404);
      await user(queue, { id, action: "full" }, "POST", 401);
      await admin(queue, { id, action: "full" }, "POST", 202);
      assert.equal((await stage("fullPaused")).result.pages.length, 7);
      await admin(queue, { id, action: "full" }, "POST", 202);
      const j = await stage("complete");
      assert.equal(j.result.pages.length, 12);
      assert.equal(j.result.dedication, data.dedication);
      assert.deepEqual(calls, [-1, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8, 9, 10, 11]);
      if (!custom)
        assert.equal(
          j.result.pages[11].body,
          "Ana, Isa, Rui e Léo viram Ana plantar a semente 12.",
        );
      await admin(queue, { id, action: "full" }, "POST", 409);
      await user(create, { ...data, id, revision: j.revision }, "POST", 409);
      const values = [true, true, true, false];
      const review = { person: 3, page: 12, values };
      await stranger(book + "/review", review, "POST", 404);
      await user(book + "/review", { ...review, page: 13 }, "POST", 400);
      await user(book + "/review", review);
      assert.deepEqual((await user(path)).assessment["3-12"], values);
      for (const asset of ["pdf", "print"]) {
        const { url } = await user(book + "/" + asset, {});
        await stranger(url, null, "GET", 404);
        const pdf = (await user(url)).toString("latin1");
        assert.match(pdf, /\/FontFile2/);
        assert.equal(pdf.match(/\/Type \/Page\b/g).length, 16);
        assert.equal(pdf.includes("/TrimBox"), asset === "print");
      }
    },
  );

const shopPath = "/api/admin/shop";
const saleInput = {
  generation: 1,
  format: "pdf",
  copies: 1,
  method: "pix",
  coupon: "MAGIA10",
  buyer: {
    name: "Maria Teste",
    email: "comprador@example.org",
    cpf: "52998224725",
    phone: "11987654321",
  },
  terms: "checkout-e5-1",
  accepted: true,
  cancellation: true,
};
async function startSale(t, commerce = {}) {
  let calls = 0;
  const small =
    "data:image/jpeg;base64," +
    (
      await sharp(Buffer.from(image.split(",")[1], "base64"))
        .resize(96)
        .jpeg()
        .toBuffer()
    ).toString("base64");
  const { client, tick } = await pilot(t, {
    commerce,
    engine: {
      ...engine,
      portrait: async () => small,
      illustration: async () => {
        calls++;
        return { ...(await engine.illustration()), image: small };
      },
    },
  });
  const user = client(),
    admin = client(),
    other = client();
  await user("/api/pilot/status");
  await other("/api/pilot/status");
  await admin("/api/admin/session", { code: "local-only-admin" });
  const { id } = await user("/api/pilot/book", input, "POST", 202);
  const path = "/api/pilot/jobs/" + id,
    shop = "/api/shop/" + id + "/";
  const stage = (state) =>
    poll(
      () => user(path),
      (j) => j.state === state,
    );
  const { portraits } = await stage("portraits");
  await user(
    path + "/cover",
    { versions: portraits.map((p) => p.version) },
    "POST",
    202,
  );
  await stage("cover");
  await user(path + "/pages", { approved: true }, "POST", 202);
  await stage("done");
  const call = (endpoint, data = {}, status = 200) =>
    user(shop + endpoint, { generation: 1, ...data }, "POST", status);
  const checkout = async (details = saleInput) => ({
    ...details,
    signature: (await call("quote", details)).signature,
  });
  await call("start");
  return {
    id,
    stage,
    shop,
    user,
    admin,
    other,
    call,
    checkout,
    tick,
    calls: () => calls,
  };
}
test("E5 • preço, versão, CPF, aceite, titular e pagamento restringem a produção", async (t) => {
  let now = Date.now();
  const { id, stage, shop, user, admin, other, call, checkout, tick, calls } =
    await startSale(t, { clock: () => now });
  await other(shop + "start", { generation: 1 }, "POST", 404);
  await user(shopPath, null, "GET", 401);
  await call("quote", { ...saleInput, generation: 0 }, 409);
  const data = await checkout();
  for (const change of [
    { accepted: false },
    { cancellation: false },
    { terms: "old" },
    { buyer: { ...data.buyer, cpf: "11111111111" } },
    { copies: 2 },
    { coupon: "vencido" },
    { method: "credit", installments: 12 },
  ])
    await call("pay", { ...data, ...change }, 400);
  await call("pay", { ...data, coupon: "" }, 409);
  const config = await admin(shopPath);
  const update = {
    ...config,
    action: "settings",
    coupons: [{ ...config.coupons[0], limit: 1 }],
  };
  await admin(
    shopPath,
    { ...update, coupons: [...update.coupons, ...update.coupons] },
    "POST",
    400,
  );
  await admin(shopPath, update);
  await admin(shopPath, update, "POST", 409);
  await call("pay", data, 409);
  const current = await checkout();
  const pending = await call("pay", { ...current, total: 1 });
  assert.equal(pending.status, "pending");
  assert.equal(pending.quote.total, 3510);
  assert.match(pending.qr, /^data:image\/png/);
  assert.equal(pending.buyer, undefined);
  assert.equal((await call("pay", current)).ref, pending.ref);
  await call("quote", current, 409);
  await call("simulate", { action: "paid", ref: pending.ref }, 403);
  await admin("/api/admin/queue", { action: "full", id }, "POST", 409);
  now += 31 * 60000;
  await tick();
  assert.equal((await call("status")).order.status, "expired");
  await call("pay", current, 409);
  const second = await call("pay", await checkout());
  assert.notEqual(second.ref, pending.ref);
  await admin(shopPath, { action: "paid", id, ref: pending.ref }, "POST", 409);
  for (const action of ["paid", "paid", "declined"])
    assert.equal(
      (await admin(shopPath, { action, id, ref: second.ref })).status,
      "paid",
    );
  assert.equal((await stage("complete")).result.pages.length, 12);
  assert.equal(calls(), 13);
  const book = "/api/family/books/" + id;
  await user((await user(book + "/print", {})).url, null, "GET", 404);
  await tick();
  const report = await admin("/api/admin/queue", { id, action: "report" });
  assert.equal(report.order.accepted.version, data.terms);
  assert.ok(report.notifications["confirmation-email"].simulation);
  assert.equal(
    report.order.history.filter((h) => h.status === "paid").length,
    1,
  );
});
test("E5 • dois exemplares, CEP, entrega, cupom e lembretes autorizados", async (t) => {
  let now = Date.now() + 100;
  const notices = [];
  const { admin, call, checkout, tick, id } = await startSale(t, {
    clock: () => now,
    relay: "https://test.invalid",
    relayToken: "test",
    request: async (url, options) => {
      if (url.includes("viacep"))
        return Response.json({
          logradouro: "Rua Teste",
          bairro: "Teste",
          localidade: "São Paulo",
          uf: "SP",
        });
      notices.push({
        ...JSON.parse(options.body),
        key: options.headers["Idempotency-Key"],
      });
      return new Response("", { status: notices.length === 1 ? 503 : 200 });
    },
  });
  await call("cep", { cep: "abc" }, 400);
  assert.equal((await call("cep", { cep: "01001-000" })).state, "SP");
  const data = await checkout({
    ...saleInput,
    format: "soft",
    copies: 2,
    cep: "01001000",
    delivery: "express",
    method: "boleto",
  });
  await call("pay", data, 400);
  await call("reminder", { channel: "both" });
  now += day + 1;
  await tick();
  assert.deepEqual(
    notices.map((n) => n.channel),
    ["email", "whatsapp"],
  );
  now += 3 * 60000;
  await tick();
  assert.equal(notices[2].key, notices[0].key);
  await tick();
  assert.equal(notices.length, 3);
  const order = await call(
    "pay",
    await checkout({
      ...data,
      address: {
        street: "Rua Teste",
        number: "12",
        district: "Sé",
        city: "São Paulo",
        state: "SP",
      },
    }),
  );
  assert.equal(order.quote.total, 19072);
  assert.equal(order.quote.freight, 2890);
  assert.equal(order.quote.discount, 1798);
  await admin(shopPath, { id, action: "declined", ref: order.ref });
  assert.equal((await call("status")).state, "done");
});
const secret = "token-de-teste-para-webhook";
for (const method of ["pix", "credit", "boleto"])
  test(
    "E5 • Asaas simulado • " +
      method +
      " • conciliação, duplicatas e eventos fora de ordem",
    async (t) => {
      let ref,
        status = "PENDING",
        total = 35.1,
        creates = 0;
      const payment = () => ({
        id: "pay1",
        customer: "test",
        billingType: { pix: "PIX", credit: "CREDIT_CARD", boleto: "BOLETO" }[
          method
        ],
        externalReference: ref,
        checkoutSession: "sess",
        bankSlipUrl: "https://sandbox.asaas.com/test",
        status,
        value: method === "credit" ? total / 3 : total,
        ...(method === "credit" ? { installment: "plan" } : {}),
      });
      const request = async (url, options) => {
        assert.ok(url.startsWith("https://api-sandbox.asaas.com/v3/"));
        const path = url.split("v3/")[1];
        const data = JSON.parse(options.body || "{}");
        if (path === "customers") return Response.json({ id: "test" });
        if (path === "payments" || path === "checkouts") {
          ref = data.externalReference;
          creates++;
          if (path === "checkouts") {
            assert.equal(data.installment.maxInstallmentCount, 3);
            assert.match(data.items[0].imageBase64, /^iVBOR/);
            return Response.json({ id: "sess" });
          }
          return Response.json(payment());
        }
        if (path === "payments/pay1/pixQrCode")
          return Response.json({ payload: "pix-copia", encodedImage: "QR" });
        if (path === "payments/pay1/identificationField")
          return Response.json({ identificationField: "boleto-teste" });
        if (path === "payments/pay1") return Response.json(payment());
        if (path === "installments/plan/payments")
          return Response.json({
            data: [1, 2, 3].map((i) => ({ ...payment(), id: "pay" + i })),
          });
        throw Error("Rota inesperada " + path);
      };
      const { id, admin, stage, other, call, checkout, calls, tick } =
        await startSale(t, {
          request,
          key: "sandbox",
          secret,
          origin: "https://test.invalid",
        });
      await call("reminder", { channel: "both" });
      const details = await checkout({ ...saleInput, method, installments: 3 });
      const o = await call("pay", details);
      assert.equal(o.status, "pending");
      assert.equal(ref, o.ref);
      assert.equal((await call("pay", details)).ref, o.ref);
      assert.equal(creates, 1);
      if (method === "credit") assert.match(o.url, /sandbox.asaas.com/);
      else
        assert.equal(o.copy, method === "pix" ? "pix-copia" : "boleto-teste");
      await admin(shopPath, { action: "paid", ref, id }, "POST", 403);
      const webhook = (event, code = 200, token = secret) =>
        other(
          "/api/asaas/events",
          {
            event,
            payment: {
              ...payment(),
              externalReference: method === "credit" ? undefined : ref,
              status: "RECEIVED",
            },
          },
          "POST",
          code,
          { "asaas-access-token": token },
        );
      await webhook("PAYMENT_RECEIVED", 401, "wrong");
      await webhook("PAYMENT_RECEIVED");
      assert.equal((await call("status")).order.status, "pending");
      status = "CONFIRMED";
      total = 30;
      await webhook("PAYMENT_CONFIRMED", 409);
      assert.equal(calls(), 3);
      total = 35.1;
      await Promise.all([
        webhook("PAYMENT_CONFIRMED"),
        webhook("PAYMENT_CONFIRMED"),
      ]);
      await webhook("PAYMENT_OVERDUE");
      await stage("complete");
      await tick();
      assert.equal((await call("status")).order.status, "paid");
      assert.equal(calls(), 13);
      const report = await admin("/api/admin/queue", { id, action: "report" });
      assert.equal(report.notifications["reminder-email"], undefined);
      assert.ok(report.notifications["confirmation-whatsapp"].done);
    },
  );
test("E5 • demonstração isolada, PDF, nova compra e revogação", async (t) => {
  const { client } = await pilot(t, { engine: null });
  const user = client(),
    other = client();
  const demo = () => user("/api/shop/demo", {});
  const { bookId: id } = await demo();
  assert.equal((await demo()).bookId, id);
  const path = "/api/shop/" + id + "/";
  const data = {
    ...saleInput,
    signature: (await user(path + "quote", saleInput)).signature,
  };
  const { ref } = await user(path + "pay", data);
  const simulated = { generation: 1, action: "paid", ref };
  await other("/api/shop/demo", {});
  await other(path + "simulate", simulated, "POST", 404);
  await user(path + "simulate", simulated);
  const book = "/api/family/books/" + id;
  const { url } = await user(book + "/pdf", {});
  assert.equal((await user(url)).subarray(0, 4).toString(), "%PDF");
  assert.notEqual((await demo()).bookId, id);
  await user(book, null, "DELETE");
  await user(url, null, "GET", 404);
});
test("E5 • tentativa interrompida consulta a referência e não repete a cobrança", async (t) => {
  let now = Date.now(),
    attempts = 0,
    ref;
  const request = async (url, options) => {
    if (url.endsWith("/customers")) return Response.json({ id: "customer" });
    if (url.endsWith("/payments")) {
      ref = JSON.parse(options.body).externalReference;
      attempts++;
      throw Error("timeout");
    }
    assert.ok(url.endsWith("?externalReference=" + ref));
    return Response.json({
      data: [
        {
          id: "pay",
          billingType: "PIX",
          status: "RECEIVED",
          value: 35.1,
          externalReference: ref,
        },
      ],
    });
  };
  const { stage, call, checkout, tick, calls } = await startSale(t, {
    request,
    clock: () => now,
    key: "sandbox",
    secret,
    origin: "https://test.invalid",
  });
  const details = await checkout();
  for (let n = 0; n < 2; n++)
    assert.equal((await call("pay", details)).status, "checking");
  now += 65000;
  await tick();
  await stage("complete");
  assert.equal(attempts, 1);
  assert.equal(calls(), 13);
});

test("E5 • reinício do servidor preserva o pedido pendente e a confirmação privada", async (t) => {
  const dataDirectory = await workspace(t);
  const databaseURL = await schema(t);
  let cookie = "";
  async function sessionWithServer(fn) {
    const server = createPilotServer({
      dataDirectory,
      databaseURL,
      dataKey: key,
      studioSessions: true,
    });
    await server.storageReady;
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const post = async (path, body) => {
      const response = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/shop/" + path,
        {
          method: "POST",
          headers: { "content-type": "application/json", cookie },
          body: JSON.stringify(body),
        },
      );
      assert.equal(response.status, 200, path);
      if (response.headers.has("set-cookie"))
        cookie = response.headers.get("set-cookie").split(";")[0];
      return response.json();
    };
    try {
      return await fn(post);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
  const first = await sessionWithServer(async (post) => {
    const { bookId } = await post("demo", {});
    const { signature } = await post(bookId + "/quote", saleInput);
    return post(bookId + "/pay", { ...saleInput, signature });
  });
  await sessionWithServer(async (post) => {
    const { order } = await post(first.id + "/start", { generation: 1 });
    assert.equal(order.ref, first.ref);
    assert.equal(order.status, "pending");
    assert.equal(order.copy, first.copy);
    await post(first.id + "/simulate", {
      generation: 1,
      ref: first.ref,
      action: "paid",
    });
  });
  await sessionWithServer(async (post) => {
    const { order, state } = await post(first.id + "/status", {
      generation: 1,
    });
    assert.equal(state, "complete");
    assert.equal(order.ref, first.ref);
    assert.equal(order.status, "paid");
    assert.equal(order.copy, undefined);
  });
});

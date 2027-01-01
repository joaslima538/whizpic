import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createPilotServer } from "./index.mjs";
import { makeCover, makePortraits, prepareBook } from "./book-preview.mjs";
import { collectionPlan } from "./proof-story.mjs";

const first = { name: "Ana", photos: ["data:image/jpeg;base64,/9j/2Q=="] };
const second = { name: "Isa", photos: ["data:image/jpeg;base64,/9j/2A=="] };
const input = {
  story: "custom",
  legal: "piloto-2",
  contact: {
    guardian: "Responsável",
    email: "demo@example.org",
    phone: "11900000000",
  },
  consent: true,
  age: 5,
  characters: [first, second],
  idea: "Dois irmãos acham um castelo",
};
const post = (body) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
async function service(t, engine) {
  const dir = await mkdtemp(join(tmpdir(), "book-preview-"));
  const server = createPilotServer({
    engine,
    studioSessions: true,
    dataDirectory: dir,
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(async () => {
    await new Promise((r) => server.close(r));
    await rm(dir, { recursive: true, force: true });
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/pilot/";
  async function visitor() {
    const cookie = (await fetch(url + "status")).headers
      .get("set-cookie")
      .split(";")[0];
    return (path, options = {}) =>
      fetch(url + path, {
        ...options,
        headers: { ...options.headers, cookie },
      });
  }
  return { dir, visitor };
}

test("criação pública exige autorização, aceita apenas o elenco do produto e limita o acesso às histórias", async () => {
  for (const invalid of [
    { consent: false },
    { characters: [] },
    { characters: [first, first] },
    { story: "shelf-2" },
    { characters: [{ name: "Ana", photos: [] }] },
    { age: 80 },
    { idea: "" },
    { story: "../../not-a-book" },
  ]) {
    await assert.rejects(prepareBook({ ...input, ...invalid }, {}));
  }
  const engine = {
    portrait: async (p) => "portrait " + p.name,
    profile: async () => ({
      appearance: "cabelo castanho",
      signature: "sardas",
    }),
    illustration: async ({ brief, plan, index }) => {
      assert.equal(index, -1);
      assert.equal(brief.style, "realista");
      assert.equal(brief.count, plan.pages.length);
      assert.ok(plan.pages.slice(0, 2).every((p) => p.body.includes("Ana")));
      return { image: "Capa", critical: false };
    },
  };
  for (const story of [
    "concha",
    ...Array.from({ length: 9 }, (_, i) => "shelf-" + i),
  ]) {
    const prepared = await prepareBook(
      { ...input, story, characters: [first], style: "digital" },
      null,
    );
    await makePortraits(
      prepared,
      engine,
      () => {},
      new AbortController().signal,
    );
    prepared.approvedAt = Date.now();
    const result = await makeCover(
      prepared,
      engine,
      () => {},
      new AbortController().signal,
    );
    assert.deepEqual(result.pages, []);
    assert.match(result.title, /Ana/);
  }
});

test("livro público é privado por sessão, exige aprovação e retoma só a cena faltante", async (t) => {
  const calls = [];
  let fail = true;
  const engine = {
    portrait: async (p) => "portrait " + p.name,
    profile: async () => ({
      appearance: "cabelo castanho",
      signature: "sardas",
    }),
    plan: async (brief) => {
      assert.equal(brief.readingAge, 5);
      assert.ok(brief.premise.includes(input.idea));
      const plan = collectionPlan(first);
      plan.title = "Dois amigos";
      plan.pages.forEach((p) => (p.body += " Isa sorriu."));
      return { plan };
    },
    illustration: async (
      { index, plan, anchor, brief, portraits },
      update,
      source,
      proof,
    ) => {
      assert.equal(proof, true);
      assert.deepEqual(portraits, ["portrait Ana", "portrait Isa"]);
      assert.deepEqual(
        plan.cast.map((p) => p.name),
        ["Ana", "Isa"],
      );
      assert.deepEqual(brief.characters, input.characters);
      if (index >= 0) assert.equal(anchor, "art-1");
      calls.push(index);
      if (index === 1 && fail) {
        fail = false;
        throw Error("provider failure");
      }
      return { image: "art" + index, critical: false };
    },
  };
  const { dir, visitor } = await service(t, engine);
  const api = await visitor(),
    other = await visitor();
  const res = await api("book", post(input));
  assert.equal(res.status, 202);
  const path = "jobs/" + (await res.json()).id;
  const poll = async (query = "") => {
    for (let i = 0; i < 30; i++) {
      const response = await (await api(path + query)).json();
      if (response.state !== "running") return response;
      await delay(15);
    }
    assert.fail("Tarefa não terminou");
  };
  const refs = await poll();
  assert.equal(refs.state, "portraits");
  assert.deepEqual(calls, []);
  const versions = refs.portraits.map((p) => p.version);
  assert.equal((await other(path + "/cover", post({ versions }))).status, 404);
  assert.equal(
    (await api(path + "/pages", post({ approved: true }))).status,
    409,
  );
  assert.equal(
    (await api(path + "/cover", post({ versions: versions.slice(0, 1) })))
      .status,
    400,
  );
  assert.equal(
    (await api(path + "/portrait", post({ person: 1, version: versions[1] })))
      .status,
    202,
  );
  const updated = await poll();
  assert.equal(updated.portraits[0].version, versions[0]);
  assert.notEqual(updated.portraits[1].version, versions[1]);
  assert.equal((await api(path + "/cover", post({ versions }))).status, 400);
  assert.equal(
    (
      await api(
        path + "/cover",
        post({ versions: updated.portraits.map((p) => p.version) }),
      )
    ).status,
    202,
  );
  const cover = await poll();
  assert.equal(cover.state, "cover");
  assert.deepEqual(calls, [-1]);
  assert.equal(cover.result.title, "Ana e Isa • Dois amigos");
  assert.doesNotMatch(
    JSON.stringify(cover),
    /base64|signature|characters|castanho/,
  );
  assert.equal((await other(path)).status, 404);
  assert.equal(
    (await other(path + "/pages", post({ approved: true }))).status,
    404,
  );
  assert.equal(
    (await api(path + "/pages", post({ approved: false }))).status,
    400,
  );
  const pages = () => api(path + "/pages", post({ approved: true }));
  assert.equal((await pages()).status, 202);
  const partial = await poll("?cover=1");
  assert.equal(partial.state, "paused");
  assert.equal(partial.result.pages.length, 1);
  assert.equal(partial.result.cover, undefined);
  assert.equal((await pages()).status, 202);
  const final = await poll("?cover=1&pages=1");
  assert.equal(final.state, "done");
  assert.equal(final.result.pages.length, 1);
  assert.equal(final.result.pages[0].image, "art1");
  assert.deepEqual(calls, [-1, 0, 1, 1]);
  assert.equal((await pages()).status, 409);
  assert.equal((await api(path, { method: "DELETE" })).status, 200);
  assert.equal((await api(path)).status, 404);
  await delay(40);
  for (const file of await readdir(dir))
    assert.doesNotMatch(
      await readFile(join(dir, file), "utf8"),
      /data:image|castelo|"Ana"|"Isa"|demo@example|Dois amigos|portrait Ana/,
    );
});

test("prévia não aprova imagem com alerta crítico ou conferência indisponível", async () => {
  const engine = {
    profile: async () => ({}),
    portrait: async () => "portrait",
    illustration: async () => ({ critical: false, image: "cover" }),
  };
  const book = await prepareBook({
    ...input,
    story: "concha",
    characters: [first],
  });
  const signal = new AbortController().signal;
  const update = () => {};
  await makePortraits(book, engine, update, signal);
  await assert.rejects(makeCover(book, engine, update, signal), /retratos/);
  book.approvedAt = Date.now();
  const result = await makeCover(book, engine, update, signal);
  const { makePages } = await import("./book-preview.mjs");
  for (const critical of [null, true]) {
    engine.illustration = async () => ({ critical, image: "invalid" });
    await assert.rejects(
      makePages(book, result, engine, update, signal),
      /conferência/,
    );
    assert.equal(result.pages.length, 0);
  }
});

test("E4 • motor mantém quatro identidades e dois ângulos por pessoa na capa e nas cenas", async () => {
  const { createEngine } = await import("./engine.mjs");
  const { directProof } = await import("./proof-story.mjs");
  const ref = (i) =>
    "data:image/jpeg;base64," +
    Buffer.from([255, 216, 255, i, 255, 217]).toString("base64");
  const characters = ["Ana", "Isa", "Rui", "Léo"].map((name, i) => ({
    name,
    gender: i < 2 ? "feminino" : "masculino",
    photos: [ref(i), ref(i + 4)],
  }));
  const { brief } = await prepareBook({ ...input, characters });
  const plan = collectionPlan({ id: "P1", name: "Ana" });
  for (const page of plan.pages) page.body += " Isa, Rui e Léo sorriram.";
  const directed = directProof(
    plan,
    characters.map(({ name, gender }, i) => ({
      name,
      gender,
      id: "P" + (i + 1),
      role: "Personagem",
      appearance: "Teste",
      signature: "Teste",
    })),
  );
  const batches = [];
  let defect = false;
  const engine = createEngine("demo", async (url, { body }) => {
    if (url.endsWith("/images/edits")) {
      const slots = await Promise.all(
        body
          .getAll("image[]")
          .map(async (blob) => new Uint8Array(await blob.arrayBuffer())[3]),
      );
      batches.push(slots);
      for (let i = 1; i <= 4; i++)
        assert.ok(
          body
            .get("prompt")
            .includes("retrato aprovado exclusivamente de P" + i),
        );
      return Response.json({ data: [{ b64_json: ref(12).split(",")[1] }] });
    }
    return Response.json({
      output: [
        {
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                issues: [],
                critical: false,
                composition: true,
                faces: characters.map((_, i) => ({
                  id: "P" + (i + 1),
                  visible: true,
                  eyes: true,
                  hair: true,
                  skin: !(defect && i === 3),
                  features: true,
                })),
              }),
            },
          ],
        },
      ],
    });
  });
  for (let index = -1; index < 12; index++) {
    const answer = await engine.illustration(
      {
        brief,
        index,
        plan: directed,
        verifyCast: true,
        portraits: [8, 9, 10, 11].map(ref),
        anchor: index >= 0 ? ref(12) : undefined,
      },
      () => {},
      null,
      true,
    );
    assert.equal(answer.critical, false);
  }
  const faces = Array.from({ length: 12 }, (_, i) => i);
  assert.deepEqual(batches, [
    faces,
    ...Array.from({ length: 12 }, () => [...faces, 12]),
  ]);
  defect = true;
  const final = await engine.illustration(
    {
      brief,
      index: 11,
      plan: directed,
      portraits: [8, 9, 10, 11].map(ref),
      anchor: ref(12),
      verifyCast: true,
      baseArt: ref(13),
    },
    () => {},
    null,
    true,
  );
  assert.equal(final.critical, true);
  assert.match(final.visualReview[0], /P4.*skin/);
  assert.deepEqual(batches.slice(13), [
    [...faces, 13, 12],
    [...faces, 13, 12],
  ]);
});

test("E4 • as duas obras de exemplo preservam os nomes mapeados e o texto em qualquer idade", async () => {
  const { createCatalog } = await import("./catalog.mjs");
  const { editionPlan } = await import("./editions.mjs");
  const catalog = createCatalog(
    join(tmpdir(), "wp-e4-" + crypto.randomUUID()),
    "dist",
  );
  for (const item of await catalog.list()) {
    assert.equal(item.story.length, 12);
    const book = await prepareBook(
      { ...input, story: "catalog-" + item.id, edition: item.version },
      catalog,
    );
    const plan = editionPlan(book.edition, [
      { name: first.name, id: "P1" },
      { name: second.name, id: "P2" },
    ]);
    assert.equal(plan.pages.length, 12);
    assert.ok(
      book.edition.art[0] && book.edition.art[1] && book.edition.art[12],
    );
    assert.deepEqual(
      plan.pages.map((p) => p.body),
      item.story.map((line) =>
        line.replaceAll("{1}", first.name).replaceAll("{2}", second.name),
      ),
    );
    assert.ok(
      plan.pages.every(
        (p) =>
          p.body.includes(first.name) &&
          p.body.includes(second.name) &&
          !/Nina|Theo/.test(p.body),
      ),
    );
  }
  const fixed = async (age) => {
    const prepared = await prepareBook({
      ...input,
      age,
      story: "shelf-1",
      characters: [first],
    });
    const signal = new AbortController().signal,
      update = () => {},
      engine = {
        profile: async () => ({}),
        portrait: async () => "portrait",
        illustration: async () => ({ image: "cover", critical: false }),
      };
    await makePortraits(prepared, engine, update, signal);
    prepared.approvedAt = Date.now();
    await makeCover(prepared, engine, update, signal);
    return prepared.plan.pages.map((p) => p.body);
  };
  assert.deepEqual(await fixed(3), await fixed(10));
});

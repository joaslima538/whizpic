import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { createEngine, validateBrief } from "./engine.mjs";
import { createPilotServer } from "./index.mjs";
import { createProofs, proofScore } from "./proofs.mjs";
import { collectionPlan } from "./proof-story.mjs";

const jpeg = (n) =>
  "data:image/jpeg;base64," +
  Buffer.from([255, 216, 255, n, 255, 217]).toString("base64");
const child = { name: "Luísa", photos: [jpeg(1), jpeg(2)] };
const friend = { name: "Léo", photos: [jpeg(3)] };
const input = {
  sample: 1,
  style: "realista",
  product: "collection",
  consent: true,
  characters: [child],
};
const custom = {
  ...input,
  product: "custom",
  style: "digital",
  characters: [child, friend],
  premise:
    "Luísa e Léo encontram uma concha azul brilhante nas pedras da praia.",
};
const ok = {
  scene: true,
  eyes: true,
  skin: true,
  hair: true,
  names: true,
  family: true,
};
async function directory(t) {
  const dir = await mkdtemp(join(tmpdir(), "whiz-proof-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
function fake() {
  const edits = [];
  let reviews = 0;
  const engine = createEngine("test", async (url, { body }) => {
    const usage = { input_tokens: 23, output_tokens: 42 };
    if (url.endsWith("/images/edits")) {
      edits.push(body);
      return Response.json({
        usage,
        data: [{ b64_json: jpeg(10 + edits.length).split(",")[1] }],
      });
    }
    const name = JSON.parse(body).text.format.name;
    let value;
    if (name === "whizpic_reference")
      value = {
        usable: true,
        issue: "",
        appearance: "Íris castanhas",
        signature: "Cachos",
      };
    if (name === "whizpic_image_review")
      value =
        reviews++ === 0
          ? { issues: ["Corrigir cor da íris"], critical: true }
          : { issues: [], critical: false };
    if (name === "whizpic_image_review") {
      const cast = JSON.parse(JSON.parse(body).input[0].content[0].text).cast;
      value.composition = true;
      value.faces = cast.map(({ id }) => ({
        id,
        visible: true,
        hair: true,
        skin: true,
        features: true,
        eyes: !value.critical,
      }));
    }
    if (name === "whizpic_book") {
      value = collectionPlan({ id: "P1", name: child.name });
      value.title = "A concha";
      value.cast.push({ id: "P2", name: friend.name });
      for (const page of value.pages) page.body += " Léo sorriu.";
    }
    if (name === "whizpic_review") value = { issues: [], accepted: true };
    return Response.json({
      usage,
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(value) }] },
      ],
    });
  });
  return { engine, edits };
}
test("prova privada exige fotos distintas, consentimento, elenco e estilo adequados", async (t) => {
  const p = createProofs(await directory(t));
  const create = (i) => p.handle("POST", null, null, i);
  await assert.rejects(create({ ...input, consent: false }), /autorização/);
  await assert.rejects(create({ ...input, style: "3d" }), /opções/);
  await assert.rejects(
    create({ ...input, characters: [{ name: "Lia", photos: [] }] }),
    /foto autorizada/,
  );
  await assert.rejects(create({ ...custom, characters: [child] }), /elenco/);
  await assert.rejects(
    create({
      ...custom,
      characters: [child, { ...friend, photos: child.photos }],
    }),
    /diferente/,
  );
  assert.throws(() => validateBrief({ ...input, count: 12 }), /opções/);
  assert.throws(
    () =>
      validateBrief({
        ...custom,
        count: 4,
        style: "digital",
        audience: "6–10",
        tone: "Infantil",
      }),
    /opções/,
  );
});
for (const sample of [
  input,
  custom,
  { ...input, style: "digital" },
  { ...custom, style: "realista" },
])
  test(
    sample.product +
      " / " +
      sample.style +
      " · originais até a página 12, aprovação, custos, retomada e exclusão",
    async (t) => {
      const dir = await directory(t);
      const { engine, edits } = fake();
      let p = createProofs(dir, engine, () => () => {});
      let run = await p.handle("POST", null, null, sample);
      const get = (asset) => p.handle("GET", run.id, asset);
      const post = (body) =>
        p.handle("POST", run.id, null, { revision: run.revision, ...body });
      const generate = async (index) => {
        await post({ action: "generate", index });
        for (let n = 0; n < 100 && (await get("status")).stage; n++)
          await delay(5);
        run = await get();
        assert.ok(!run.error, run.error);
      };
      const review = async (index, values = ok) => {
        await post({
          action: "review",
          index,
          reviews: sample.characters.map(() => values),
        });
        run = await get();
      };
      await generate(-2);
      assert.equal(run.plan.pages.length, 12);
      for (const c of sample.characters) {
        assert.ok(run.plan.title.includes(c.name));
        assert.ok(run.plan.pages.every((s) => s.body.includes(c.name)));
      }
      await assert.rejects(post({ action: "generate", index: -1 }), /retratos/);
      for (const i of sample.characters.keys()) await generate(-3 - i);
      const versions = run.portraits.map((p) => p.version);
      await assert.rejects(
        post({ action: "approvePortraits", versions: [] }),
        /retrato/,
      );
      await post({ action: "approvePortraits", versions });
      run = await get();
      if (sample.product === "custom") {
        await generate(-5);
        await assert.rejects(
          post({ action: "generate", index: -1 }),
          /roteiro/,
        );
        await post({
          action: "choose",
          selected: "B",
          record: "Decisão 123",
          primaryCost: 10,
          alternateCost: 12,
        });
        run = await get();
        assert.equal(run.textModel, run.choice.alternate);
      }
      await generate(-1);
      await assert.rejects(post({ action: "generate", index: -3 }), /capa/);
      assert.equal(edits.length, 2 + sample.characters.length);
      assert.match(edits.at(-1).get("prompt"), /Corrigir cor da íris/);
      await review(-1, { ...ok, family: false });
      await assert.rejects(post({ action: "generate", index: 0 }), /família/);
      await review(-1);
      await generate(0);
      await assert.rejects(post({ action: "generate", index: -1 }), /Capa/);
      if (sample === input) {
        // Simulate a shutdown between two pages of the background batch.
        const before = edits.length;
        await post({ action: "batch" });
        p.stop();
        for (
          let n = 0;
          n < 250 && (await get("status")).stage !== "Na fila";
          n++
        )
          await delay(10);
        assert.equal(edits.length, before + 1);
        p = createProofs(dir, engine, () => () => {});
        await p.restore();
        for (let n = 0; n < 500 && (await get("status")).stage; n++)
          await delay(10);
        run = await get();
        assert.equal(run.stage, undefined);
        assert.equal(edits.length, before + 11);
      } else {
        for (let i = 1; i < 12; i++) await generate(i);
      }
      for (const edit of edits.slice(-12)) {
        const images = edit.getAll("image[]");
        const slots = await Promise.all(
          images.map(
            async (blob) => new Uint8Array(await blob.arrayBuffer())[3],
          ),
        );
        assert.deepEqual(
          slots,
          sample.product === "custom" ? [1, 3, 2, 11, 12, 14] : [1, 2, 11, 13],
        );
        assert.match(
          edit.get("prompt"),
          /retrato aprovado exclusivamente de P1/,
        );
        if (sample.product === "custom")
          assert.match(
            edit.get("prompt"),
            /retrato aprovado exclusivamente de P2/,
          );
      }
      const final = edits.at(-1);
      assert.equal(final.get("quality"), "high");
      assert.equal(final.get("input_fidelity"), "high");
      assert.match(
        final.get("prompt"),
        /De frente, plano próximo para comparar com a capa/,
      );
      const refs = await Promise.all(
        final
          .getAll("image[]")
          .map(async (img) => new Uint8Array(await img.arrayBuffer())[3]),
      );
      assert.deepEqual(
        refs,
        sample.product === "custom" ? [1, 3, 2, 11, 12, 14] : [1, 2, 11, 13],
      );
      for (let i = 0; i < 12; i++)
        await review(i, i < 2 ? { ...ok, hair: false } : ok);
      assert.equal(run.score.visual, false);
      await review(1);
      assert.equal(run.score.visual, true);
      await review(1, { ...ok, names: false });
      assert.equal(run.score.visual, false);
      await review(1);
      const cost = {
        text: 120,
        images: 1300,
        extras: 80,
        target: 1500,
        poses: true,
        record: "Teste 123",
      };
      await post({ action: "cost", cost });
      p = createProofs(dir, engine, () => () => {});
      run = await get();
      assert.equal(run.score.total, 1500);
      assert.equal(run.score.ready, true);
      const report = await get("report");
      assert.equal(
        report.usage.filter((c) => c.name === "images/edits").length,
        14 + sample.characters.length,
      );
      assert.equal(
        report.usage.filter((c) => c.name === "whizpic_reference" && c.repeat)
          .length,
        0,
      );
      assert.equal(
        report.usage.filter((c) => c.name === "images/edits" && c.repeat)
          .length,
        1,
      );
      assert.ok(report.usage.every((c) => c.usage.output_tokens === 42));
      assert.doesNotMatch(JSON.stringify(report), /data:image|Luísa|Léo/);
      await generate(2);
      const retry = (await get("report")).usage.at(-1);
      assert.equal(retry.attempt, 2);
      assert.equal(retry.repeat, true);
      assert.equal(run.cost, null);
      assert.equal(run.art[2].reviews, undefined);
      assert.equal(run.score.ready, false);
      await assert.rejects(post({ action: "review", revision: 1 }), /Reabra/);
      await p.handle("DELETE", run.id, null, { revision: run.revision });
      await assert.rejects(get(), /expirada/);
    },
  );
test("uma falha de nome ou reconhecimento em qualquer personagem impede o resultado", () => {
  const art = Object.fromEntries(
    Array.from({ length: 13 }, (_, i) => [i - 1, { reviews: [ok, ok] }]),
  );
  const run = {
    art,
    brief: custom,
    cost: { text: 1, images: 1, extras: 1, poses: true, target: 3 },
  };
  assert.ok(proofScore(run).ready);
  art[11].reviews[1] = { ...ok, family: false };
  assert.equal(proofScore(run).ready, false);
});
test("Rotas de prova são acessíveis somente a administradores", async (t) => {
  const server = createPilotServer({
    dataDirectory: await directory(t),
    studioSessions: true,
    engine: fake().engine,
    adminCode: "test-admin-local",
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const api = "http://127.0.0.1:" + server.address().port + "/api/";
  const guest = await fetch(api + "pilot/status");
  const cookie = guest.headers.get("set-cookie").split(";")[0];
  for (const url of [
    "admin/proofs",
    "admin/readiness",
    "admin/proofs/" + "a".repeat(36) + "/report",
  ]) {
    assert.equal((await fetch(api + url, { headers: { cookie } })).status, 401);
  }
});

test("falha na qualidade da foto interrompe o roteiro e preserva a medição sem duplicar a tarefa", async (t) => {
  let resolve;
  const deferred = new Promise((done) => {
    resolve = done;
  });
  let active = 0;
  const engine = createEngine("test", async () => {
    await deferred;
    return Response.json({
      usage: { input_tokens: 100 },
      output: [
        {
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                usable: false,
                issue: "Rosto encoberto.",
              }),
            },
          ],
        },
      ],
    });
  });
  const p = createProofs(await directory(t), engine, () => {
    active++;
    return () => active--;
  });
  const { id, revision } = await p.handle("POST", null, null, input);
  const generate = () =>
    p.handle("POST", id, null, { revision, index: -2, action: "generate" });
  await generate();
  await assert.rejects(generate(), (e) => e.status === 409);
  assert.equal(active, 1);
  resolve();
  for (let i = 0; i < 100 && active; i++) await delay(5);
  assert.equal(active, 0);
  const record = await p.handle("GET", id);
  assert.match(record.error, /encoberto/);
  assert.equal(record.plan, null);
  assert.equal(record.calls, 1);
  assert.equal((await p.handle("GET", id, "report")).error, undefined);
});

test("preparação calcula prazos a partir do último comprovante e protege registros contra alterações simultâneas", async (t) => {
  const { createReadiness } = await import("./readiness.mjs");
  const dir = await directory(t);
  const register = createReadiness(dir);
  const first = await register({
    revision: 0,
    records: { payment: "2026-12-10", other: "não salvar" },
  });
  assert.deepEqual(first.dates, []);
  assert.equal(first.records.other, undefined);
  const records = {
    payment: "2026-12-10",
    inputs: "2026-12-12",
    consents: "REF-123",
  };
  await assert.rejects(
    register({ revision: 0, records }),
    (e) => e.status === 409,
  );
  await assert.rejects(
    register({ revision: 1, records: { inputs: "2026-02-30" } }),
    /datas/,
  );
  await assert.rejects(
    register({ revision: 1, records: { owner: "https://example.org" } }),
    /códigos/,
  );
  await register({ revision: 1, records });
  const data = await createReadiness(dir)();
  assert.deepEqual(data.dates, [
    "2026-12-12",
    "2026-12-19",
    "2027-01-02",
    "2027-01-11",
  ]);
  assert.deepEqual(data.records, records);
});

test("contas individuais exigem segundo fator, recusam reutilização e encerram a sessão", async (t) => {
  const { TOTP, Secret } = await import("otpauth");
  const secret = new Secret({ size: 20 }).base32;
  const account = { user: "editor", code: "local-editor-synthetic", secret };
  const server = createPilotServer({
    dataDirectory: await directory(t),
    adminAccounts: JSON.stringify([account]),
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const api = "http://127.0.0.1:" + server.address().port + "/api/admin/";
  const login = (token) =>
    fetch(api + "session", {
      method: "POST",
      body: JSON.stringify({ user: account.user, code: account.code, token }),
      headers: { "Content-Type": "application/json" },
    });
  assert.equal((await login()).status, 401);
  const token = new TOTP({ secret }).generate();
  const result = await login(token);
  assert.equal(result.status, 200);
  assert.equal((await login(token)).status, 401);
  const headers = { cookie: result.headers.get("set-cookie").split(";")[0] };
  assert.equal((await fetch(api + "proofs", { headers })).status, 200);
  assert.equal(
    (await fetch(api + "session", { method: "DELETE", headers })).status,
    200,
  );
  assert.equal((await fetch(api + "proofs", { headers })).status, 401);
});

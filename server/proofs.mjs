import { guideVersion } from "./art-guide.mjs";
import { portrait, acceptPortraits, approvedImages } from "./portraits.mjs";
import { describeCast } from "./profiles.mjs";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { PilotError, validateBrief, containsName } from "./engine.mjs";
import { collectionPlan, directProof } from "./proof-story.mjs";
import { withUsage } from "./usage.mjs";

const day = 86400000;
const requireField = (condition, message) => {
  if (!condition) throw new PilotError(message);
};
const indices = Array.from({ length: 13 }, (_, i) => i - 1);
const checks = ["family", "eyes", "hair", "skin", "names", "scene"];
const consistent = (review) => review?.eyes && review.hair && review.skin;
const money = (value) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 100000000;

export function proofScore(run) {
  const people = run.brief.characters.map((_, p) => {
    const reviews = indices.map((i) => run.art[i]?.reviews?.[p]);
    return {
      pages: reviews.slice(1).filter(consistent).length,
      reviewed: reviews.filter(Boolean).length,
      cover: Boolean(consistent(reviews[0])),
      recognized: reviews.every((r) => r?.family),
      scene: reviews.every(
        (r) => r?.scene === true || (!run.guide && r?.scene === undefined),
      ),
      names: reviews.every((r) => r?.names),
    };
  });
  const all = people.every((p) => p.reviewed === 13);
  const visual =
    all &&
    people.every((p) => p.pages >= 11 && p.cover && p.recognized && p.names);
  const cost = run.cost;
  const total = cost ? cost.text + cost.images + cost.extras : null;
  return {
    people,
    all,
    visual,
    total,
    ready:
      visual &&
      people.every((p) => p.scene) &&
      Boolean(cost?.poses) &&
      total <= cost.target,
  };
}

function newProof(input) {
  const { product, style, sample, characters, consent, premise } = input || {};
  requireField(
    ["collection", "custom"].includes(product) && [1, 2, 3].includes(sample),
    "Selecione uma amostra e um produto.",
  );
  requireField(
    Array.isArray(characters) &&
      characters.length === (product === "collection" ? 1 : 2),
    "Confira o elenco da prova.",
  );
  const brief = {
    theme: "Aventura",
    audience: "6–10",
    tone: "Infantil",
    style,
    count: 12,
    consent,
    characters: characters.map((c) => ({
      name: typeof c?.name === "string" ? c.name.trim() : "",
      photos: c?.photos,
    })),
    premise:
      product === "collection"
        ? "Uma criança e uma concha luminosa devolvem as estrelas ao céu."
        : premise,
  };
  validateBrief(brief, true);
  const photos = brief.characters.flatMap((c) => c.photos);
  requireField(
    new Set(photos).size === photos.length,
    "Cada referência deve ser uma foto diferente.",
  );
  const created = Date.now();
  return {
    id: randomUUID(),
    product,
    sample,
    brief,
    created,
    expires: created + 7 * day,
    consentedAt: created,
    guide: guideVersion,
    portraits: [],
    revision: 1,
    usage: [],
    art: {},
    plan: null,
    cost: null,
  };
}

function summary(run) {
  const {
    id,
    revision,
    created,
    expires,
    product,
    sample,
    cost,
    consentedAt,
    brief,
    usage,
    art,
    error,
  } = run;
  return {
    id,
    revision,
    created,
    expires,
    product,
    sample,
    cost,
    consentedAt,
    style: brief.style,
    guide: run.guide,
    approvedAt: run.approvedAt,
    textModel: run.textModel,
    choice: run.choice,
    portraits: run.portraits?.map((p) => p && { version: p.version }),
    error,
    generated: Object.keys(art).length,
    calls: usage.length,
    score: proofScore(run),
  };
}

function evidence(run) {
  const pages = Object.fromEntries(
    Object.entries(run.art).map(([i, { file, ...entry }]) => [i, entry]),
  );
  return { ...summary(run), pages, usage: run.usage };
}

function review(run, { index, reviews }) {
  const art = run.art[index];
  requireField(indices.includes(index) && art, "Selecione uma imagem gerada.");
  requireField(
    Array.isArray(reviews) &&
      reviews.length === run.brief.characters.length &&
      reviews.every((row) =>
        checks.every((k) => typeof row?.[k] === "boolean"),
      ),
    "Avalie cada critério para cada personagem.",
  );
  const rows = reviews.map((row) =>
    Object.fromEntries(checks.map((k) => [k, row[k]])),
  );
  if (index === -1 && Object.keys(run.art).length > 1)
    throw new PilotError(
      "A capa já orientou o miolo. Crie uma nova prova para trocá-la.",
    );
  run.cost = null;
  art.reviews = rows;
  art.reviewedAt = Date.now();
}

function reconcile(run, { cost }) {
  requireField(
    proofScore(run).all,
    "Revise a capa e as 12 páginas antes de encerrar.",
  );
  requireField(
    ["text", "images", "extras", "target"].every((k) => money(cost?.[k])) &&
      cost.images > 0 &&
      (!run.choice ||
        cost.text + cost.extras >=
          run.choice.primaryCost + run.choice.alternateCost) &&
      cost.target > 0 &&
      typeof cost.record === "string" &&
      cost.record.trim().length >= 3 &&
      cost.record.length <= 100,
    "Confira os custos, incluindo ambos os roteiros quando comparados, a meta e a referência escrita.",
  );
  run.cost = {
    text: cost.text,
    images: cost.images,
    extras: cost.extras,
    target: cost.target,
    poses: cost.poses === true,
    record: cost.record.trim(),
    at: Date.now(),
  };
}

async function planProof(run, engine, update) {
  const profiles = await describeCast(run.brief, engine, update);
  const { plan, editorNotes, model } =
    run.product === "collection"
      ? { plan: collectionPlan(profiles[0]), editorNotes: [] }
      : await engine.plan(run.brief, update, null, true);
  requireField(
    plan.pages.length === 12 && typeof plan.cover === "object",
    "Faltou a direção de uma cena.",
  );
  const directed = directProof(plan, profiles);
  requireField(
    directed.title.length <= 140,
    "Roteiro com título muito longo. Tente novamente.",
  );
  const missing = directed.pages.findIndex((page) =>
    profiles.some((person) => !containsName(page.body, person.name)),
  );
  if (missing !== -1)
    throw new PilotError(
      "Nome ausente ou incorreto na página " +
        (missing + 1) +
        ". Gere novamente o roteiro.",
    );
  run.plan = directed;
  run.notes = editorNotes;
  run.textModel = model;
}

function checkTask(run, index) {
  if (index === -2) return requireField(!run.plan, "O roteiro já está pronto.");
  if (index === -5)
    return requireField(
      run.plan &&
        run.product === "custom" &&
        !run.alternative &&
        !run.art[-1] &&
        !run.choice,
      "Compare os roteiros antes da capa.",
    );
  if (index === -3 || index === -4)
    return requireField(
      run.plan && run.brief.characters[-3 - index] && !run.art[-1],
      "Personagem inválido ou capa já gerada.",
    );
  requireField(
    indices.includes(index) && run.plan,
    "Prepare o roteiro primeiro.",
  );
  if (!run.approvedAt && !run.art[-1])
    throw new PilotError("Aprove os retratos antes de gerar a capa.");
  if (run.alternative && !run.choice)
    throw new PilotError("Escolha o roteiro antes de gerar a capa.");
  if (index < 0)
    return requireField(
      Object.keys(run.art).length <= 1,
      "Capa já usada no miolo. Inicie outra prova.",
    );
  requireField(
    run.art[-1]?.reviews?.every(
      (r) => r.family && r.names && (!run.guide || r.scene) && consistent(r),
    ),
    "A família precisa reconhecer cada rosto e a equipe deve validar a capa.",
  );
}

// One private directory per specimen. No references or generated images in the
// public catalog. The server serializes mutations per book on this single pilot.
export function createProofs(directory, engine, reserve) {
  const root = join(directory, "proofs");
  const busy = new Map();
  const path = (id, file = "") => join(root, id, file);
  const media = async (id, file) =>
    "data:image/jpeg;base64," + (await readFile(path(id, file), "base64"));
  async function save(run) {
    const tmp = path(run.id, "pending");
    await writeFile(tmp, JSON.stringify(run), { mode: 0o600 });
    await rename(tmp, path(run.id, "run.json"));
  }
  async function load(id) {
    try {
      const run = JSON.parse(await readFile(path(id, "run.json"), "utf8"));
      if (run.expires > Date.now()) return run;
      if (!busy.has(id)) await rm(path(id), { recursive: true, force: true });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    throw new PilotError("Prova inexistente ou expirada.", 404);
  }
  async function list() {
    const ids = await readdir(root).catch((e) => {
      if (e.code === "ENOENT") return [];
      throw e;
    });
    const result = [];
    for (const id of ids.filter((id) => /^[a-f0-9-]{36}$/.test(id))) {
      try {
        result.push({ ...summary(await load(id)), stage: busy.get(id) });
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    return result.sort((a, b) => b.created - a.created);
  }

  async function generate(run, index, feedback) {
    const { id, brief, plan } = run;
    const update = (label) => busy.set(id, label);
    if (index === -2) return planProof(run, engine, update);
    if (index === -5) {
      update("Preparando a segunda versão com o mesmo pedido");
      const alt = await engine.comparePlan(brief, update);
      const directed = directProof(alt.plan, plan.cast);
      requireField(
        directed.title.length <= 140 &&
          alt.model !== run.textModel &&
          directed.pages.length === 12 &&
          directed.pages.every((p) =>
            plan.cast.every((c) => containsName(p.body, c.name)),
          ),
        "Confira o segundo roteiro e os nomes.",
      );
      run.alternative = {
        plan: directed,
        notes: alt.editorNotes,
        model: alt.model,
      };
      return;
    }
    if (index === -3 || index === -4) {
      const slot = -3 - index;
      const result = await portrait(
        engine,
        brief.characters[slot],
        plan.cast[slot],
        brief.style,
        update,
      );
      run.portraits ??= [];
      run.guide = guideVersion;
      run.portraits[slot] = result;
      delete run.approvedAt;
      return;
    }
    const cover = index === -1;
    const answer = await engine.illustration(
      {
        brief,
        plan,
        index,
        feedback,
        portraits: run.guide ? approvedImages(run) : undefined,
        anchor: cover ? undefined : await media(id, run.art[-1].file),
      },
      update,
      null,
      true,
    );
    const file = randomUUID() + ".jpg";
    const old = run.art[index];
    await writeFile(
      path(id, file),
      Buffer.from(answer.image.split(",")[1], "base64"),
      { mode: 0o600 },
    );
    run.art[index] = {
      file,
      attempt: (old?.attempt || 0) + 1,
      created: Date.now(),
      issues: answer.visualReview,
      critical: answer.critical,
    };
    run.cost = null;
    return old?.file;
  }

  async function handle(method, id, asset, input) {
    if (!id) {
      if (method === "GET") return list();
      requireField(method === "POST", "Método inválido.");
      const run = newProof(input);
      await mkdir(path(run.id), { recursive: true, mode: 0o700 });
      await save(run);
      return summary(run);
    }
    if (method === "GET") {
      const run = await load(id);
      if (asset === "report") {
        const report = evidence(run);
        // Editorial text may quote the brief. Keep it out of the usage export.
        delete report.error;
        for (const item of Object.values(report.pages)) delete item.issues;
        return report;
      }
      if (asset === "status") return { ...summary(run), stage: busy.get(id) };
      if (asset !== undefined) {
        const item = indices.includes(Number(asset)) && run.art[asset];
        requireField(item, "Imagem indisponível.");
        return { image: await media(id, item.file) };
      }
      return {
        ...summary(run),
        portraits: run.portraits,
        alternative: run.alternative,
        brief: run.brief,
        plan: run.plan,
        notes: run.notes,
        art: evidence(run).pages,
        stage: busy.get(id),
      };
    }
    if (busy.has(id))
      throw new PilotError(
        "Esta prova foi atualizada ou está em andamento. Reabra a prova.",
        409,
      );
    busy.set(id, "Salvando");
    let queued = false;
    try {
      const run = await load(id);
      if (run.revision !== input?.revision)
        throw new PilotError("Reabra a prova antes de editar.", 409);
      if (method === "DELETE") {
        await rm(path(id), { recursive: true, force: true });
        return { deleted: true };
      }
      requireField(method === "POST" && !asset, "Método inválido.");
      const { action, index, feedback = "" } = input;
      if (action === "generate") {
        checkTask(run, index);
        requireField(
          typeof feedback === "string" && feedback.length <= 500,
          "Ajuste muito longo.",
        );
        const release = reserve();
        queued = true;
        busy.set(id, "Preparando a geração");
        delete run.error;
        run.revision++;
        // Save results even if the browser closed, and retain usage on failure.
        withUsage(run.usage, index, () => generate(run, index, feedback))
          .catch((error) => {
            run.error =
              error instanceof PilotError
                ? error.message
                : "Falha de geração. Confira a configuração e tente novamente.";
          })
          .then(async (old) => {
            if (index !== -2) run.cost = null;
            await save(run);
            if (old) await rm(path(id, old), { force: true });
          })
          .catch(() =>
            console.error("Falha ao persistir uma prova do Marco 2."),
          )
          .finally(() => {
            busy.delete(id);
            release();
          });
        return { started: true };
      }
      if (action === "approvePortraits") {
        requireField(!run.art[-1], "A capa já usa estes retratos.");
        run.approvedAt = acceptPortraits(
          run.portraits,
          input.versions,
          run.brief.characters.length,
        );
      } else if (action === "choose") {
        const { selected, record, primaryCost, alternateCost } = input;
        requireField(
          run.alternative &&
            !run.choice &&
            !run.art[-1] &&
            ["A", "B"].includes(selected) &&
            typeof record === "string" &&
            record.trim().length >= 3 &&
            record.length <= 100 &&
            money(primaryCost) &&
            money(alternateCost) &&
            primaryCost > 0 &&
            alternateCost > 0,
          "Registre a escolha, os custos e a referência escrita.",
        );
        run.choice = {
          selected,
          record: record.trim(),
          primary: run.textModel,
          alternate: run.alternative.model,
          primaryCost,
          alternateCost,
          at: Date.now(),
        };
        if (selected === "B") {
          const { plan, notes, textModel: model } = run;
          run.plan = run.alternative.plan;
          run.notes = run.alternative.notes;
          run.textModel = run.alternative.model;
          run.alternative = { plan, notes, model };
        }
      } else if (action === "review") review(run, input);
      else if (action === "cost") reconcile(run, input);
      else throw new PilotError("Ação inválida.");
      run.revision++;
      await save(run);
      return summary(run);
    } finally {
      if (!queued) busy.delete(id);
    }
  }
  return { list, handle };
}

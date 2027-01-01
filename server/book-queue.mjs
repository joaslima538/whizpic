import { randomUUID } from "node:crypto";
import { PilotError, cancellable } from "./engine.mjs";
import {
  prepareBook,
  validateVolume,
  makePortraits,
  makeCover,
  makePages,
} from "./book-preview.mjs";
import { shelfPath } from "./editions.mjs";
import { acceptPortraits } from "./portraits.mjs";
import { withUsage } from "./usage.mjs";
import { guideVersion } from "./art-guide.mjs";
import { day } from "./vault.mjs";

import { currentVersion as legalVersion } from "./legal.mjs";
export const bookId = (id) => "book:" + id;
export const requireValue = (ok, message, status = 400) => {
  if (!ok) throw new PilotError(message, status);
};
export const unavailable = () =>
  new PilotError("Livro indisponível ou expirado.", 404);
const lease = 60000;
function contact(input) {
  const { guardian, email, phone } = input || {};
  requireValue(
    typeof guardian === "string" &&
      guardian.trim().length >= 2 &&
      guardian.length <= 90 &&
      typeof email === "string" &&
      email.length <= 180 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      typeof phone === "string" &&
      phone.length <= 30 &&
      /^[+() .0-9-]+$/.test(phone) &&
      /^(?:55)?[1-9]\d{9,10}$/.test(phone.replace(/\D/g, "")),
    "Confira o nome, e-mail e WhatsApp do responsável.",
  );
  return {
    guardian: guardian.trim(),
    email: email.trim().toLowerCase(),
    phone: phone.replace(/\D/g, ""),
  };
}

export function createQueue({
  db,
  catalog,
  engine,
  reserve,
  log,
  retryDelay = 2500,
  onPreview,
}) {
  const active = new Map();
  let stopped = false,
    checking = false;
  async function find(id, owner) {
    const row = await db.get(bookId(id), owner);
    if (!row || (row.expires && row.expires <= Date.now())) throw unavailable();
    return row;
  }
  const limit = async () => (await db.get("preview-limit"))?.body.limit ?? 3;
  const used = (j) => j.generations ?? 1 + j.retried.length;
  async function charge(j) {
    requireValue(
      used(j) < (await limit()),
      "Você atingiu o limite de gerações desta prévia.",
      429,
    );
    j.generations = used(j) + 1;
  }
  async function submit(owner, input, draft = false) {
    requireValue(
      input && typeof input === "object",
      "Confira os dados da prévia.",
    );
    const existing = input.id ? await find(input.id, owner) : null;
    const previous = existing?.body;
    if (existing) {
      requireValue(
        existing.rev === input.revision &&
          !previous.delivered &&
          !previous.full &&
          !previous.demo &&
          !previous.order &&
          previous.state !== "running",
        "Este livro mudou. Reabra em Meus livros.",
        409,
      );
      if (draft)
        requireValue(
          previous.state === "draft",
          "Esta prévia já foi iniciada.",
          409,
        );
      if (previous.state !== "draft")
        requireValue(
          previous.book.story === input.story,
          "Inicie outra criação para mudar de história.",
          409,
        );
    }
    const who = contact(input.contact);
    requireValue(
      input.legal === legalVersion,
      "Atualize a página para conferir o aviso de privacidade.",
    );
    const book = await prepareBook(input, catalog, draft);
    if (book.source) book.source.pdf = book.source.pdf.toString("base64");
    const created = previous?.created ?? Date.now();
    const id = previous?.id ?? randomUUID();
    const receipt = {
      ...who,
      at: Date.now(),
      version: legalVersion,
      purpose: "Criar e guardar o livro e a prévia com as fotos autorizadas",
      granted: input.consent === true,
    };
    if (previous && previous.state !== "draft") await charge(previous);
    const row = {
      rev: existing?.rev,
      id: bookId(id),
      kind: "book",
      owner,
      expires: created + 30 * day,
      body: {
        id,
        created,
        book,
        receipt,
        reminder: ["email", "whatsapp", "both"].includes(input.reminder)
          ? input.reminder
          : "off",
        reminderAt: Date.now(),
        // Scope the contact to the private library. An unverified address
        // alone never grants read access or joins two families.
        account: db.derive(JSON.stringify(["email", owner, who.email])),
        guide: guideVersion,
        state: "draft",
        generations: draft
          ? 0
          : previous?.state === "draft"
            ? 1
            : (previous?.generations ?? 1),
        usage: previous?.usage ?? [],
        history: previous?.history ?? [],
        retried: [],
        attempts: 0,
        coverAttempts: 0,
      },
    };
    if (draft) await db.put(row);
    else await enqueue(row, "portraits");
    return { id, revision: row.rev };
  }
  async function enqueue(row, mode, retry) {
    const j = row.body;
    delete j.cents;
    Object.assign(j, {
      state: "running",
      mode,
      retry,
      failures: 0,
      stage: "Na fila de criação",
      error: undefined,
    });
    row.due = Date.now();
    await db.put(row);
    void wake();
  }
  async function full(row) {
    const j = row.body;
    requireValue(engine, "Serviço de criação indisponível.", 503);
    requireValue(
      ["done", "fullPaused"].includes(j.state) &&
        !j.delivered &&
        j.coverApprovedAt &&
        j.book?.approvedAt &&
        j.result?.pages.length >= 2 &&
        j.result.names,
      "Crie e aprove uma prévia de 12 páginas antes de liberar.",
      409,
    );
    requireValue(
      !j.order || j.order.status === "paid",
      "O pagamento ainda não foi confirmado.",
      409,
    );
    validateVolume(j.book.plan, j.book.cast);
    j.full = true;
    await enqueue(row, "full");
  }
  async function advance(owner, id, step, input) {
    const row = await find(id, owner),
      j = row.body,
      b = j.book;
    if (step === "pages") {
      requireValue(
        input?.generation === undefined || input.generation === used(j),
        "Confira a versão atual da capa.",
        409,
      );
      requireValue(
        input?.approved === true,
        "Confira a capa antes de continuar.",
      );
      requireValue(
        ["cover", "paused"].includes(j.state),
        "Essa etapa já foi iniciada.",
        409,
      );
      requireValue(j.attempts++ < 3, "Limite de tentativas atingido.", 429);
      j.coverApprovedAt ??= Date.now();
      await enqueue(row, step);
    } else {
      requireValue(
        j.state === "portraits",
        "Os retratos ainda não estão disponíveis.",
        409,
      );
      if (step === "confirm") {
        const { person, version, approved } = input || {};
        requireValue(
          Number.isInteger(person) &&
            b.portraits[person]?.version === version &&
            typeof version === "string" &&
            typeof approved === "boolean",
          "Confira o retrato atual.",
        );
        if (approved) b.portraits[person].confirmedAt = Date.now();
        else delete b.portraits[person].confirmedAt;
        await db.put(row);
        return { id, revision: row.rev };
      }
      if (step === "portrait") {
        const i = input?.person;
        requireValue(
          Number.isInteger(i) &&
            b.portraits[i] &&
            b.portraits[i].version === input.version,
          "Confira o retrato.",
        );
        requireValue(
          !j.retried.includes(i),
          "Troque a foto para tentar outra vez.",
          429,
        );
        await charge(j);
        delete b.approvedAt;
        j.retried.push(i);
        await enqueue(row, "portraits", i);
      } else {
        requireValue(
          j.coverAttempts++ < 3,
          "Limite de tentativas atingido.",
          429,
        );
        b.approvedAt = acceptPortraits(
          b.portraits,
          input?.versions,
          b.brief.characters.length,
        );
        for (const p of b.portraits) p.confirmedAt ??= b.approvedAt;
        await enqueue(row, "cover");
      }
    }
    return { id };
  }
  async function status(owner, id, seen) {
    const { body: j, rev } = await find(id, owner);
    if (seen.has("generation"))
      requireValue(
        Number(seen.get("generation")) === used(j),
        "A prévia mudou em outro aparelho. Reabra em Meus livros.",
        409,
      );
    const result = j.result && {
      title: j.result.title,
      price: j.result.price,
      dedication: j.result.dedication,
      names: j.result.names,
      originals: seen.has("cover")
        ? undefined
        : j.book?.edition?.art ||
          Array.from({ length: 13 }, (_, i) => shelfPath(j.book?.story, i - 1)),
      cover: seen.has("cover") ? undefined : j.result.cover,
      pages: j.result.pages.slice(
        /^(?:[1-9]|1[0-2])$/.test(seen.get("pages"))
          ? Number(seen.get("pages"))
          : 0,
      ),
    };
    const portraits =
      j.state === "portraits"
        ? j.book.portraits.map((p, i) => ({
            ...p,
            retried: j.retried.includes(i),
          }))
        : undefined;
    return {
      state: j.state,
      full: j.full,
      ordered: !!j.order || !!j.demo,
      assessment: j.assessment,
      revision: rev,
      generation: used(j),
      limit: await limit(),
      delivered: !!j.delivered,
      stage: active.get(j.id)?.stage || j.stage,
      error: j.error,
      result,
      portraits,
    };
  }
  async function processRow(row) {
    const j = row.body,
      mode = j.mode;
    const retry = j.retry;
    const ctrl = new AbortController(),
      { signal } = ctrl;
    const work = { ctrl, stage: "Preparando a história" };
    active.set(j.id, work);
    const update = (stage) => {
      work.stage = stage;
    };
    const checkpoint = async () => {
      signal.throwIfAborted();
      row.due = Date.now() + lease;
      await db.put(row);
    };
    const timer = setInterval(() => {
      db.query(
        "UPDATE wp_private SET due=$1 WHERE id=$2 AND due>0 AND rev=$3",
        [Date.now() + lease, row.id, row.rev],
      ).catch(() => ctrl.abort());
    }, lease / 3).unref();
    const started = Date.now();
    const operation =
      mode === "cover"
        ? "bookCover"
        : mode === "full"
          ? "bookFull"
          : mode === "pages"
            ? "bookPages"
            : "bookPortrait";
    const previous = j.history.at(-1);
    if (previous && !previous.status) previous.status = "interrupted";
    const stage = { operation, started, number: j.failures + 1 };
    j.history.push(stage);
    try {
      const book = j.book;
      if (book.source && typeof book.source.pdf === "string")
        book.source.pdf = Buffer.from(book.source.pdf, "base64");
      const save = async () => {
        if (book.source?.pdf && Buffer.isBuffer(book.source.pdf))
          book.source.pdf = book.source.pdf.toString("base64");
        await checkpoint();
      };
      await cancellable(signal, () =>
        withUsage(
          j.usage,
          mode === "full" ? "page-" + (j.result.pages.length + 1) : mode,
          async () => {
            if (mode === "portraits") {
              await makePortraits(
                book,
                engine,
                update,
                signal,
                retry,
                async () => {
                  delete j.retry;
                  await save();
                },
              );
            } else if (mode === "cover")
              j.result = await makeCover(book, engine, update, signal, save);
            else
              await makePages(
                book,
                j.result,
                engine,
                update,
                signal,
                save,
                mode === "full" ? Math.min(12, j.result.pages.length + 1) : 2,
              );
          },
          (book.trace ??= []),
        ),
      );
      const more = mode === "full" && j.result.pages.length < 12;
      j.state = more
        ? "running"
        : mode === "full"
          ? "complete"
          : mode === "pages"
            ? "done"
            : mode;
      j.stage = more
        ? "Ilustrando página " + (j.result.pages.length + 1) + " de 12"
        : "";
      j.failures = 0;
      row.due = more ? Date.now() : 0;
      stage.status = "completed";
    } catch (e) {
      if (signal.aborted || e.status === 409) return;
      if (Buffer.isBuffer(j.book.source?.pdf))
        j.book.source.pdf = j.book.source.pdf.toString("base64");
      const transient =
        e.retryable !== false && [429, 502, 503, 504].includes(e.status);
      stage.status = "failed";
      if (transient && ++j.failures < 3) {
        j.stage = "Serviço ocupado. Tentando de novo…";
        row.due = Date.now() + retryDelay * 2 ** (j.failures - 1);
      } else {
        j.state =
          mode === "full"
            ? "fullPaused"
            : mode === "pages"
              ? "paused"
              : mode === "portraits" && retry === undefined
                ? "failed"
                : "portraits";
        j.error =
          e instanceof PilotError && e.status === 400
            ? e.message
            : "Não foi possível concluir esta etapa. Tente novamente.";
        row.due = 0;
      }
    } finally {
      clearInterval(timer);
      active.delete(j.id);
    }
    if (signal.aborted) return;
    stage.elapsedMs = Date.now() - started;
    if (j.state === "done") j.previewAt = Date.now();
    await db.put(row);
    if (j.state === "done" && j.reminder && j.reminder !== "off")
      await onPreview?.(j.id);
    await log("jobs", { operation, status: stage.status });
  }
  async function wake() {
    if (stopped || checking || !engine) return;
    checking = true;
    try {
      const now = Date.now();
      const pending = await db.query(
        "SELECT id FROM wp_private WHERE kind='book' AND due>0 AND due<=$1 AND (expires=0 OR expires>$1) ORDER BY due LIMIT 2",
        [now],
      );
      for (const { id } of pending) {
        const row = await db.get(id);
        if (
          stopped ||
          !row ||
          !row.due ||
          row.due > now ||
          active.has(row.body.id)
        )
          continue;
        const j = row.body;
        const units =
          j.mode === "portraits"
            ? j.retry === undefined
              ? j.book.brief.characters.length
              : 1
            : j.mode === "cover"
              ? 1
              : Math.max(1, 2 - j.result.pages.length);
        const release = reserve(units);
        if (!release) break;
        row.due = Date.now() + lease;
        try {
          await db.put(row);
        } catch (e) {
          release();
          if (e.status !== 409) throw e;
          continue;
        }
        void processRow(row)
          .catch((e) => {
            if (e.status !== 409)
              console.error("Falha ao salvar etapa da fila.");
          })
          .finally(() => {
            release();
            void wake();
          });
      }
    } catch (e) {
      if (!stopped)
        console.error(
          "Fila de livros temporariamente indisponível.",
          e.code || e.name,
        );
    } finally {
      checking = false;
    }
  }
  const timer = setInterval(
    wake,
    Math.max(50, Math.min(1500, retryDelay)),
  ).unref();
  function cancel(id) {
    active.get(id)?.ctrl.abort();
  }
  function stop() {
    stopped = true;
    clearInterval(timer);
    for (const id of active.keys()) cancel(id);
  }
  return { limit, find, submit, full, advance, status, stop, wake, cancel };
}

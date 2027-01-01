import { day, token } from "./vault.mjs";
import { volumePDF } from "./volume-pdf.mjs";
import { bookId, requireValue, unavailable } from "./book-queue.mjs";
import { PilotError } from "./engine.mjs";
import { timingSafeEqual } from "node:crypto";

async function previewPDF(j, res) {
  const { default: PDFDocument } = await import("pdfkit");
  const pdf = new PDFDocument({
    size: "A4",
    margin: 42,
    info: { Title: "WhizPic - Prévia" },
  });
  res.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="whizpic-previa.pdf"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  pdf.on("error", () => res.destroy());
  pdf.pipe(res);
  for (const [i, s] of [
    { image: j.result.cover, heading: j.result.title },
    ...j.result.pages,
  ].entries()) {
    if (i) pdf.addPage();
    pdf
      .font("Helvetica-Bold")
      .fillColor("#432779")
      .fontSize(21)
      .text(s.heading, { align: "center" });
    pdf.image(Buffer.from(s.image.split(",")[1], "base64"), 42, 146, {
      fit: [511, 430],
      align: "center",
      valign: "center",
    });
    pdf
      .font("Helvetica")
      .fillColor("#302748")
      .fontSize(14)
      .text(s.body || "", 42, 593, { width: 511, align: "center" });
    pdf
      .fontSize(10)
      .text("WHIZPIC   /   PRÉVIA   /   " + (i || "CAPA"), 42, 780, {
        align: "center",
      });
  }
  pdf.end();
}

export function createFamily({
  db,
  queue,
  json,
  readBody,
  session,
  startSession,
  persistentData,
  onErase,
  backup,
}) {
  const device = (id) => "device:" + db.derive("device:" + id);
  async function owner(id) {
    if (!id) return "";
    if (await db.get("revoked:" + db.derive(id))) return "";
    const link = await db.get(device(id));
    return link
      ? link.expires > Date.now()
        ? link.owner
        : ""
      : db.derive("owner:" + id);
  }
  async function disconnect(guest, user) {
    const id = device(guest);
    const row = await db.get(id);
    if (row) {
      await backup?.tombstone(id);
      await db.remove(id, user);
    }
    const blocked = "revoked:" + db.derive(guest);
    await backup?.tombstone(blocked);
    if (!(await db.get(blocked)))
      await db.put({
        id: blocked,
        kind: "revocation",
        owner: "",
        expires: Date.now() + 30 * day,
        body: {},
      });
  }
  const expiry = async () => (await db.get("policy"))?.body.days || 90;
  async function erase(id, user) {
    const row = await queue.find(id, user);
    queue.cancel(id);
    // This tombstone is applied after restoring an older archive.
    await backup?.tombstone(bookId(id));
    await db.audit("titular", "exclusao", id);
    await db.remove(row.id, user);
    await onErase?.(row.body);
    await backup?.tombstone("watch:" + id);
    await db.remove("watch:" + id, "");
    if (
      !(
        await db.query(
          "SELECT id FROM wp_private WHERE owner=$1 AND kind='book' LIMIT 1",
          [user],
        )
      ).length
    ) {
      await db.query(
        "DELETE FROM wp_private WHERE owner=$1 AND kind IN ('access','device')",
        [user],
      );
    }
    return { deleted: true, revokedAt: Date.now() };
  }
  async function clean(now = Date.now()) {
    const days = await expiry();
    const expired = await db.query(
      "SELECT id,owner,kind FROM wp_private WHERE expires>0 AND expires<=$1",
      [now],
    );
    for (const row of expired) {
      if (row.kind === "book") {
        queue.cancel(row.id.slice(5));
        const expiredBook = await db.get(row.id);
        if (expiredBook) await onErase?.(expiredBook.body);
        await db.remove("watch:" + row.id.slice(5), "");
        await backup?.tombstone(row.id);
        await db.audit("sistema", "exclusao", row.id.slice(5));
      }
      await db.query(
        "DELETE FROM wp_private WHERE id=$1 AND expires>0 AND expires<=$2",
        [row.id, now],
      );
    }
    const delivered = await db.query(
      "SELECT id FROM wp_private WHERE kind='book' AND expires=0",
    );
    for (const { id } of delivered) {
      const row = await db.get(id);
      const j = row?.body;
      if (!j?.delivered || j.purged || j.delivered + days * day > now) continue;
      // Completed pages belong to the delivered book. Remove all generation inputs.
      await backup?.tombstone("originals:" + row.id);
      delete j.book;
      j.purged = now;
      await db.put(row);
      await db.audit("sistema", "originais removidos", j.id);
    }
    await db.query(
      "DELETE FROM wp_private WHERE kind IN ('device','access') AND NOT EXISTS (SELECT 1 FROM wp_private b WHERE b.owner=wp_private.owner AND b.kind='book')",
    );
  }
  async function books(user, staff = false) {
    const ids = await db.query(
      "SELECT id FROM wp_private WHERE kind='book' AND (expires=0 OR expires>$1)" +
        (staff ? "" : " AND owner=$2") +
        " ORDER BY expires DESC LIMIT 100",
      staff ? [Date.now()] : [Date.now(), user],
    );
    const rows = [];
    for (const { id } of ids) {
      const row = await db.get(id, staff ? undefined : user);
      if (!row) continue;
      const j = row.body;
      const info = {
        id: j.id,
        created: j.created,
        state: j.state,
        pageCount: j.result?.pages.length || 0,
        full: j.full,
        demo: j.demo,
        eligible:
          !j.demo &&
          !!j.result?.names &&
          (!j.order || j.order.status === "paid"),
        payment: j.order && {
          status: j.order.status,
          total: j.order.quote.total,
          format: j.order.quote.format,
          method: j.order.quote.method,
          copies: j.order.quote.copies,
          mode: j.order.mode,
          ref: j.order.ref,
        },
        expires: row.expires,
        delivered: j.delivered,
        purged: j.purged,
      };
      rows.push(
        staff
          ? {
              ...info,
              scores: j.full
                ? j.result.names.map((_, p) => {
                    const ok = (i) =>
                      j.assessment?.[p + "-" + i]?.every(Boolean);
                    return {
                      cover: !!ok(0),
                      pages: Array.from({ length: 12 }, (_, i) => i + 1).filter(
                        ok,
                      ).length,
                    };
                  })
                : undefined,
              notifications: (await db.get("watch:" + j.id))?.body,
              account: (j.account || row.owner).slice(0, 12),
              calls: j.usage.length,
              cents: j.cents,
              duration: j.history.reduce((a, h) => a + (h.elapsedMs || 0), 0),
              attempts: j.history.length,
            }
          : {
              ...info,
              name:
                j.book?.brief.characters[0]?.name ||
                (j.demo ? "Lia" : undefined),
              title: j.result?.title || "Minha aventura",
              story: j.book?.story,
              hasCover: Boolean(j.result?.cover),
              consent: j.receipt.at,
              version: j.receipt.version,
            },
      );
    }
    return rows;
  }
  async function admin(req, res, account, path) {
    const { user, role } = account;
    if (req.method === "GET" && path === "/api/admin/queue") {
      const events =
        role === "admin"
          ? await db.query(
              "SELECT * FROM wp_private WHERE kind='event' ORDER BY expires DESC LIMIT 40",
            )
          : [];
      return json(res, 200, {
        database: db.mode,
        persistentData,
        days: await expiry(),
        limit: await queue.limit(),
        books: await books(null, true),
        events: events.map((r) => db.decode(r).body),
        backup: backup?.status,
      });
    }
    requireValue(req.method === "POST", "Método inválido.", 405);
    const input = await readBody(req, 2048);
    if (path === "/api/admin/preview-limit") {
      requireValue(role === "admin", "Acesso restrito.", 403);
      const limit = input?.limit;
      requireValue(
        Number.isInteger(limit) && limit >= 1 && limit <= 10,
        "Informe de 1 a 10 gerações.",
      );
      const setting = (await db.get("preview-limit")) || {
        id: "preview-limit",
        kind: "setting",
      };
      setting.body = { limit };
      await db.put(setting);
      await db.audit(user, "limite por prévia", String(limit));
      return json(res, 200, { limit });
    }
    if (path === "/api/admin/retention") {
      requireValue(role === "admin", "Acesso restrito.", 403);
      const days = input?.days;
      requireValue(
        Number.isInteger(days) && days >= 1 && days <= 365,
        "Informe de 1 a 365 dias.",
      );
      const policy = (await db.get("policy")) || {
        id: "policy",
        kind: "setting",
      };
      policy.body = { days };
      await db.put(policy);
      await db.audit(user, "retenção em dias", String(days));
      await clean();
      return json(res, 200, { days });
    }
    const row = await queue.find(input?.id);
    const j = row.body;
    if (input.action === "full") {
      requireValue(role === "admin", "Acesso restrito.", 403);
      await queue.full(row);
      await db.audit(user, "livro completo de teste", j.id);
      return json(res, 202, { ok: true });
    }
    if (input.action === "delivery") {
      requireValue(
        ["admin", "production"].includes(role),
        "Acesso restrito.",
        403,
      );
      requireValue(
        j.state === "complete" && !j.demo && !j.delivered,
        "Livro incompleto ou entrega já registrada.",
        409,
      );
      requireValue(
        typeof input.reference === "string" &&
          /^[\w-]{3,60}$/.test(input.reference),
        "Informe a referência da entrega.",
      );
      j.delivered = Date.now();
      j.deliveryRef = input.reference;
      row.expires = 0;
    } else if (input.action === "cost") {
      requireValue(
        role === "admin" &&
          Number.isSafeInteger(input.cents) &&
          input.cents >= 0 &&
          input.cents <= 100000000,
        "Custo inválido ou acesso restrito.",
        403,
      );
      requireValue(j.state !== "running", "Aguarde o fim da geração.", 409);
      j.cents = input.cents;
    } else if (input.action === "report" && role === "admin") {
      await db.audit(user, "relatório de uso", j.id);
      return json(res, 200, {
        id: j.id,
        guide: j.guide,
        editorial: j.book?.editorialVersion,
        order: j.order && {
          quote: j.order.quote,
          status: j.order.status,
          history: j.order.history,
          accepted: j.order.accepted,
          paidAt: j.order.paidAt,
          mode: j.order.mode,
          gatewayId: j.order.gatewayId,
        },
        notifications: (await db.get("watch:" + j.id))?.body,
        edition: j.book?.edition?.version,
        checks: j.book?.checks,
        assessment: j.assessment,
        usage: j.usage,
        history: j.history,
        cents: j.cents,
        consent: {
          at: j.receipt.at,
          version: j.receipt.version,
          purpose: j.receipt.purpose,
        },
        confirmedAt: j.book?.portraits?.map((p) => p.confirmedAt),
        approvedAt: j.book?.approvedAt,
        coverApprovedAt: j.coverApprovedAt,
      });
    } else throw new PilotError("Acesso restrito.", 403);
    await db.put(row);
    await db.audit(user, input.action, j.id);
    return json(res, 200, { ok: true });
  }
  async function handle(req, res, path) {
    const guest = session(req, "guest");
    const user = await owner(guest);
    const send = (v) => json(res, 200, v);
    if (path === "/api/family/draft" && req.method === "POST") {
      const input = await readBody(req, 12500000);
      const account = guest
        ? user
        : await owner(startSession(req, res, "guest"));
      requireValue(account, "Sessão expirada.", 401);
      if (!input?.id) {
        const entries = await db.query(
          "SELECT id FROM wp_private WHERE kind='book' AND owner=$1 LIMIT 30",
          [account],
        );
        requireValue(entries.length < 30, "Sua estante está cheia.", 429);
      }
      return send(await queue.submit(account, input, true));
    }
    if (path === "/api/family/books" && req.method === "GET") {
      return send({
        books: user ? await books(user) : [],
        temporary: db.mode === "SQLite" && !persistentData,
      });
    }
    if (req.method === "POST" && path === "/api/family/login") {
      const { code } = await readBody(req, 512);
      requireValue(
        typeof code === "string" && /^[\w-]{32}$/.test(code),
        "Chave inválida.",
        401,
      );
      const link = await db.get("access:" + db.derive(code));
      requireValue(
        link && link.expires > Date.now(),
        "Chave inválida ou expirada.",
        401,
      );
      requireValue(
        !user || user === link.owner || !(await books(user)).length,
        "Saia da estante atual antes de entrar em outra.",
        409,
      );
      const id = startSession(req, res, "guest");
      await db.put({
        id: device(id),
        kind: "device",
        owner: link.owner,
        expires: Date.now() + 30 * day,
        body: {},
      });
      return send({ ok: true });
    }
    requireValue(user, "Sessão expirada.", 401);
    if (path === "/api/family/access" && req.method === "POST") {
      await readBody(req, 512);
      requireValue((await books(user)).length, "Crie um livro primeiro.");
      const code = token();
      for (const { id } of await db.query(
        "SELECT id FROM wp_private WHERE kind='access' AND owner=$1",
        [user],
      ))
        await backup?.tombstone(id);
      await db.query(
        "DELETE FROM wp_private WHERE kind='access' AND owner=$1",
        [user],
      );
      await db.put({
        id: "access:" + db.derive(code),
        kind: "access",
        owner: user,
        expires: Date.now() + 30 * day,
        body: {},
      });
      return send({ code });
    }
    if (req.method === "POST" && path === "/api/family/logout") {
      await readBody(req, 512);
      await disconnect(guest, user);
      res.setHeader(
        "Set-Cookie",
        "whiz_guest=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/",
      );
      return send({ ok: true });
    }
    if (req.method === "DELETE" && path === "/api/family/books") {
      const { confirm } = await readBody(req, 512);
      requireValue(confirm === true, "Confirme a exclusão.");
      for (const item of await books(user)) await erase(item.id, user);
      await disconnect(guest, user);
      await db.query(
        "DELETE FROM wp_private WHERE owner=$1 AND kind IN ('access','device')",
        [user],
      );
      res.setHeader(
        "Set-Cookie",
        "whiz_guest=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/",
      );
      return send({ deleted: true });
    }
    const match =
      /^\/api\/family\/books\/([a-f0-9-]{36})(?:\/(draft|pdf|print|cover|receipt|review))?$/.exec(
        path,
      );
    if (!match) throw unavailable();
    const [, id, asset] = match;
    if (req.method === "DELETE" && !asset) return send(await erase(id, user));
    const row = await queue.find(id, user);
    const { body: j, rev } = row;
    if (asset === "review" && req.method === "POST") {
      const { page, person, values } = await readBody(req, 1024);
      requireValue(
        j.state === "complete" &&
          j.book &&
          !j.delivered &&
          Number.isInteger(page) &&
          page >= 0 &&
          page <= 12 &&
          Number.isInteger(person) &&
          j.result.names[person] &&
          Array.isArray(values) &&
          values.length === 4 &&
          values.every((v) => typeof v === "boolean"),
        "Confira a avaliação desta cena.",
      );
      (j.assessment ??= {})[person + "-" + page] = values;
      await db.put(row);
      return send(j.assessment);
    }
    const signature = (until) =>
      db.derive(JSON.stringify(["link", guest, user, id, asset, until]));
    if (req.method === "POST" && asset) {
      await readBody(req, 512);
      const until = String(Date.now() + 300000);
      return send({
        url: path + "?until=" + until + "&sig=" + signature(until),
      });
    }
    const params = new URL(req.url, "http://localhost").searchParams;
    const until = params.get("until"),
      sig = params.get("sig") || "";
    if (
      !asset ||
      req.method !== "GET" ||
      Number(until) <= Date.now() ||
      !/^[a-f0-9]{64}$/.test(sig) ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(signature(until)))
    )
      throw unavailable();
    if (asset === "receipt") return send(j.receipt);
    if (asset === "draft") {
      const b = j.book;
      return send({
        story: b?.story,
        demo: j.demo,
        edition: b?.edition?.version,
        dedication: b?.dedication || j.result?.dedication,
        characters: b?.brief.characters || [],
        age: b?.brief.readingAge,
        idea:
          b?.story === "custom"
            ? b.brief.premise.split("família. ").slice(1).join("família. ")
            : "",
        guide: b?.guide,
        id,
        revision: rev,
        generation: j.generations ?? 1 + j.retried.length,
        limit: await queue.limit(),
        resume: ["draft", "failed"].includes(j.state) ? undefined : id,
        state: j.state,
        contact: j.receipt,
        reminder: j.reminder,
      });
    }
    if (asset === "cover" && j.result?.cover) {
      res.writeHead(200, {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(Buffer.from(j.result.cover.split(",")[1], "base64"));
    }
    if (asset === "print" && j.order?.quote.format === "pdf")
      throw unavailable();
    if (["pdf", "print"].includes(asset) && j.state === "complete") {
      const file = await volumePDF(j.result, asset === "print");
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          'attachment; filename="whizpic-' +
          (asset === "print" ? "impressao" : "digital") +
          '.pdf"',
        "Cache-Control": "private, no-store",
      });
      return res.end(file);
    }
    if (asset === "pdf" && j.state === "done") return previewPDF(j, res);
    throw unavailable();
  }
  return { owner, handle, admin, erase, clean, books };
}

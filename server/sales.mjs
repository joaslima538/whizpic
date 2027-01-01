import { randomUUID } from "node:crypto";
import {
  defaults,
  settings,
  terms,
  buyer,
  address,
  quote,
  postal,
  check,
} from "./commerce.mjs";
import { sandbox } from "./asaas.mjs";
import { sampleOrder, samplePages } from "./sample-order.mjs";
import { day } from "./vault.mjs";

const active = (o) =>
  o && ["creating", "pending", "checking"].includes(o.status);
const idPattern = /^[a-f0-9-]{36}$/;
const channelList = (mode) =>
  ["email", "whatsapp"].filter((ch) => mode === "both" || mode === ch);
const publicOrder = (o) =>
  o && {
    id: o.id,
    ref: o.ref,
    mode: o.mode,
    status: o.status,
    quote: o.quote,
    created: o.created,
    expires: o.expires,
    paidAt: o.paidAt,
    copy: o.copy,
    qr: o.qr,
    url: o.url,
  };
const key = (id) => "watch:" + id;
const system = "shop-settings";
const minute = 60000;
export function createSales({ db, queue, commerce = {}, readBody, json }) {
  const { request = fetch, clock = Date.now, relay, relayToken } = commerce;
  const gateway = sandbox(commerce);
  const config = async () =>
    (await db.get(system)) || {
      id: system,
      kind: "setting",
      rev: 0,
      body: { ...defaults, history: [] },
    };
  const read = async (id, user) => {
    check(idPattern.test(id), "Livro inválido.");
    return queue.find(id, user);
  };
  const schedule = async (id, at = clock()) => {
    const alarm = (await db.get(key(id))) || {
      id: key(id),
      kind: "watch",
      body: { id },
    };
    alarm.due = at;
    try {
      await db.put(alarm);
    } catch (e) {
      if (e.status !== 409) throw e;
    }
  };
  async function couponUse(code, ref, limit, action) {
    if (!code) return;
    const id = "coupon:" + db.derive(code);
    const row = (await db.get(id)) || { id, kind: "coupon", body: [] };
    if (action === "release") {
      if (!row.body.includes(ref)) return;
      row.body = row.body.filter((r) => r !== ref);
    } else {
      if (row.body.includes(ref)) return;
      check(
        row.body.length < limit,
        "Este cupom atingiu o limite de usos.",
        409,
      );
      if (action === "check") return;
      row.body.push(ref);
    }
    try {
      await db.put(row);
    } catch (e) {
      if (e.status !== 409 || action !== "release") throw e;
      const fresh = await db.get(id);
      if (fresh?.body.includes(ref)) {
        fresh.body = fresh.body.filter((r) => r !== ref);
        await db.put(fresh);
      }
    }
  }
  async function price(row, data, cfg, reserve) {
    const q = quote(cfg.body, row.body, data, clock());
    const signature = db.derive(
      JSON.stringify([
        row.id,
        row.body.generations,
        row.body.order?.ref,
        cfg.rev,
        gateway.mode,
        q,
      ]),
    );
    if (reserve)
      check(
        data.signature === signature,
        "O valor ou prazo mudou. Confira o resumo atualizado.",
        409,
      );
    if (q.code && !row.body.demo)
      await couponUse(
        q.code,
        reserve,
        cfg.body.coupons.find((c) => c.code === q.code).limit,
        reserve ? "reserve" : "check",
      );
    return { ...q, signature };
  }
  async function settle(row, change) {
    const j = row.body,
      o = j.order;
    if (!active(o)) return;
    const now = clock();
    Object.assign(o, change, { checked: now });
    if (o.status === "paid") {
      o.paidAt = now;
      delete o.qr;
      delete o.copy;
      delete o.url;
      j.reminder = "off";
      if (j.demo) {
        j.result.pages = await samplePages(12);
        j.state = "complete";
        j.full = true;
      }
    }
    if (!active(o) && o.status !== "paid") {
      delete o.qr;
      delete o.copy;
      delete o.url;
    }
    if (!active(o)) o.history.push({ at: now, status: o.status, ref: o.ref });
    await db.put(row);
    if (o.status === "paid") {
      // If a second job owns the worker slot, the persisted alarm retries dispatch.
      try {
        if (!j.full) await queue.full(row);
      } catch (e) {
        if (e.status !== 409 && e.status !== 503) throw e;
      }
    } else if (!active(o) && !j.demo)
      await couponUse(o.quote.code, o.ref, 0, "release");
    await schedule(j.id);
  }
  async function reconcile(row, eventId) {
    const o = row.body.order;
    if (!active(o)) return;
    if (o.mode === "local") {
      if (o.expires <= clock()) await settle(row, { status: "expired" });
      return;
    }
    const verified = await gateway.verify(o, eventId);
    if (!verified) {
      if (o.expires <= clock()) await settle(row, { status: "expired" });
      return;
    }
    if (verified.status === "pending" && o.expires <= clock())
      verified.status = "expired";
    if (
      verified.status === "pending" &&
      o.status === "pending" &&
      !verified.copy &&
      o.gatewayId === verified.gatewayId
    )
      return;
    await settle(row, verified);
  }
  async function pay(row, data, cfg) {
    const j = row.body,
      old = j.order;
    if (active(old) || old?.status === "paid") return publicOrder(old);
    check(!j.demo || gateway.mode === "local", "Teste indisponível.", 409);
    check(gateway.ready, "Integração de testes incompleta.", 503);
    check(
      j.state === "done" &&
        !j.full &&
        !j.delivered &&
        j.result?.names &&
        j.result.pages.length === 2,
      "Conclua a prévia antes do pedido.",
      409,
    );
    check(
      data.terms === terms &&
        data.accepted === true &&
        data.cancellation === true,
      "Leia e aceite os termos e a política de cancelamento.",
    );
    const person = buyer(data.buyer);
    const destination = data.format === "pdf" ? null : address(data.address);
    const now = clock(),
      ref = j.id + "." + randomUUID();
    const pricing = await price(row, data, cfg, ref);
    const o = (j.order = {
      id: j.id,
      ref,
      created: now,
      mode: gateway.mode,
      quote: pricing,
      buyer: person,
      address: destination,
      accepted: { version: terms, at: now, terms: true, cancellation: true },
      status: "creating",
      expires: gateway.expires(pricing, now),
      history: [
        ...(old?.history || []).slice(-24),
        { at: now, ref, status: "creating" },
      ],
    });
    try {
      await schedule(j.id, now + minute);
      await db.put(row);
    } catch (error) {
      await couponUse(pricing.code, ref, 0, "release");
      throw error;
    }
    let result;
    try {
      result = await gateway.create(o);
    } catch (error) {
      // Never replay a POST after a timeout. Query the provider by external reference.
      await settle(row, {
        status: error.status === 400 ? "declined" : "checking",
      });
      return publicOrder(o);
    }
    try {
      if (gateway.mode === "asaas" && pricing.method === "credit")
        await db.put({
          id: "session:" + db.derive(result.gatewayId),
          kind: "card",
          expires: now + 30 * day,
          body: { ref },
        });
      Object.assign(o, result, { status: "pending" });
      o.history.push({ at: clock(), ref, status: o.status });
      await db.put(row);
    } catch (e) {
      if (e.status !== 409) throw e;
      return publicOrder((await read(j.id, row.owner)).body.order);
    }
    return publicOrder(o);
  }
  async function checkout(req, res, path, user) {
    check(user, "Sessão expirada.", 401);
    if (path === "/api/shop/demo" && req.method === "POST") {
      await readBody(req, 128);
      check(
        gateway.mode === "local",
        "A demonstração automática exige o modo local.",
        409,
      );
      return json(res, 200, await sampleOrder(db, user));
    }
    const m =
      /^\/api\/shop\/([a-f0-9-]{36})\/(start|quote|pay|status|cep|reminder|simulate)$/.exec(
        path,
      );
    check(m && req.method === "POST", "Etapa inválida.", 404);
    const [, id, action] = m;
    const data = await readBody(req, 8192);
    const row = await read(id, user),
      j = row.body;
    const send = (v) => json(res, 200, v);
    check(
      data && data.generation === j.generations,
      "Reabra a versão atual em Meus livros.",
      409,
    );
    if (action === "simulate") {
      check(
        j.demo &&
          j.order?.mode === "local" &&
          j.order.ref === data.ref &&
          ["paid", "expired", "declined"].includes(data.action),
        "Apenas o livro de demonstração admite esta ação.",
        403,
      );
      if (active(j.order))
        await settle(row, {
          status: j.order.expires <= clock() ? "expired" : data.action,
        });
      return send(publicOrder(j.order));
    }
    if (action === "status") {
      if (j.order?.mode === "local") await reconcile(row);
      return send({ order: publicOrder(j.order), state: j.state });
    }
    if (action === "reminder") {
      check(
        ["off", "email", "whatsapp", "both"].includes(data.channel) &&
          j.state === "done" &&
          j.order?.status !== "paid",
        "Preferência inválida.",
      );
      j.reminder = data.channel;
      j.reminderAt = clock();
      await db.put(row);
      await schedule(id);
      return send({ ok: true });
    }
    if (action === "cep") {
      const cep = postal(data.cep);
      try {
        const response = await request(
          "https://viacep.com.br/ws/" + cep + "/json/",
          { redirect: "error", signal: AbortSignal.timeout(5000) },
        );
        if (!response.ok) throw Error();
        const a = await response.json();
        if (a.erro) return send({ missing: true });
        return send({
          street: a.logradouro,
          district: a.bairro,
          city: a.localidade,
          state: a.uf,
        });
      } catch {
        return send({ manual: true });
      }
    }
    const cfg = await config();
    if (action === "start") {
      check(
        j.order || (j.state === "done" && !j.full && j.result?.names),
        "Conclua a prévia atual antes de continuar.",
        409,
      );
      if (!j.checkoutAt && !j.order) {
        j.checkoutAt = clock();
        await db.put(row);
        if (j.reminder && j.reminder !== "off") await schedule(id);
      }
      return send({
        demo: j.demo,
        prices: {
          ...cfg.body.prices,
          hard: j.result.price ?? cfg.body.prices.hard,
        },
        maxInstallments: cfg.body.maxInstallments,
        mode: gateway.mode,
        ready: gateway.ready,
        terms,
        order: publicOrder(j.order),
        reminder: j.reminder || "off",
        names: j.result.names,
        title: j.result.title,
      });
    }
    if (action === "quote") return send(await price(row, data, cfg));
    return send(await pay(row, data, cfg));
  }
  async function webhook(req, res) {
    gateway.authenticate(req.headers["asaas-access-token"]);
    const data = await readBody(req, 256000);
    const p = data?.payment;
    if (p && typeof p.id === "string" && p.id.length <= 120) {
      let ref = p.externalReference;
      if (!ref && p.checkoutSession)
        ref = (await db.get("session:" + db.derive(p.checkoutSession)))?.body
          .ref;
      if (typeof ref === "string" && idPattern.test(ref.split(".")[0])) {
        const row = await db.get("book:" + ref.split(".")[0]);
        const o = row?.body.order;
        if (
          o?.ref === ref &&
          o.mode === "asaas" &&
          active(o) &&
          (!row.expires || row.expires > clock())
        ) {
          try {
            await reconcile(row, p.id);
          } catch (e) {
            if (e.status !== 409) throw e;
            const current = (await db.get(row.id))?.body.order;
            if (current?.ref !== ref || current.status !== "paid") throw e;
          }
        }
      }
    }
    return json(res, 200, { received: true });
  }
  async function admin(req, res, actor) {
    const cfg = await config();
    if (req.method === "GET")
      return json(res, 200, {
        ...cfg.body,
        revision: cfg.rev,
        mode: gateway.mode,
        ready: gateway.ready,
        relay: !!(relay && relayToken),
      });
    check(req.method === "POST", "Método inválido.", 405);
    const data = await readBody(req, 18000);
    if (data?.action === "settings") {
      check(
        cfg.rev === data.revision,
        "Atualize o painel antes de salvar.",
        409,
      );
      const next = settings(data);
      const { history, ...previous } = cfg.body;
      cfg.body = {
        ...next,
        history: [{ at: clock(), actor, previous }, ...history].slice(0, 12),
      };
      await db.put(cfg);
      await db.audit(actor, "configuração do checkout", String(cfg.rev));
      return json(res, 200, { ok: true });
    }
    const row = await read(data?.id),
      o = row.body.order;
    check(o && o.ref === data.ref, "Confira a tentativa atual.", 409);
    if (data.action === "sync") await reconcile(row);
    else {
      check(
        o.mode === "local" &&
          gateway.mode === "local" &&
          ["paid", "declined", "expired"].includes(data.action),
        "Apenas operações simuladas podem ser alteradas.",
        403,
      );
      if (active(o))
        await settle(row, {
          status: o.expires <= clock() ? "expired" : data.action,
        });
    }
    await db.audit(actor, "pagamento de teste " + data.action, o.id);
    return json(res, 200, { status: o.status });
  }
  // Alarms contain only a book ID and delivery receipts. Addresses are read at dispatch.
  async function notify(alarm, kind, channel, j, settings) {
    const id = kind + "-" + channel;
    const record = alarm.body[id];
    if (record?.done || record?.tries >= 5 || record?.retryAt > clock()) return;
    const current = await db.get("book:" + j.id);
    if (!current || current.body.generations !== j.generations) return;
    const latest = current.body;
    if (
      kind === "reminder" &&
      (latest.full ||
        latest.order?.status === "paid" ||
        !channelList(latest.reminder).includes(channel))
    )
      return;
    const to = kind === "confirmation" ? latest.order.buyer : latest.receipt;
    const tries = (record?.tries || 0) + 1;
    const target = channel === "email" ? to.email : to.phone;
    const state = {
      tries,
      at: clock(),
      done: false,
      retryAt: clock() + minute * 2 ** tries,
    };
    alarm.body[id] = state;
    if (j.demo || !relay?.startsWith("https://") || !relayToken) {
      Object.assign(state, { done: true, simulation: true });
      return;
    }
    try {
      const response = await request(relay, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(7000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + relayToken,
          "Idempotency-Key": db.derive(j.id + id + j.generations),
        },
        body: JSON.stringify({
          channel,
          kind,
          to: target,
          text: settings[kind],
          order: j.id,
          environment: "test",
        }),
      });
      state.done = response.ok;
    } catch {}
  }
  async function run(alarm) {
    alarm.due = clock() + minute;
    await db.put(alarm);
    const row = await db.get("book:" + alarm.body.id);
    if (!row || (row.expires && row.expires <= clock())) {
      await db.remove(alarm.id, "");
      return;
    }
    const j = row.body,
      o = j.order;
    if (j.state === "running" && !j.full) return;
    if (alarm.body.generation !== j.generations)
      alarm.body = { id: j.id, generation: j.generations };
    const cfg = (await config()).body;
    if (active(o) && o.created + minute <= clock()) {
      const revision = row.rev;
      await reconcile(row);
      if (row.rev !== revision) return; // settle scheduled a fresh alarm
    }
    if (o?.status === "paid" && !j.full) await queue.full(row);
    const paid = o?.status === "paid";
    const at =
      Math.max(j.checkoutAt || j.previewAt || j.created, j.reminderAt || 0) +
      cfg.reminderHours * 3600000;
    const channels = paid
      ? ["email", "whatsapp"]
      : j.full
        ? []
        : channelList(j.reminder);
    const kind = paid ? "confirmation" : "reminder";
    if (paid || at <= clock())
      for (const ch of channels) await notify(alarm, kind, ch, j, cfg);
    const more = channels.some((ch) => {
      const n = alarm.body[kind + "-" + ch];
      return !n?.done && !(n?.tries >= 5);
    });
    alarm.due = active(o)
      ? clock() + minute
      : more
        ? Math.max(at, clock() + minute)
        : 0;
    await db.put(alarm);
  }
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const rows = await db.query(
        "SELECT * FROM wp_private WHERE kind='watch' AND due>0 AND due<=$1 ORDER BY due LIMIT 12",
        [clock()],
      );
      for (const raw of rows)
        try {
          await run(db.decode(raw));
        } catch (e) {
          if (e.status !== 409) console.error("Revisão do pedido adiada.");
        }
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(
    () => tick().catch(() => console.error("Fila de avisos indisponível.")),
    15000,
  ).unref();
  async function onErase(j) {
    if (active(j.order) && !j.demo)
      await couponUse(j.order.quote.code, j.order.ref, 0, "release");
  }
  return {
    admin,
    checkout,
    webhook,
    tick,
    schedule,
    onErase,
    stop: () => clearInterval(timer),
  };
}

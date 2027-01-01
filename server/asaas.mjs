import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import QRCode from "qrcode";
import { check } from "./commerce.mjs";

// This pilot has no production URL or card-data endpoint.
const base = "https://api-sandbox.asaas.com/v3/";
const type = { pix: "PIX", credit: "CREDIT_CARD", boleto: "BOLETO" };
const money = (v) => Math.round(Number(v) * 100);
const paid = (p) =>
  ["CONFIRMED", "RECEIVED"].includes(p.status) &&
  !p.deleted &&
  !p.refundedValue;
const day = 86400000;
function safeLink(value) {
  const u = new URL(value);
  check(
    u.protocol === "https:" &&
      u.hostname === "sandbox.asaas.com" &&
      !u.username &&
      !u.password,
    "Link de teste inválido.",
    502,
  );
  return u.href;
}
export function sandbox({ key, secret, origin, request = fetch } = {}) {
  const mode = key || secret ? "asaas" : "local";
  const ready =
    mode === "local" ||
    Boolean(
      key && secret?.length >= 24 && /^https:\/\/[a-z0-9.-]+$/i.test(origin),
    );
  async function api(path, payload) {
    check(ready && mode === "asaas", "Configure o sandbox do Asaas.", 503);
    const res = await request(base + path, {
      method: payload ? "POST" : "GET",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        access_token: key,
        "user-agent": "WhizPic-Piloto/5",
      },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(14000),
    });
    check(
      res.ok,
      "O Asaas não confirmou a operação de teste.",
      res.status === 400 ? 400 : 502,
    );
    return res.json();
  }
  function authenticate(header) {
    const a = Buffer.from(header || ""),
      b = Buffer.from(secret || "");
    check(
      mode === "asaas" &&
        ready &&
        a.length === b.length &&
        timingSafeEqual(a, b),
      "Evento não autorizado.",
      401,
    );
  }
  async function details(o, p) {
    const id = encodeURIComponent(p.id);
    if (o.quote.method === "pix") {
      const qr = await api("payments/" + id + "/pixQrCode");
      check(qr.payload && qr.encodedImage, "Pix ainda indisponível.", 502);
      return {
        copy: qr.payload,
        qr: "data:image/png;base64," + qr.encodedImage,
        ...(Date.parse(qr.expirationDate)
          ? { expires: Date.parse(qr.expirationDate) }
          : {}),
      };
    }
    if (o.quote.method === "boleto") {
      const line = await api("payments/" + id + "/identificationField");
      check(line.identificationField, "Boleto ainda indisponível.", 502);
      return { copy: line.identificationField, url: safeLink(p.bankSlipUrl) };
    }
    return {};
  }
  async function create(o) {
    const { quote: q, buyer: b, ref } = o;
    const value = q.total / 100;
    if (mode === "local") {
      const copy = "WHIZPIC-TESTE-SEM-VALOR-" + ref;
      return {
        gatewayId: "local-" + ref,
        ...(q.method === "pix"
          ? { copy, qr: await QRCode.toDataURL(copy, { width: 224 }) }
          : q.method === "boleto"
            ? { copy }
            : {}),
      };
    }
    if (q.method === "credit") {
      const url = origin + "/#criar";
      // Use only the public mark. A billing provider never needs the child's portrait.
      const logo = await sharp(
        fileURLToPath(new URL("../public/star.svg", import.meta.url)),
      )
        .resize(240)
        .png()
        .toBuffer();
      const session = await api("checkouts", {
        billingTypes: ["CREDIT_CARD"],
        chargeTypes: [q.installments > 1 ? "INSTALLMENT" : "DETACHED"],
        minutesToExpire: 30,
        ...(q.installments > 1
          ? { installment: { maxInstallmentCount: q.installments } }
          : {}),
        externalReference: ref,
        callback: { successUrl: url, cancelUrl: url, expiredUrl: url },
        items: [
          {
            name: "WhizPic • livro personalizado",
            quantity: 1,
            value,
            imageBase64: logo.toString("base64"),
            externalReference: ref,
          },
        ],
      });
      check(session.id, "Sessão de cartão indisponível.", 502);
      return {
        gatewayId: session.id,
        url: safeLink(
          session.url ||
            session.link ||
            "https://sandbox.asaas.com/checkoutSession/show?id=" +
              encodeURIComponent(session.id),
        ),
      };
    }
    const customer = await api("customers", {
      name: b.name,
      cpfCnpj: b.cpf,
      email: b.email,
      mobilePhone: b.phone,
      notificationDisabled: true,
      externalReference: ref,
    });
    check(customer.id, "Não foi possível cadastrar o comprador.", 502);
    const p = await api("payments", {
      customer: customer.id,
      billingType: type[q.method],
      value,
      dueDate: new Date(o.expires - 3 * 3600000).toISOString().slice(0, 10),
      description: "WhizPic • livro personalizado",
      externalReference: ref,
    });
    check(
      p.id && money(p.value) === q.total && p.externalReference === ref,
      "Cobrança divergente.",
      502,
    );
    return { gatewayId: p.id, ...(await details(o, p).catch(() => ({}))) };
  }
  async function verify(o, eventId) {
    const card = o.quote.method === "credit";
    const id = eventId || (!card && o.gatewayId);
    let p;
    if (id) p = await api("payments/" + encodeURIComponent(id));
    else {
      const list = await api(
        "payments?externalReference=" + encodeURIComponent(o.ref),
      );
      if (list.data?.length !== 1) {
        if (
          card &&
          Array.isArray(list.data) &&
          list.data.length > 1 &&
          list.data[0].installment &&
          list.data.every((a) => a.installment === list.data[0].installment)
        )
          return verify(o, list.data[0].id);
        return null;
      }
      p = list.data[0];
    }
    const binding = card ? p.checkoutSession : p.id;
    check(
      p.id &&
        (!id || p.id === id) &&
        binding &&
        (!o.gatewayId || binding === o.gatewayId) &&
        (p.externalReference === o.ref ||
          (card && o.gatewayId === binding && !p.externalReference)) &&
        p.billingType === type[o.quote.method],
      "Referência ou meio de pagamento divergente.",
      409,
    );
    let parts = [p];
    if (p.installment) {
      check(
        card && o.quote.installments > 1,
        "Parcelamento não solicitado.",
        409,
      );
      const list = await api(
        "installments/" + encodeURIComponent(p.installment) + "/payments",
      );
      parts = list.data;
      check(
        !list.hasMore &&
          Array.isArray(parts) &&
          parts.length > 1 &&
          parts.length <= o.quote.installments &&
          new Set(parts.map((a) => a.id)).size === parts.length &&
          parts.some((a) => a.id === p.id) &&
          parts.every(
            (a) =>
              a.installment === p.installment &&
              a.billingType === "CREDIT_CARD" &&
              a.customer === p.customer,
          ),
        "Parcelamento divergente.",
        409,
      );
    }
    check(
      parts.reduce((sum, a) => sum + money(a.value), 0) === o.quote.total,
      "Valor divergente.",
      409,
    );
    const status =
      paid(p) && parts.every(paid)
        ? "paid"
        : p.deleted ||
            ["REFUNDED", "DELETED", "CHARGEBACK_REQUESTED"].includes(p.status)
          ? "cancelled"
          : p.status === "OVERDUE"
            ? "expired"
            : "pending";
    return {
      gatewayId: binding,
      status,
      ...(status === "pending" && !o.copy && !card
        ? await details(o, p).catch(() => ({}))
        : {}),
      paymentId: p.id,
    };
  }
  return {
    mode,
    ready,
    authenticate,
    verify,
    create,
    expires: (q, now) => now + (q.method === "boleto" ? 3 * day : 30 * 60000),
  };
}

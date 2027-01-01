import { PilotError } from "./engine.mjs";
import { maxCopies } from "../src/order.js";

export const terms = "checkout-e5-1";
export const defaults = {
  prices: { pdf: 3900, soft: 8990, hard: 11900 },
  maxInstallments: 6,
  reminderHours: 24,
  coupons: [{ code: "MAGIA10", percent: 10, until: "2099-12-31", limit: 100 }],
  confirmation:
    "Pagamento de teste confirmado. Acompanhe seu livro em Meus livros.",
  reminder:
    "Sua prévia continua disponível em Meus livros. Volte ao site para concluir seu pedido.",
};
export function check(ok, message, status = 400) {
  if (!ok) throw new PilotError(message, status);
}
export const digits = (value) => String(value ?? "").replace(/\D/g, "");
const int = (n, max) => Number.isInteger(n) && n > 0 && n <= max;
function field(s, max, min = 1) {
  check(
    typeof s === "string" &&
      s.trim().length >= min &&
      s.length <= max &&
      !/[\x00-\x1f]/.test(s),
    "Confira os campos obrigatórios.",
  );
  return s.trim();
}
export function settings(s) {
  const prices = {};
  for (const key of Object.keys(defaults.prices)) {
    check(
      int(s.prices?.[key], 999999) && s.prices[key] >= 500,
      "Use preços a partir de R$ 5,00.",
    );
    prices[key] = s.prices[key];
  }
  check(
    int(s.maxInstallments, 12) && int(s.reminderHours, 168),
    "Use 1 a 12 parcelas e 1 a 168 horas.",
  );
  const codes = new Set();
  check(
    Array.isArray(s.coupons) && s.coupons.length <= 50,
    "Use até 50 cupons.",
  );
  const coupons = s.coupons.map((c) => {
    const code = field(c?.code, 24).toUpperCase();
    check(
      /^[A-Z0-9_-]{3,24}$/.test(code) &&
        !codes.has(code) &&
        int(c.percent, 95) &&
        int(c.limit, 10000) &&
        typeof c.until === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(c.until) &&
        Number.isFinite(Date.parse(c.until)) &&
        new Date(c.until).toISOString().startsWith(c.until),
      "Confira código, desconto, validade e limite. Não repita códigos.",
    );
    codes.add(code);
    return { code, percent: c.percent, until: c.until, limit: c.limit };
  });
  return {
    prices,
    coupons,
    maxInstallments: s.maxInstallments,
    reminderHours: s.reminderHours,
    confirmation: field(s.confirmation, 320),
    reminder: field(s.reminder, 320),
  };
}
function cpfValid(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  for (let n = 9; n < 11; n++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(cpf[i]) * (n + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(cpf[n])) return false;
  }
  return true;
}
export function buyer(data) {
  const name = field(data?.name, 90, 3),
    email = field(data.email, 180).toLowerCase(),
    cpf = digits(data.cpf),
    phone = digits(data.phone).replace(/^55(?=\d{10,11}$)/, "");
  check(
    /^\p{L}.*\s+\p{L}/u.test(name),
    "Informe nome e sobrenome do comprador.",
  );
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Confira o e-mail do comprador.",
  );
  check(
    cpfValid(cpf) && /^[.\d-]+$/.test(data.cpf),
    "Confira os dígitos do CPF.",
  );
  check(
    /^[1-9]\d{9,10}$/.test(phone) && /^[+() .0-9-]+$/.test(data.phone),
    "Confira o telefone com DDD.",
  );
  return { name, email, cpf, phone };
}
export function address(data) {
  const state = field(data?.state, 2).toUpperCase();
  check(
    /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(
      state,
    ),
    "Confira a UF.",
  );
  return {
    state,
    street: field(data.street, 110, 2),
    number: field(data.number, 16),
    extra: field(data.extra ?? "", 80, 0),
    city: field(data.city, 80, 2),
    district: field(data.district, 80, 2),
  };
}
export function postal(value) {
  const cep = digits(value);
  check(
    /^\d{8}$/.test(cep) && cep !== "00000000" && /^\d{5}-?\d{3}$/.test(value),
    "Informe um CEP de oito dígitos.",
  );
  return cep;
}
function dateAfter(days, now) {
  const date = new Date(now - 3 * 3600000);
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() % 6) days--;
  }
  return date.toISOString().slice(0, 10);
}
// Provisional ranges for testing only. Includes a three-day production allowance.
function shipping(cep, copies, now) {
  const region = Number(cep[0]),
    zone = region <= 1 ? 0 : [2, 3, 8, 9].includes(region) ? 1 : 2;
  return ["normal", "express"].map((id, i) => {
    const days = (i ? 5 : 9) + zone * 2;
    return {
      id,
      price: (i ? 2590 : 1390) + zone * 500 + (copies - 1) * 300,
      days,
      date: dateAfter(days, now),
    };
  });
}
export function quote(s, book, data, now = Date.now()) {
  const { format, copies, method } = data;
  check(
    typeof format === "string" &&
      Object.hasOwn(defaults.prices, format) &&
      int(copies, maxCopies) &&
      (format !== "pdf" || copies === 1),
    "Confira o formato e a quantidade.",
  );
  const digital = format === "pdf",
    cep = digital ? "" : postal(data.cep);
  const options = digital ? [] : shipping(cep, copies, now);
  const delivery = options.find((o) => o.id === data.delivery);
  check(digital || delivery, "Escolha o frete.");
  const unit =
    format === "hard" ? (book.result.price ?? s.prices.hard) : s.prices[format];
  const subtotal = unit * copies;
  const code = field(data.coupon ?? "", 24, 0).toUpperCase();
  const coupon = code ? s.coupons.find((c) => c.code === code) : null;
  check(
    !code || (coupon && Date.parse(coupon.until + "T23:59:59-03:00") >= now),
    "Cupom inválido ou vencido.",
  );
  const discount = Math.round((subtotal * (coupon?.percent ?? 0)) / 100);
  const freight = delivery?.price || 0,
    total = subtotal - discount + freight;
  check(
    ["pix", "credit", "boleto"].includes(method) && total >= 500,
    "Confira o pagamento. O mínimo é R$ 5,00.",
  );
  const installments = method === "credit" ? data.installments : 1;
  check(
    int(installments, Math.min(s.maxInstallments, Math.floor(total / 500))),
    "Confira o número de parcelas.",
  );
  return {
    format,
    copies,
    cep,
    options,
    delivery: delivery?.id || null,
    date: delivery?.date || null,
    unit,
    subtotal,
    freight,
    discount,
    total,
    code,
    method,
    installments,
  };
}

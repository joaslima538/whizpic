import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookHeart,
  BookOpen,
  Check,
  Copy,
  FileText,
  Gift,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Truck,
  Wallet,
  Zap,
} from "lucide-react";
import { money, maxCopies } from "./order";
import { platformAPI } from "../assets/piloto/studio";
import Logo from "./Logo";
import "./shop.css";

const formats = [
  ["hard", "Capa dura", BookHeart],
  ["soft", "Capa comum", BookOpen],
  ["pdf", "PDF digital", FileText],
];
const end = ["expired", "declined", "cancelled"];
const stages = [
  ["Formato", Gift],
  ["Pagamento", Wallet],
  ["Pedido", Check],
];
const statuses = {
  pending: "Aguardando pagamento",
  paid: "Pagamento confirmado!",
  declined: "Pagamento recusado",
  checking: "Conferindo o pagamento",
  creating: "Preparando pagamento",
  expired: "Pagamento expirado",
  cancelled: "Pedido cancelado",
};
const empty = {
  cep: "",
  street: "",
  number: "",
  extra: "",
  district: "",
  city: "",
  state: "",
};
const fixture = {
  name: "Maria de Teste",
  cpf: "529.982.247-25",
  email: "teste@example.org",
  phone: "11900000000",
  cep: "01001-000",
  street: "Praça da Sé",
  number: "1",
  district: "Sé",
  city: "São Paulo",
  state: "SP",
  extra: "",
};
function installmentLabel(total, n) {
  const base = Math.floor(total / n),
    extra = total % n;
  if (!extra) return n + "× de " + money(base);
  return (
    extra +
    "× " +
    money(base + 1) +
    " + " +
    (n - extra) +
    "× " +
    money(base) +
    " (" +
    n +
    " parcelas)"
  );
}
const date = (d) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
export default function BookCheckout({ order, close, methods, Options }) {
  const [config, configure] = useState(null),
    [step, go] = useState(0),
    [sale, receive] = useState(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [form, set] = useState({
    format: "hard",
    copies: 1,
    method: "pix",
    delivery: "normal",
    coupon: "",
    installments: 1,
    ...empty,
    name: order.contact?.guardian || "",
    email: order.contact?.email || "",
    phone: order.contact?.phone || "",
    cpf: "",
    ...(order.demo ? fixture : {}),
  });
  const [price, priceTo] = useState(null),
    [code, type] = useState(""),
    [cepNote, note] = useState(""),
    [copied, copy] = useState(false),
    [consent, accept] = useState(false),
    [cancel, agree] = useState(false);
  const heading = useRef(),
    cepRequest = useRef(0);
  const call = (path, data = {}) =>
    platformAPI("shop/" + order.bookId + "/" + path, {
      method: "POST",
      body: JSON.stringify({ ...data, generation: order.generation }),
    });
  function update(change) {
    fail("");
    set((f) => ({ ...f, ...change }));
  }
  function result(value) {
    receive(value);
    go(2);
    fail("");
  }
  useEffect(() => {
    let ok = true;
    call("start")
      .then((c) => {
        if (ok) {
          configure(c);
          if (c.demo) set((f) => ({ ...f, ...fixture }));
          if (c.order) result(c.order);
        }
      })
      .catch((e) => ok && fail(e.message));
    return () => {
      ok = false;
    };
  }, []);
  useEffect(() => {
    const fn = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [close]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [step, config?.title, sale?.status]);
  const digital = form.format === "pdf",
    cep = form.cep.replace(/\D/g, "");
  const selection = {
    format: form.format,
    copies: form.copies,
    cep: digital ? "" : cep,
    delivery: form.delivery,
    coupon: form.coupon,
    method: form.method,
    installments: form.installments,
  };
  const fingerprint = JSON.stringify(selection);
  const quote = price?.key === fingerprint ? price.value : null;
  useEffect(() => {
    if (!config || sale || (!digital && cep.length !== 8)) return;
    let active = true;
    call("quote", selection)
      .then((value) => {
        if (active) priceTo({ key: fingerprint, value });
      })
      .catch((e) => {
        if (active) {
          priceTo(null);
          fail(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [fingerprint, config, sale]);
  useEffect(() => {
    if (!sale || end.includes(sale.status) || sale.status === "paid") return;
    let alive = true;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await call("status");
        if (alive && r.order) receive(r.order);
      } catch (e) {
        if (alive) fail(e.message);
      }
    }, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [sale?.status]);
  async function lookup(value) {
    const n = ++cepRequest.current;
    update({ ...empty, cep: value });
    note("");
    if (value.replace(/\D/g, "").length !== 8) return;
    note("Consultando CEP…");
    try {
      const data = await call("cep", { cep: value });
      if (n !== cepRequest.current) return;
      if (data.manual || data.missing) {
        note("Confira o CEP e preencha o endereço manualmente.");
        return;
      }
      set((f) => ({
        ...f,
        ...Object.fromEntries(Object.entries(data).filter(([k]) => !f[k])),
      }));
      note("Confira o endereço e complete o número.");
    } catch {
      if (n === cepRequest.current) note("Preencha o endereço manualmente.");
    }
  }
  function field(key, label, options = {}) {
    return (
      <label key={key}>
        {label}
        <input
          value={form[key]}
          required={key !== "extra"}
          maxLength={90}
          onChange={(e) =>
            key === "cep"
              ? lookup(e.target.value)
              : update({ [key]: e.target.value })
          }
          {...options}
        />
      </label>
    );
  }
  async function submit(e) {
    e.preventDefault();
    if (!quote || busy) return;
    if (!step) {
      go(1);
      return;
    }
    wait(true);
    fail("");
    const {
      name,
      email,
      cpf,
      phone,
      street,
      number,
      district,
      city,
      state,
      extra,
    } = form;
    try {
      result(
        await call("pay", {
          ...selection,
          buyer: { name, email, cpf, phone },
          address: digital
            ? undefined
            : { street, number, district, city, state, extra },
          terms: config.terms,
          accepted: consent,
          cancellation: cancel,
          signature: quote.signature,
        }),
      );
    } catch (e) {
      fail(e.message);
      if (e.status === 409) {
        priceTo(null);
        configure({ ...config });
        go(0);
      }
    } finally {
      wait(false);
    }
  }
  async function reminder(channel) {
    try {
      await call("reminder", { channel });
      configure({ ...config, reminder: channel });
    } catch (e) {
      fail(e.message);
    }
  }
  const cost = sale?.quote || quote;
  const fmt = cost?.format || form.format,
    title = config?.title || order.title;
  const unit = cost?.unit ?? config?.prices[fmt],
    copies = cost?.copies || form.copies;
  const format = (forms) => formats.find((f) => f[0] === forms)[1];
  const payment = methods.find((m) => m.id === (cost?.method || form.method));
  const installments = Math.min(
    config?.maxInstallments || 1,
    Math.floor((cost?.total ?? unit * copies) / 500),
  );
  const nextLabel =
    step === 0 ? "Continuar para pagamento" : "Gerar pedido de teste";
  const pending = sale?.status === "pending";
  return (
    <main className="checkout shop" aria-labelledby="shopTitle">
      <div className="orderBar">
        <div>
          <button
            className="plain"
            onClick={
              step === 1 && !busy
                ? () => {
                    go(0);
                    fail("");
                  }
                : close
            }
          >
            <ArrowLeft size={18} />
            {step === 1 ? "Editar" : "Voltar"}
          </button>
          <Logo href="/" />
          <b>
            <ShieldCheck size={17} />
            Teste
          </b>
        </div>
      </div>
      <ol className="orderSteps" aria-label="Etapas">
        {stages.map(([name, Icon], i) => (
          <li
            key={name}
            className={step >= i ? "reached" : ""}
            aria-current={step === i ? "step" : undefined}
          >
            <span>{step > i ? <Check /> : <Icon />}</span>
            {name}
          </li>
        ))}
      </ol>
      <div className="orderBody">
        <section className="orderPanel">
          {sale?.status === "paid" && (
            <div className="celebrate">
              <Check />
            </div>
          )}
          <h1 tabIndex={-1} id="shopTitle" ref={heading}>
            {sale
              ? statuses[sale.status]
              : step
                ? "Como quer pagar?"
                : "Escolha seu livro"}
          </h1>
          {!config && !error && <p role="status">Preparando seu pedido…</p>}
          {config && !sale && (
            <form id="shopForm" onSubmit={submit}>
              {step === 0 ? (
                <>
                  <div className="shopFormats">
                    {formats.map(([id, name, Icon]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={form.format === id}
                        onClick={() =>
                          update({
                            format: id,
                            copies: id === "pdf" ? 1 : form.copies,
                            installments: 1,
                          })
                        }
                      >
                        <Icon />
                        <strong>{name}</strong>
                        <small>{money(config.prices[id])}</small>
                      </button>
                    ))}
                  </div>
                  {!digital ? (
                    <>
                      <div className="orderLine">
                        <b>Exemplares</b>
                        <div className="copies">
                          <button
                            type="button"
                            aria-label="Diminuir quantidade"
                            disabled={copies === 1}
                            onClick={() =>
                              update({ copies: copies - 1, installments: 1 })
                            }
                          >
                            <Minus size={17} />
                          </button>
                          <output>{copies}</output>
                          <button
                            type="button"
                            aria-label="Aumentar quantidade"
                            disabled={copies >= maxCopies}
                            onClick={() => update({ copies: copies + 1 })}
                          >
                            <Plus size={17} />
                          </button>
                        </div>
                      </div>
                      <h2>
                        <Truck size={21} /> Entrega
                      </h2>
                      {field("cep", "CEP de entrega", {
                        inputMode: "numeric",
                        autoComplete: "postal-code",
                        maxLength: 9,
                        placeholder: "00000-000",
                        pattern: "[0-9]{5}-?[0-9]{3}",
                      })}
                      <small role="status">
                        {cepNote ||
                          "O ViaCEP consulta apenas o CEP. Você também pode preencher à mão."}
                      </small>
                      {cep.length === 8 && (
                        <>
                          {field("street", "Rua ou avenida")}
                          <div className="shopPair">
                            {field("number", "Número", { maxLength: 16 })}
                            {field("extra", "Complemento (opcional)", {
                              maxLength: 80,
                            })}
                          </div>
                          {field("district", "Bairro", { maxLength: 80 })}
                          <div className="shopPair">
                            {field("city", "Cidade", { maxLength: 80 })}
                            {field("state", "UF", { maxLength: 2 })}
                          </div>
                          {quote && (
                            <Options
                              label="Frete de teste"
                              items={quote.options.map((o) => ({
                                id: o.id,
                                label:
                                  o.id === "normal"
                                    ? "Entrega padrão"
                                    : "Expressa",
                                Icon: o.id === "normal" ? Truck : Zap,
                                hint:
                                  o.days + " dias úteis · até " + date(o.date),
                                cost: money(o.price),
                              }))}
                              selected={form.delivery}
                              choose={(delivery) => update({ delivery })}
                            />
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <p className="shopNote">
                      Uma cópia digital em Meus livros, sem frete. O download
                      fica disponível assim que o livro estiver pronto.
                    </p>
                  )}
                  <h2>Cupom de desconto</h2>
                  <div className="shopCode">
                    <input
                      aria-label="Cupom"
                      placeholder="Digite o código"
                      maxLength={24}
                      value={code}
                      onChange={(e) => {
                        type(e.target.value);
                        if (form.coupon) update({ coupon: "" });
                      }}
                    />
                    <button
                      type="button"
                      className="text"
                      onClick={() => {
                        if (form.coupon) {
                          type("");
                          update({ coupon: "" });
                        } else
                          update({
                            coupon: code.trim().toUpperCase(),
                            installments: 1,
                          });
                      }}
                    >
                      {form.coupon ? "Remover" : "Aplicar"}
                    </button>
                  </div>
                  {quote?.discount > 0 && (
                    <small role="status">
                      Cupom aplicado! Você economizou {money(quote.discount)}.
                    </small>
                  )}
                </>
              ) : (
                <>
                  <p className="shopNote">
                    Use apenas dados fictícios. Este teste não movimenta
                    dinheiro.
                  </p>
                  <button
                    className="text"
                    type="button"
                    onClick={() =>
                      update({
                        name: fixture.name,
                        phone: fixture.phone,
                        email: fixture.email,
                        cpf: fixture.cpf,
                      })
                    }
                  >
                    Preencher comprador de teste
                  </button>
                  {field("name", "Nome completo do comprador", {
                    autoComplete: "name",
                  })}
                  <div className="shopPair">
                    {field("cpf", "CPF", {
                      maxLength: 14,
                      inputMode: "numeric",
                    })}
                    {field("phone", "Telefone com DDD", {
                      type: "tel",
                      autoComplete: "tel",
                      maxLength: 22,
                    })}
                  </div>
                  {field("email", "E-mail do comprador", {
                    type: "email",
                    autoComplete: "email",
                    maxLength: 180,
                  })}
                  <Options
                    label="Forma de pagamento"
                    items={methods}
                    selected={form.method}
                    choose={(method) => update({ method, installments: 1 })}
                  />
                  {form.method === "credit" && (
                    <label>
                      Parcelamento
                      <select
                        value={form.installments}
                        onChange={(e) =>
                          update({ installments: Number(e.target.value) })
                        }
                      >
                        {Array.from(
                          { length: Math.max(installments, form.installments) },
                          (_, i) => (
                            <option key={i} value={i + 1}>
                              {cost
                                ? installmentLabel(cost.total, i + 1)
                                : i + 1 + "×"}
                            </option>
                          ),
                        )}
                      </select>
                      <small>
                        {config.mode === "local"
                          ? "Nenhum dado de cartão será solicitado."
                          : "Escolha final das parcelas e dados de cartão apenas no ambiente seguro do Asaas."}
                      </small>
                    </label>
                  )}
                  <label>
                    Lembrete se eu não concluir
                    <select
                      value={config.reminder}
                      onChange={(e) => reminder(e.target.value)}
                    >
                      <option value="off">Não receber</option>
                      <option value="email">E-mail</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="both">E-mail e WhatsApp</option>
                    </select>
                  </label>
                  <label className="shopCheck">
                    <input
                      required
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => accept(e.target.checked)}
                    />
                    <span>
                      Li e aceito os{" "}
                      <a
                        target="_blank"
                        href={"/termos/" + config.terms}
                        rel="noopener"
                      >
                        Termos de Uso
                      </a>{" "}
                      do teste.
                    </span>
                  </label>
                  <label className="shopCheck">
                    <input
                      required
                      type="checkbox"
                      checked={cancel}
                      onChange={(e) => agree(e.target.checked)}
                    />
                    <span>
                      Li e aceito a{" "}
                      <a
                        target="_blank"
                        href={"/cancelamento/" + config.terms}
                        rel="noopener"
                      >
                        Política de Cancelamento
                      </a>
                      .
                    </span>
                  </label>
                </>
              )}
            </form>
          )}
          {sale && (
            <div className="shopPayment">
              <strong>
                Pedido {sale.id.slice(0, 8)} · {payment.label}
              </strong>
              {pending && (
                <>
                  <p>
                    {sale.mode === "local"
                      ? "Simulação sem valor bancário. Não tente pagar."
                      : "Use somente o ambiente de testes do Asaas."}
                  </p>
                  {sale.qr && <img alt="QR Code Pix de teste" src={sale.qr} />}
                  {sale.copy && (
                    <>
                      <label>
                        {cost.method === "pix"
                          ? "Pix Copia e Cola"
                          : "Linha digitável"}
                        <textarea
                          readOnly
                          rows="3"
                          value={sale.copy}
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                      <button
                        className="text"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(sale.copy);
                            copy(true);
                          } catch {
                            fail("Selecione e copie o código do campo acima.");
                          }
                        }}
                      >
                        {copied ? "Código copiado" : "Copiar código"}{" "}
                        <Copy size={16} />
                      </button>
                    </>
                  )}
                  {sale.url && (
                    <a
                      className="primary"
                      href={sale.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {cost.method === "credit"
                        ? "Pagar no Asaas de teste"
                        : "Abrir boleto de teste"}
                    </a>
                  )}
                  <p>
                    Válido até {new Date(sale.expires).toLocaleString("pt-BR")}.
                  </p>
                  {sale.mode === "local" &&
                    (config.demo ? (
                      <div className="shopDemo">
                        {[
                          ["paid", "Simular aprovação"],
                          ["declined", "Simular recusa"],
                          ["expired", "Simular vencimento"],
                        ].map(([action, label]) => (
                          <button
                            className="text"
                            key={action}
                            disabled={busy}
                            onClick={async () => {
                              wait(true);
                              try {
                                result(
                                  await call("simulate", {
                                    action,
                                    ref: sale.ref,
                                  }),
                                );
                              } catch (e) {
                                fail(e.message);
                              } finally {
                                wait(false);
                              }
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p>
                        Confirme o teste no painel de produção. Esta tela
                        atualiza automaticamente.
                      </p>
                    ))}
                </>
              )}
              {pending && config.reminder !== "off" && (
                <button className="text" onClick={() => reminder("off")}>
                  Desativar lembrete
                </button>
              )}
              {sale.status === "paid" ? (
                <p>
                  Seu pedido de teste foi confirmado. Acompanhe a história em
                  Meus livros.
                </p>
              ) : end.includes(sale.status) ? (
                <>
                  <p>
                    O livro completo não foi liberado. Confira os dados e tente
                    novamente.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      receive(null);
                      go(0);
                      accept(false);
                      agree(false);
                      copy(false);
                    }}
                  >
                    Tentar novamente
                  </button>
                </>
              ) : (
                !pending && (
                  <p>Estamos consultando o provedor. Não refaça o pedido.</p>
                )
              )}
            </div>
          )}
        </section>
        <aside className="orderSummary">
          <div className="summaryHeading">
            <BookHeart /> Resumo do pedido
          </div>
          <div className="orderPreview">
            <div className="orderArt">
              <div className="jacket generatedCover">
                <img src={order.cover} alt={title} />
              </div>
              <Star fill="currentColor" />
            </div>
            <div>
              <h2>{title}</h2>
              <p>{config?.names.join(" • ")}</p>
              <strong>
                {format(fmt)} · {copies} un.
              </strong>
            </div>
          </div>
          <div className="orderLine">
            Livros <b>{unit ? money(unit * copies) : "…"}</b>
          </div>
          {!!cost?.discount && (
            <div className="orderLine">
              {cost.code} <b>− {money(cost.discount)}</b>
            </div>
          )}
          <div className="orderLine">
            Frete{" "}
            <b>
              {fmt === "pdf"
                ? "Sem frete"
                : cost
                  ? money(cost.freight)
                  : "Informe o CEP"}
            </b>
          </div>
          {cost?.date && <small>Previsão de teste até {date(cost.date)}</small>}
          <div className="orderLine orderTotal" aria-live="polite">
            Total <strong>{cost ? money(cost.total) : "—"}</strong>
          </div>
          {error && <p role="alert">{error}</p>}
          {config && !config.ready && (
            <p role="alert">Configuração de teste incompleta.</p>
          )}
          {!sale ? (
            <button
              form="shopForm"
              type="submit"
              className="primary"
              disabled={!quote || busy || !config?.ready}
            >
              {busy ? "Processando…" : nextLabel}
              <ArrowRight size={18} />
            </button>
          ) : (
            <button
              className="primary"
              onClick={() => {
                close();
                order.library?.();
              }}
            >
              Abrir Meus livros <BookOpen size={18} />
            </button>
          )}
          <p className="orderNotice">
            <ShieldCheck size={18} />
            Ambiente de teste · sem cobrança ou envio
          </p>
        </aside>
      </div>
    </main>
  );
}

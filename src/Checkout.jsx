import BookCheckout from "./BookCheckout";
import React, { useState, useRef, useLayoutEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Gift,
  Minus,
  Plus,
  Star,
  ShieldCheck,
  Truck,
  Zap,
  CreditCard,
  Barcode,
  Wallet,
  PackageCheck,
  BookHeart,
} from "lucide-react";
import { Jacket, defaultMessage, dragonTitle } from "./Gift";
import { hardcover, maxCopies, shipping, priceOrder, money } from "./order";
import Logo from "./Logo";

function Pix() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      width="29"
      height="29"
      fill="currentColor"
    >
      <path d="M7 7.7 13.2 1.6a4 4 0 0 1 5.6 0L25 7.7h-2a4 4 0 0 0-2.9 1.2l-3.4 3.4a1 1 0 0 1-1.4 0l-3.4-3.4A4 4 0 0 0 9 7.7Z" />
      <path d="M7 24.3 13.2 30.4a4 4 0 0 0 5.6 0L25 24.3h-2a4 4 0 0 1-2.9-1.2l-3.4-3.4a1 1 0 0 0-1.4 0l-3.4 3.4A4 4 0 0 1 9 24.3Z" />
      <path d="M5 9.7h4a2 2 0 0 1 1.5.6l3.4 3.4a3 3 0 0 0 4.2 0l3.4-3.4a2 2 0 0 1 1.5-.6h4l3.5 3.5a4 4 0 0 1 0 5.6L27 22.3h-4a2 2 0 0 1-1.5-.6l-3.4-3.4a3 3 0 0 0-4.2 0l-3.4 3.4a2 2 0 0 1-1.5.6H5l-3.5-3.5a4 4 0 0 1 0-5.6Z" />
    </svg>
  );
}

const methods = [
  {
    id: "pix",
    label: "Pix",
    Icon: Pix,
    hint: "Pagamento com QR Code ou Pix Copia e Cola",
  },
  {
    id: "credit",
    label: "Cartão de crédito",
    Icon: CreditCard,
    hint: "Pagamento na fatura do cartão",
  },
  {
    id: "boleto",
    label: "Boleto bancário",
    Icon: Barcode,
    hint: "Pagamento pelo código de barras",
  },
];
const deliveries = Object.entries(shipping).map(([id, item]) => ({
  id,
  label: item.label,
  Icon: id === "normal" ? Truck : Zap,
  cost: item.price ? money(item.price) : "Incluída",
}));

function Options({ label, items, selected, choose }) {
  return (
    <fieldset className="orderOptions">
      <legend>{label}</legend>
      {items.map(({ id, label: text, cost, Icon, hint }) => (
        <label key={id}>
          <input
            type="radio"
            name={label}
            value={id}
            checked={id === selected}
            onChange={() => choose(id)}
          />
          <span className={"methodIcon " + id} aria-hidden="true">
            <Icon />
          </span>
          <span>
            {text}
            {hint && <small>{hint}</small>}
          </span>
          {cost && <strong>{cost}</strong>}
        </label>
      ))}
    </fieldset>
  );
}

const stages = [
  { label: "Seu livro", title: "Prepare o presente", Icon: Gift },
  { label: "Pagamento", title: "Confira seu pedido", Icon: Wallet },
  { label: "Confirmação", title: "Simulação concluída!", Icon: Check },
];

export default function Checkout({ order, close }) {
  if (order.bookId)
    return (
      <BookCheckout
        order={order}
        close={close}
        methods={methods}
        Options={Options}
      />
    );
  return <SampleCheckout order={order} close={close} />;
}
function SampleCheckout({ order, close }) {
  const titleRef = useRef();
  const [step, go] = useState(0);
  const [input, type] = useState(order.name || "");
  const [message, write] = useState(order.message ?? defaultMessage);
  const [copies, count] = useState(1);
  const [delivery, ship] = useState("normal");
  const [payment, pay] = useState("pix");
  const name = input.trim();
  const title = order.title || dragonTitle(name || "Seu nome");
  const { books, freight, total } = priceOrder(copies, delivery, order.price);
  const done = step === 2;
  const method = methods.find((item) => item.id === payment);

  useLayoutEffect(() => {
    const original = document.title;
    document.title = stages[step].title + " • Whizpic";
    window.scrollTo({ top: 0, behavior: "instant" });
    titleRef.current.focus({ preventScroll: true });
    const escape = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.title = original;
      window.removeEventListener("keydown", escape);
    };
  }, [step, close]);

  return (
    <main className="checkout" aria-labelledby="checkoutTitle">
      <div className="orderBar">
        <div>
          <button className="plain" onClick={step === 1 ? () => go(0) : close}>
            <ArrowLeft size={19} />
            {step === 1 ? "Editar" : "Voltar"}
          </button>
          <Logo href="/" />
          <b>
            <ShieldCheck size={18} /> Simulação
          </b>
        </div>
      </div>
      <ol className="orderSteps" aria-label="Etapas do pedido">
        {stages.map(({ Icon, label }, i) => (
          <li
            key={label}
            className={step >= i ? "reached" : ""}
            aria-current={step === i ? "step" : undefined}
          >
            <span>{step > i ? <Check /> : <Icon />}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="orderBody">
        <section className="orderPanel">
          {done && (
            <div className="celebrate" aria-hidden="true">
              <Check />
              {Array.from({ length: 10 }, (_, i) => (
                <Star
                  fill="currentColor"
                  key={i}
                  style={{ "--spin": i * 36 + "deg" }}
                />
              ))}
            </div>
          )}
          <h1 id="checkoutTitle" ref={titleRef} tabIndex={-1}>
            {stages[step].title}
          </h1>
          {step === 0 ? (
            <form
              id="personalizeOrder"
              onSubmit={(e) => {
                e.preventDefault();
                if (name) go(1);
              }}
            >
              <label>
                Nome da criança
                <input
                  autoComplete="off"
                  readOnly={!!order.age}
                  required
                  pattern=".*\S.*"
                  title="Digite um nome"
                  maxLength={28}
                  value={input}
                  onChange={(e) => type(e.target.value)}
                  placeholder="Ex.: Ana Luísa"
                />
              </label>
              <label>
                Dedicatória <small>• opcional</small>
                <textarea
                  rows="3"
                  maxLength={order.composed ? 350 : 180}
                  readOnly={
                    order.composed === true && order.message !== undefined
                  }
                  value={message}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <Options
                label="Entrega simulada"
                items={deliveries}
                selected={delivery}
                choose={ship}
              />
            </form>
          ) : (
            <>
              {done && (
                <p className="completion">
                  Você terminou a demonstração. Nenhuma cobrança ou pedido real
                  foi feito.
                </p>
              )}
              <div className="letter">
                {order.photo && (
                  <img src={order.photo} alt="Foto da dedicatória" />
                )}
                <strong>Para {name}</strong>
                {message.trim() && <p>{message.trim()}</p>}
              </div>
              {done ? (
                <div className="chosenMethod">
                  <span aria-hidden="true" className={"methodIcon " + payment}>
                    <method.Icon />
                  </span>
                  <span>
                    Pagamento simulado <b>{method.label}</b>
                  </span>
                </div>
              ) : (
                <Options
                  label="Pagamento simulado"
                  items={methods}
                  selected={payment}
                  choose={pay}
                />
              )}
            </>
          )}
        </section>
        <aside className="orderSummary" aria-label="Resumo do pedido">
          <div className="summaryHeading">
            <BookHeart size={22} /> Resumo do pedido
          </div>
          <div className="orderPreview">
            <div className="orderArt">
              {order.composed ? (
                <div className="jacket generatedCover">
                  <img src={order.cover} alt={title} />
                </div>
              ) : (
                <Jacket
                  name={name || "Seu nome"}
                  title={title}
                  cover={order.cover}
                />
              )}
              <Star fill="currentColor" aria-hidden="true" />
            </div>
            <div>
              <h2>{title}</h2>
              <p>
                Capa dura · {order.style || "Realismo"}
                {order.age && " · " + order.age + " anos"}
              </p>
              {order.ending && <p>Final escolhido · {order.ending}</p>}
              <strong>{money(order.price ?? hardcover)} por livro</strong>
            </div>
          </div>
          {step === 0 && (
            <div className="orderLine">
              <b>Exemplares</b>
              <div className="copies">
                <button
                  aria-label="Diminuir quantidade"
                  disabled={copies === 1}
                  onClick={() => count(copies - 1)}
                >
                  <Minus size={17} />
                </button>
                <output>{copies}</output>
                <button
                  aria-label="Aumentar quantidade"
                  disabled={copies === maxCopies}
                  onClick={() => count(copies + 1)}
                >
                  <Plus size={17} />
                </button>
              </div>
            </div>
          )}
          <div className="orderLine">
            {copies} {copies === 1 ? "livro" : "livros"} de capa dura{" "}
            <b>{money(books)}</b>
          </div>
          <div className="orderLine">
            {shipping[delivery].label}{" "}
            <b>{freight ? money(freight) : "Incluída"}</b>
          </div>
          <div className="orderLine orderTotal" aria-live="polite">
            Total simulado <strong>{money(total)}</strong>
          </div>
          {step === 0 ? (
            <button type="submit" form="personalizeOrder" className="primary">
              Ir para o checkout <ArrowRight size={19} />
            </button>
          ) : done ? (
            <button className="primary" onClick={close}>
              Voltar à prévia <BookHeart size={18} />
            </button>
          ) : (
            <button className="primary" onClick={() => go(2)}>
              Confirmar simulação <PackageCheck size={20} />
            </button>
          )}
          <div className="legalLinks">
            <a href="/termos" target="_blank" rel="noopener">
              Termos e cancelamento
            </a>
            <a href="/privacidade" target="_blank" rel="noopener">
              Privacidade
            </a>
          </div>
          <p className="orderNotice">
            <ShieldCheck size={17} />
            Demonstração sem cobrança, impressão ou envio.
          </p>
          {step === 0 && (
            <div className="methodStrip">
              {methods.map(({ id, Icon, label }) => (
                <span key={id} className={id}>
                  <Icon />
                  {label}
                </span>
              ))}
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}

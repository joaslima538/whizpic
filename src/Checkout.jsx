import React, { useState, useRef, useLayoutEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Gift,
  Minus,
  Plus,
  X,
  Star,
  ShieldCheck,
} from "lucide-react";
import { Jacket, defaultMessage, dragonTitle } from "./Gift";
import { hardcover, maxCopies, shipping, priceOrder, money } from "./order";

function Options({ label, items, selected, choose }) {
  return (
    <fieldset className="orderOptions">
      <legend>{label}</legend>
      {items.map(([id, text, cost]) => (
        <label key={id}>
          <input
            type="radio"
            name={label}
            value={id}
            checked={id === selected}
            onChange={() => choose(id)}
          />
          {text}
          {cost && <strong>{cost}</strong>}
        </label>
      ))}
    </fieldset>
  );
}

export default function Checkout({ order, close }) {
  const dialog = useRef();
  const [step, go] = useState(0);
  const [input, type] = useState(order.name || "");
  const [message, write] = useState(order.message || defaultMessage);
  const [copies, count] = useState(1);
  const [delivery, ship] = useState("normal");
  const [payment, pay] = useState("Pix");
  const name = input.trim();
  const title = order.title || dragonTitle(name || "Seu nome");
  const { books, freight, total } = priceOrder(copies, delivery);
  const done = step === 2;
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.scrollTop = 0;
    el.querySelector("h2").focus({ preventScroll: true });
  }, [step]);
  return (
    <dialog
      ref={dialog}
      className="checkout"
      aria-labelledby="checkoutTitle"
      onCancel={close}
    >
      <div className="orderBar">
        <button className="plain" onClick={step === 1 ? () => go(0) : close}>
          <ArrowLeft size={17} />
          {step === 1 ? "Editar" : "Voltar"}
        </button>
        <b>
          <Gift size={17} /> Simulação
        </b>
        <button className="round" aria-label="Fechar simulação" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <div className="orderBody">
        <div className="orderPreview">
          <Jacket name={name || "Seu nome"} title={title} cover={order.cover} />
          <div>
            <h3>{title}</h3>
            <p>
              Capa dura{order.style && " · " + order.style}
              {order.age && " · " + order.age + " anos"}
            </p>
            {order.ending && <p>Final escolhido · {order.ending}</p>}
            <strong>{money(hardcover)} por livro</strong>
          </div>
        </div>
        <div className="orderPanel">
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
          {!done && (
            <div className="orderSteps">
              <b>1. Seu livro</b>
              <span />
              <b aria-current={step === 1 ? "step" : undefined}>2. Checkout</b>
            </div>
          )}
          <h2 id="checkoutTitle" tabIndex={-1}>
            {
              [
                "Prepare o presente",
                "Confira seu pedido",
                "Simulação concluída!",
              ][step]
            }
          </h2>
          {!step ? (
            <form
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
                  maxLength={180}
                  value={message}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <div className="orderLine">
                <b>Exemplares</b>
                <div className="copies">
                  <button
                    type="button"
                    aria-label="Diminuir quantidade"
                    disabled={copies === 1}
                    onClick={() => count(copies - 1)}
                  >
                    <Minus size={17} />
                  </button>
                  <output>{copies}</output>
                  <button
                    type="button"
                    aria-label="Aumentar quantidade"
                    disabled={copies === maxCopies}
                    onClick={() => count(copies + 1)}
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>
              <Options
                label="Entrega simulada"
                items={Object.entries(shipping).map(([id, s]) => [
                  id,
                  s.label,
                  s.price ? money(s.price) : "Incluída",
                ])}
                selected={delivery}
                choose={ship}
              />
              <div className="orderLine orderTotal" aria-live="polite">
                Total simulado <strong>{money(total)}</strong>
              </div>
              <button className="primary">
                Ir para o checkout <ArrowRight size={19} />
              </button>
            </form>
          ) : (
            <>
              <div className="letter">
                {order.photo && (
                  <img src={order.photo} alt="Foto da dedicatória" />
                )}
                <strong>Para {name}</strong>
                {message.trim() && <p>{message.trim()}</p>}
              </div>
              <div className="orderLine">
                {copies} {copies === 1 ? "livro" : "livros"} de capa dura{" "}
                <b>{money(books)}</b>
              </div>
              <div className="orderLine">
                {shipping[delivery].label}{" "}
                <b>{freight ? money(freight) : "Incluída"}</b>
              </div>
              {done ? (
                <div className="orderLine">
                  Pagamento simulado <b>{payment}</b>
                </div>
              ) : (
                <Options
                  label="Pagamento simulado"
                  items={[
                    ["Pix", "Pix"],
                    ["Cartão", "Cartão de crédito"],
                  ]}
                  selected={payment}
                  choose={pay}
                />
              )}
              <div className="orderLine orderTotal">
                Total simulado <strong>{money(total)}</strong>
              </div>
              {done ? (
                <button className="primary" onClick={close}>
                  Voltar à prévia
                </button>
              ) : (
                <button className="primary" onClick={() => go(2)}>
                  Confirmar simulação <Check size={19} />
                </button>
              )}
            </>
          )}
          <p className="orderNotice">
            <ShieldCheck size={17} />
            {done
              ? "Nenhuma cobrança ou pedido real foi feito."
              : "Demonstração sem cobrança, impressão ou envio."}
          </p>
        </div>
      </div>
    </dialog>
  );
}

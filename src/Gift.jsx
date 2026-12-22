import { artStyles } from "../assets/piloto/styles";
import React, { useState } from "react";
import { ArrowRight, BookOpen, Gift, Sparkles, Star } from "lucide-react";

export const defaultMessage =
  "Que você nunca perca a alegria de imaginar novos mundos. Esta aventura é sua!";
export const sampleMessage =
  "Que a sua curiosidade sempre te leve além das estrelas! Com amor, mamãe.";
export const dragonTitle = (name) => name + " e o dragão das nuvens";

export function Jacket({ name, cover, title }) {
  const size = Math.min(10, 122 / name.length);
  return (
    <div className={"jacket" + (cover ? " illustrated" : "")}>
      <img
        src={cover || "/art/gift.webp"}
        alt={cover ? title : "Pingo abraça uma estrela entre as nuvens"}
        loading="lazy"
      />
      <div className="jacketTitle">
        {cover && <small>Uma aventura de</small>}
        <span style={{ fontSize: size + "cqw" }}>{name}</span>
        {!cover && <small>e o dragão das nuvens</small>}
      </div>
    </div>
  );
}

export function GiftDemo({ open, checkout, active }) {
  const [input, type] = useState("");
  const name = input.trim() || "Miguel";
  return (
    <section className="giftDemo" id="presente">
      <div className="wrap">
        <div className="giftText">
          <div className="eyebrow">
            <Gift size={20} /> Um presente só seu
          </div>
          <h2>
            Quem vai voar <br />
            com o <em>Pingo?</em>
          </h2>
          <p>
            Escreva um nome e veja a capa mudar. Depois, leiam juntos a aventura
            do dragão que encontrou uma estrela perdida.
          </p>
          <label>
            Nome na capa
            <span className="magicInput">
              <input
                maxLength={28}
                autoComplete="off"
                value={input}
                placeholder="Miguel"
                onChange={(e) => type(e.target.value)}
              />
              <Sparkles aria-hidden="true" />
            </span>
          </label>
        </div>
        <div className="displayBook">
          <svg
            aria-hidden="true"
            className="magicTrail"
            viewBox="0 0 600 360"
            fill="none"
          >
            <path
              d="M8 240C115 210 75 115 40 158S90 330 347 256S623 36 551 90S524 215 594 189"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="2 12"
            />
          </svg>
          {[0, 1, 2, 3].map((n) => (
            <Star
              className={"wish wish" + n}
              key={n}
              fill="currentColor"
              aria-hidden="true"
            />
          ))}
          <Jacket name={name} />
        </div>
        <div className="giftActions">
          <button className="primary" onClick={() => open("sample", 0, name)}>
            <BookOpen size={19} />
            Ler com esse nome
          </button>
          <button
            className="plain"
            onClick={() =>
              checkout({
                name,
                message: sampleMessage,
                style: artStyles.find((s) => s.id === active).label,
              })
            }
          >
            Simular pedido <ArrowRight size={18} />
          </button>
          <p>Experimente até o checkout, sem cobrança.</p>
        </div>
      </div>
    </section>
  );
}
export function Bedtime() {
  return (
    <section className="bedtime">
      <img
        loading="lazy"
        src="/art/reading.webp"
        alt="Mãe e filha leem juntas enquanto Pingo voa para fora do livro."
      />
      <div className="wrap">
        <h2>
          Só mais uma <br />
          <em>história?</em>
        </h2>
        <p>
          Apaguem as luzes, façam uma cabaninha e descubram quem se esconde
          entre as páginas.
        </p>
        <a className="primary" href="#presente">
          <Sparkles size={20} /> Personalizar a capa
        </a>
      </div>
    </section>
  );
}

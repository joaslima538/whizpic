import React, { useState } from "react";
import {
  Sparkles,
  ArrowRight,
  ChevronsLeftRight,
  MoveHorizontal,
} from "lucide-react";
import { artStyles, preferredStyle, styleKey } from "../assets/piloto/styles";

export function StyleScene() {
  const [active, setActive] = useState(preferredStyle);
  function select(id) {
    setActive(id);
    try {
      sessionStorage.setItem(styleKey, id);
    } catch {}
  }
  return (
    <div className="world">
      <div className="scene">
        {artStyles.map(({ id, label }) => (
          <img
            key={id}
            aria-hidden={active !== id}
            className={active === id ? "selected" : ""}
            fetchPriority={active === id ? "high" : "low"}
            src={"/art/hero-" + id + ".webp"}
            alt={
              "Estilo " +
              label +
              ". Um menino e seu dragão voam das páginas de um livro."
            }
          />
        ))}
      </div>
      <div className="constellation" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <i key={n} />
        ))}
      </div>
      <div
        role="group"
        className="artPicker"
        aria-label="Compare os estilos de ilustração"
      >
        {artStyles.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={active === id}
            onClick={() => select(id)}
          >
            <img src={"/assets/piloto/face-" + id + ".webp"} alt="" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PortraitDemo() {
  const [position, move] = useState(37);
  return (
    <section id="realismo" className="realism">
      <div className="wrap">
        <div>
          <div className="eyebrow">
            <Sparkles size={20} />
            Realismo Whizpic
          </div>
          <h2>
            O sorriso é dela.
            <br />O universo é <em>novo.</em>
          </h2>
          <p>
            No Estúdio, uma foto vira referência para o rosto. O traje, o corpo
            e cada cantinho da aventura ganham traços de ilustração.
          </p>
          <p className="hint">
            <MoveHorizontal size={23} />
            Arraste para comparar a foto e a ilustração
          </p>
          <a
            className="primary"
            href="#/create"
            onClick={() => {
              try {
                sessionStorage.setItem(styleKey, "realista");
              } catch {}
            }}
          >
            Criar no estilo realista <ArrowRight size={18} />
          </a>
        </div>
        <div className="compare" style={{ "--position": position + "%" }}>
          <img
            loading="lazy"
            src="/art/portrait-1.webp"
            alt="Exemplo de uma menina como astronauta num mundo ilustrado"
          />
          <img
            loading="lazy"
            className="before"
            src="/art/portrait-0.webp"
            alt="Retrato de exemplo da mesma menina no jardim"
          />
          <span className="divider">
            <ChevronsLeftRight />
          </span>
          <span className="caption" hidden={position < 24}>
            Foto
          </span>
          <span className="caption after" hidden={position > 69}>
            No livro
          </span>
          <input
            type="range"
            min="0"
            max="100"
            aria-label="Comparar foto e ilustração"
            aria-valuetext={
              position + "% foto, " + (100 - position) + "% ilustração"
            }
            value={position}
            onChange={(e) => move(Number(e.target.value))}
          />
        </div>
      </div>
    </section>
  );
}

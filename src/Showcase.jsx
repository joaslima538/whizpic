import React, { useState } from "react";
import {
  Sparkles,
  Clapperboard,
  ArrowRight,
  ChevronsLeftRight,
  MoveHorizontal,
} from "lucide-react";
import {
  showcaseStyles,
  preferredStyle,
  styleKey,
} from "../assets/piloto/styles";

export function useShowcaseStyle() {
  const [active, setActive] = useState(() => preferredStyle(showcaseStyles));
  function select(id) {
    setActive(id);
    try {
      sessionStorage.setItem(styleKey, id);
    } catch {}
  }
  return { active, select };
}

export function StyleScene({ active, select }) {
  return (
    <div className="world">
      <div className="scene">
        {showcaseStyles.map(({ id, label }) => (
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
        {showcaseStyles.map(({ id, label }) => (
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

export function PortraitDemo({ pick, active, select }) {
  const cinema = active === "3d";
  const [position, move] = useState(37);
  return (
    <section id="realismo" className="realism">
      <div className="wrap">
        <div>
          <div className="eyebrow">
            <Sparkles size={20} />
            Antes e depois
          </div>
          <h2>
            O sorriso é dela.
            <br />O universo é <em>novo.</em>
          </h2>
          <p>
            {cinema
              ? "No 3D, os cachos ganham volume e os olhos refletem a luz das estrelas. Até o sorriso ganha traços de animação."
              : "No Realista, a foto guia o rosto. O traje, o corpo e cada cantinho da aventura ganham traços de ilustração."}
          </p>
          <div
            className="compareStyles"
            role="group"
            aria-label="Estilo do antes e depois"
          >
            {showcaseStyles.map(({ id, label }) => (
              <button
                key={id}
                aria-label={"Comparar com " + label}
                aria-pressed={active === id}
                onClick={() => {
                  select(id);
                  if (position > 70) move(37);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="hint">
            <MoveHorizontal size={23} />
            Arraste para comparar a foto e a ilustração
          </p>
          <button className="primary" onClick={pick}>
            Testar com minha foto <ArrowRight size={18} />
          </button>
        </div>
        <div className="compare" style={{ "--position": position + "%" }}>
          <img
            loading="lazy"
            src={cinema ? "/art/portrait-3d.webp" : "/art/portrait-1.webp"}
            alt={"Menina astronauta no estilo " + (cinema ? "3D" : "Realista")}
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
            {cinema ? "3D" : "Realista"}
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

const scenes = [
  {
    src: "family-3d",
    label: "A chave alada",
    alt: "Uma menina e sua mãe descobrem uma chave com asas no jardim de uma casinha azul.",
  },
  {
    src: "hero-3d",
    label: "O primeiro voo",
    alt: "Um menino de cachecol vermelho voa com Pingo sobre uma vila entre as nuvens.",
  },
  {
    src: "sample-3d-1",
    position: "center 71%",
    label: "A estrela perdida",
    alt: "Um menino e um dragão admiram uma estrelinha na palma da mão.",
  },
  {
    src: "sample-3d-2",
    position: "center top",
    label: "De volta ao céu",
    alt: "No alto da torre, os amigos acenam para a estrela que voltou ao céu.",
  },
];

export function Cinema({ select }) {
  const [current, show] = useState(0);
  const scene = scenes[current];
  return (
    <section className="cinema" id="cinema" aria-labelledby="cinema-title">
      <div className="wrap">
        <div className="cinemaFrame">
          <img
            key={scene.src}
            loading="lazy"
            src={"/art/" + scene.src + ".webp"}
            style={{ objectPosition: scene.position }}
            alt={scene.alt}
          />
          <span aria-live="polite">{scene.label}</span>
        </div>
        <div className="cinemaCopy">
          <div className="eyebrow">
            <Clapperboard size={22} /> Ilustração digital 3D
          </div>
          <h2 id="cinema-title">
            Sua família <em>em cena!</em>
          </h2>
          <p>
            Uma chave com asas, um dragão nas nuvens… Escolham a aventura e
            criem um livro com até dois personagens da família.
          </p>
        </div>
        <div className="cinemaControls">
          <div className="filmstrip" role="group" aria-label="Cenas em 3D">
            {scenes.map(({ src, label }, index) => (
              <button
                key={src}
                aria-label={label}
                aria-pressed={current === index}
                onClick={() => show(index)}
              >
                <img src={"/art/" + src + ".webp"} loading="lazy" alt="" />
              </button>
            ))}
          </div>
          <a className="primary" href="#/create" onClick={() => select("3d")}>
            Criar livro em 3D <ArrowRight size={19} />
          </a>
        </div>
      </div>
    </section>
  );
}

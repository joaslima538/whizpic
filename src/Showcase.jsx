import React, { useState } from "react";
import {
  Sparkles,
  BookOpen,
  ArrowRight,
  ChevronsLeftRight,
  MoveHorizontal,
} from "lucide-react";
import ZoomButton from "./ZoomButton";

export function StyleScene() {
  return (
    <div className="world">
      <div className="scene">
        <img
          className="selected"
          fetchPriority="high"
          src="/art/hero-realista.webp"
          alt="Um menino e seu dragão voam das páginas de um livro."
        />
      </div>
      <div className="constellation" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <i key={n} />
        ))}
      </div>
    </div>
  );
}

export function PortraitDemo({ pick }) {
  const [zoomed, setZoomed] = useState(false);
  const fullView = useState(37);
  const [detailPosition, setDetailPosition] = useState(0);
  const [position, move] = zoomed
    ? [detailPosition, setDetailPosition]
    : fullView;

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
            No Realismo, o rosto mantém os traços da foto. O traje, o corpo e o
            universo ao redor ganham vida em desenho.
          </p>
          <p className="hint">
            <MoveHorizontal size={23} />
            Arraste para comparar a foto e a ilustração
          </p>
          <button className="primary" onClick={pick}>
            Testar com minha foto <ArrowRight size={18} />
          </button>
        </div>
        <div
          className="compare"
          data-zoomed={zoomed}
          style={{ "--position": position + "%" }}
        >
          <div className="photoLayer">
            <img
              loading="lazy"
              src="/art/portrait-1.webp"
              alt="Menina astronauta no estilo Realismo"
            />
          </div>
          <div className="photoLayer before">
            <img
              loading="lazy"
              src="/art/portrait-0.webp"
              alt="Retrato de exemplo da mesma menina no jardim"
            />
          </div>
          <span className="divider">
            <ChevronsLeftRight />
          </span>
          <span className="caption" hidden={position < 24}>
            Foto
          </span>
          <span className="caption after" hidden={position > 69}>
            Realismo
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
          <ZoomButton zoomed={zoomed} setZoomed={setZoomed} />
        </div>
      </div>
    </section>
  );
}

const scenes = [
  {
    src: "hero-realista",
    label: "O primeiro voo",
    alt: "Um menino de cachecol vermelho voa com Pingo sobre uma vila entre as nuvens.",
  },
  {
    src: "sample-realista-1",
    position: "center 71%",
    label: "A estrela perdida",
    alt: "Um menino e um dragão admiram uma estrelinha na palma da mão.",
  },
  {
    src: "sample-realista-2",
    position: "center top",
    label: "De volta ao céu",
    alt: "No alto da torre, os amigos acenam para a estrela que voltou ao céu.",
  },
];

export function Cinema({ open }) {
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
            <BookOpen size={22} /> Por dentro do livro
          </div>
          <h2 id="cinema-title">
            Um voo <em>com Pingo!</em>
          </h2>
          <p>
            Pingo encontrou uma estrelinha perdida. Quem vai ajudá-lo a levá-la
            de volta ao céu? Escolha uma cena para espiar a aventura.
          </p>
        </div>
        <div className="cinemaControls">
          <div
            className="filmstrip"
            role="group"
            aria-label="Cenas da história"
          >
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
          <button className="primary" onClick={() => open("sample")}>
            Ler com Pingo <ArrowRight size={19} />
          </button>
        </div>
      </div>
    </section>
  );
}

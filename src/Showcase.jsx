import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Sparkles,
  Clapperboard,
  Pause,
  Play,
  Camera,
  Check,
  BookOpen,
  Star,
  ArrowRight,
  ChevronsLeftRight,
  MoveHorizontal,
} from "lucide-react";
import ZoomButton from "./ZoomButton";
import { artStyles, preferredStyle, styleKey } from "../assets/piloto/styles";

const portrait = (id) =>
  "/art/portrait-" + (id === "realista" ? "1" : id) + ".webp";

export function useShowcaseStyle() {
  const [active, setActive] = useState(preferredStyle);
  const [playing, play] = useState(
    () =>
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !location.hash &&
      !preferredStyle(null),
  );
  const [frame, setFrame] = useState(0);
  const hero = useRef(null);
  const displayed = playing ? artStyles[frame].id : active;
  const select = useCallback((id) => {
    play(false);
    setActive(id);
    try {
      sessionStorage.setItem(styleKey, id);
    } catch {}
  }, []);
  function toggle() {
    if (playing) select(displayed);
    else {
      setFrame(artStyles.findIndex((s) => s.id === active));
      play(true);
    }
  }
  useEffect(() => {
    if (!playing) return;
    const stop = () => play(false);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop();
    });
    observer.observe(hero.current);
    motion.addEventListener("change", stop);
    const timer = setInterval(
      () => setFrame((i) => (i + 1) % artStyles.length),
      4200,
    );
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", stop);
      clearInterval(timer);
    };
  }, [playing]);
  return { active, select, displayed, playing, toggle, hero };
}

export function StyleScene({
  displayed: active,
  select,
  playing,
  toggle,
  hero,
}) {
  return (
    <div className="world" ref={hero} data-playing={playing}>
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
            <span>{label}</span>
          </button>
        ))}
      </div>
      <button
        className="stylePlayback"
        aria-label={playing ? "Pausar apresentação" : "Reproduzir apresentação"}
        onClick={toggle}
      >
        {playing ? (
          <Pause size={17} fill="currentColor" />
        ) : (
          <Play size={17} fill="currentColor" />
        )}
      </button>
    </div>
  );
}

const adventures = [
  {
    label: "No espaço",
    image: portrait,
    alt: "Uma astronauta abraça um bichinho azul",
  },
  {
    label: "Nas nuvens",
    image: (id) => "/art/hero-" + id + ".webp",
    alt: "Um menino voa com um dragão",
  },
  {
    label: "À luz das estrelas",
    image: (id) => "/art/sample-" + id + "-1.webp",
    alt: "Dois amigos encontram uma estrela",
  },
];

export function StyleGallery({ active, select, open, pick }) {
  const [index, setIndex] = useState(0);
  const scene = adventures[index];
  const chosen = artStyles.find((style) => style.id === active);
  return (
    <section id="estilos" className="styleShow" aria-labelledby="stylesHeading">
      <div className="wrap">
        <h2 id="stylesHeading">
          Uma aventura, <em>três estilos!</em>
          <svg aria-hidden="true" viewBox="0 0 76 66" fill="none">
            <path
              d="M3 58Q55 45 58 23Q58 3 37 31Q21 56 67 46"
              stroke="#ad8bf9"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="3 7"
            />
          </svg>
          <Star aria-hidden="true" fill="currentColor" />
        </h2>
        <p>
          Troque de cena e escolha o jeito de contar a história do seu filho.
        </p>
        <div
          className="adventureTabs"
          role="group"
          aria-label="Cena da comparação"
        >
          {adventures.map(({ label }, i) => (
            <button
              key={label}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="styleTrio"
          role="group"
          aria-label={scene.alt + ". Escolha o estilo do livro"}
        >
          {artStyles.map(({ id, label, description }, i) => (
            <button
              className="edition"
              key={id}
              aria-pressed={active === id}
              onClick={() => select(id)}
            >
              <span className="editionFrame">
                <img
                  key={index}
                  src={scene.image(id)}
                  loading="lazy"
                  alt=""
                  style={{ "--delay": i * 80 + "ms" }}
                />
                {active === id && (
                  <span className="editionCheck">
                    <Check strokeWidth={3} />
                  </span>
                )}
              </span>
              <strong>
                <span className="visuallyHidden">Escolher </span>
                {label}
              </strong>
              <span className="editionDescription">{description}</span>
            </button>
          ))}
        </div>
        <p className="editionHint" aria-live="polite">
          {chosen.description}.
        </p>
        <div className="trioActions">
          <button className="primary" onClick={pick}>
            <Camera size={20} /> Usar minha foto
          </button>
          <button className="plain" onClick={() => open("sample")}>
            <BookOpen size={20} /> Folhear em {chosen.label}
          </button>
        </div>
        <a className="compareJump" href="#realismo">
          Comparar com a foto original <ArrowRight size={15} />
        </a>
      </div>
    </section>
  );
}

export function PortraitDemo({ pick, active, select }) {
  const { label } = artStyles.find((s) => s.id === active);
  const [zoomed, setZoomed] = useState(false);
  const fullView = useState(37);
  const [detailPosition, setDetailPosition] = useState(0);
  const [position, move] = zoomed
    ? [detailPosition, setDetailPosition]
    : fullView;
  useEffect(() => {
    function openPortrait() {
      if (window.location.hash !== "#rosto-3d") return;
      select("3d");
      setZoomed(true);
      setDetailPosition(0);
      document
        .getElementById("realismo")
        .scrollIntoView({ block: "center", behavior: "instant" });
    }
    openPortrait();
    window.addEventListener("hashchange", openPortrait);
    return () => window.removeEventListener("hashchange", openPortrait);
  }, [select]);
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
            {
              {
                realista:
                  "No Realismo, o rosto mantém os traços da foto. O traje, o corpo e o universo ao redor ganham vida em desenho.",
                "3d": "No 3D, repare no brilho dos olhos, na luz entre os fios de cabelo e no espacinho entre os dentes quando ela sorri.",
                digital:
                  "Na Ilustração digital, o lápis desenha cada mecha e as pinceladas de guache dão cor ao sorriso, ao traje e às estrelas.",
              }[active]
            }
          </p>
          <div
            className="compareStyles"
            role="group"
            aria-label="Estilo do antes e depois"
          >
            {artStyles.map(({ id, label }) => (
              <button
                key={id}
                aria-label={"Comparar com " + label}
                aria-pressed={active === id}
                onClick={() => {
                  select(id);
                  if (position > 70) move(zoomed ? 0 : 37);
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
        <div
          id="rosto-3d"
          className="compare"
          data-zoomed={zoomed}
          style={{ "--position": position + "%" }}
        >
          <div className="photoLayer">
            <img
              loading="lazy"
              src={portrait(active)}
              alt={"Menina astronauta no estilo " + label}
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
            {label}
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
            <Clapperboard size={22} /> Animação 3D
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
            Criar meu livro em 3D <ArrowRight size={19} />
          </a>
        </div>
      </div>
    </section>
  );
}

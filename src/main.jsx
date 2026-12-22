import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ChevronDown,
  Sparkles,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Play,
  Menu,
  X,
  Star,
  Plus,
  Heart,
  Camera,
  BookHeart,
} from "lucide-react";
import PhotoPreview from "./PhotoPreview";
import {
  StyleScene,
  PortraitDemo,
  Cinema,
  StyleGallery,
  useShowcaseStyle,
} from "./Showcase";
import { books } from "./books";
import Studio from "./Studio";
import Adventures, { BookButton, useStoryShelf } from "./Adventures";
import { platformAPI } from "../assets/piloto/studio.js";
import "@fontsource-variable/nunito";
import "@fontsource/fredoka-one/latin-400.css";
import "./style.css";
import { GiftDemo, Bedtime } from "./Gift";
import Checkout from "./Checkout";
import "./gift.css";
import "./styles-gallery.css";
import "./adventures.css";

const categories = ["Todas", ...new Set(books.map((b) => b.category))];
const steps = [
  [
    "Escolha a aventura",
    "Invente um enredo no Estúdio ou escolha um livro da coleção para personalizar.",
  ],
  [
    "Apresente o protagonista",
    "Conte como é a criança ou envie uma foto autorizada. Escolha entre Realismo e 3D.",
  ],
  [
    "Abra seu livro",
    "Revise a história, aprove a capa e veja cada página ganhar vida. Depois, guarde o livro em PDF.",
  ],
];
const faq = [
  [
    "Como meu filho aparece nas ilustrações?",
    "Toque em Enviar foto e escolha uma imagem JPG, PNG ou WebP de até 15 MB. Depois da autorização, a IA cria dois retratos da mesma aventura. No Realismo, o rosto mantém o aspecto natural e o corpo e o cenário são ilustrados. No 3D, a criança vira personagem de animação, com proporções faciais naturais e iluminação de cinema. A semelhança pode variar. O livro completo é criado à parte no Estúdio.",
  ],
  [
    "Posso criar sem enviar uma foto?",
    "Sim. No Estúdio, descreva o cabelo, o rosto e outros detalhes da criança. Você também pode fazer uma prévia rápida usando apenas o nome e a idade.",
  ],
  [
    "O que está incluído na prévia rápida?",
    "Na prévia rápida, o nome e a idade da criança entram no texto. Durante a leitura, vocês podem escolher entre dois finais. A foto opcional aparece ao lado da dedicatória. As ilustrações de cada aventura são fixas.",
  ],
  [
    "Preciso pagar para ver o livro?",
    "Você pode criar, ler e salvar os oito livros digitais de graça e sem cadastro. Não oferecemos impressão ou entrega de livros físicos.",
  ],
  [
    "Como funciona a simulação do pedido?",
    "Personalize a capa com um nome, uma ilustração da coleção ou uma prévia gerada com sua foto. Escreva uma dedicatória e teste quantidades, frete e formas de pagamento. Os preços são ilustrativos. O checkout não pede dados bancários ou endereço, não faz cobranças e não envia pedidos.",
  ],
  [
    "Onde ficam as fotos e os livros?",
    "Na prévia com IA, a foto é enviada à OpenAI após sua autorização. A Whizpic não grava a foto nem os retratos em disco. Baixe os resultados antes de fechar. Nas prévias rápidas das coleções, tudo acontece no seu navegador. A foto fica na memória durante a criação e só é salva neste navegador se você guardar o livro. Para apagar, vá em Meus livros. Limpar os dados do site também apaga os livros. No Estúdio com IA, os dados da história e as fotos autorizadas são enviados para processamento pela OpenAI.",
  ],
  [
    "Posso baixar uma cópia?",
    "Sim! No leitor, use Imprimir / PDF. Na janela de impressão, escolha salvar como PDF, se disponível no seu dispositivo.",
  ],
];
function Logo() {
  return (
    <a className="logo" href="#inicio" aria-label="Whizpic, início">
      wh
      <span>
        i<Star size={16} strokeWidth={3.6} fill="currentColor" />
      </span>
      zpic
    </a>
  );
}
function Header({ open, filter }) {
  const [menu, setMenu] = useState(false),
    [drop, setDrop] = useState(false);
  const header = useRef();
  function close() {
    setMenu(false);
    setDrop(false);
  }
  useEffect(() => {
    const outside = (e) => {
      if (!header.current.contains(e.target)) close();
    };
    const escape = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <header
      ref={header}
      onClick={(e) => {
        if (e.target.closest("a,.actions button")) close();
      }}
    >
      <div className="wrap bar">
        <Logo />
        <nav className={menu ? "active" : ""}>
          <a href="#aventuras">Testar rostos</a>
          <a href="#estilos">Estilos</a>
          <div className="drop">
            <button aria-expanded={drop} onClick={() => setDrop(!drop)}>
              Coleções <ChevronDown size={16} />
            </button>
            {drop && (
              <div className="dropdown">
                {categories.map((c) => (
                  <a href="#colecoes" key={c} onClick={() => filter(c)}>
                    {c === "Todas" ? "Todas as coleções" : c}
                  </a>
                ))}
                <a href="#estudio">Coleção do Estúdio</a>
              </div>
            )}
          </div>
          <a href="#como">Como funciona</a>
          <a href="#estudio">Estúdio IA</a>
        </nav>
        <div className="actions">
          <button className="my" onClick={() => open("library")}>
            <BookOpen size={21} />
            Meus livros
          </button>
          <a className="primary" href="#/create">
            <Sparkles size={18} /> Criar meu livro
          </a>
        </div>
        <button
          className="toggle"
          aria-label="Menu"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
function Rays() {
  return (
    <svg
      className="rays"
      viewBox="0 0 50 50"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M8 24L14 6M20 30L40 15M25 42L43 40" />
    </svg>
  );
}
function Hero({ open, pick, style }) {
  return (
    <section className="hero">
      <div className="wrap herowrap">
        <div className="copy">
          <h1>
            Seu filho é o<br />
            <span>
              protagonista
              <svg aria-hidden="true" viewBox="0 0 440 25">
                <path
                  d="M3 18 Q156 -9 357 6 Q415 11 438 21 Q300 8 206 13 Q94 16 8 25 Q-1 25 3 18"
                  fill="#ffcb37"
                />
              </svg>
            </span>
            <br />
            da história!
            <Rays />
          </h1>
          <p>
            Envie uma foto e veja seu filho voar com o dragão Pingo em dois
            estilos, Realismo e 3D.
          </p>
          <div
            className="heroactions"
            onClickCapture={() => style.select(style.displayed)}
          >
            <button className="primary big" onClick={pick}>
              <Camera size={23} />
              Enviar foto
              <ArrowRight size={21} />
            </button>
            <button className="example" onClick={() => open("sample")}>
              <span>
                <Play size={15} fill="currentColor" />
              </span>{" "}
              Ver exemplo
            </button>
          </div>
          <a
            className="giftLink"
            href="#presente"
            onClick={() => style.select(style.displayed)}
          >
            <BookHeart size={18} /> Testar com um nome, sem foto{" "}
            <ChevronRight size={16} />
          </a>
        </div>
        <StyleScene {...style} />
      </div>
      <svg
        aria-hidden="true"
        className="wave"
        preserveAspectRatio="none"
        viewBox="0 0 1440 64"
      >
        <path
          fill="white"
          d="M0 23C183 62 358 50 567 31S885 9 1084 34S1327 53 1440 24V65H0Z"
        />
      </svg>
    </section>
  );
}
// Start with the titles that are not in the four-book face selector.
const collectionBooks = [...books.slice(4), ...books.slice(0, 4)];

function Collection({ open, category, filter, checkout }) {
  const personalize = (book) => open("child", book.id);
  const {
    selected: reading,
    openBook,
    reader,
  } = useStoryShelf({ checkout, personalize, category });
  const [all, setAll] = useState(false);
  const list = useRef();
  const selected = collectionBooks.filter(
    (b) => category === "Todas" || category === b.category,
  );
  function move(dir) {
    const el = list.current,
      max = el.scrollWidth - el.clientWidth;
    const distance = el.children[1].offsetLeft - el.children[0].offsetLeft;
    el.scrollTo({
      left:
        dir > 0 && el.scrollLeft >= max - 1
          ? 0
          : dir < 0 && el.scrollLeft < 1
            ? max
            : el.scrollLeft + dir * distance,
      behavior: "smooth",
    });
  }
  return (
    <section
      id="colecoes"
      className={"adventures collectionStage" + (reading ? " isReading" : "")}
      aria-labelledby={reading ? "collectionStoryHeading" : "collectionHeading"}
    >
      <div className="wrap collection" inert={!!reading}>
        <div className="sectionhead">
          <h2 id="collectionHeading">
            {category === "Todas" ? "Nossas coleções" : category}
            <Rays />
          </h2>
          <div className="controls">
            <button
              className="text"
              onClick={() => {
                if (category !== "Todas") {
                  filter("Todas");
                  setAll(true);
                } else setAll(!all);
              }}
            >
              {all && category === "Todas" ? "Ver menos" : "Ver todas"}
              <ArrowRight size={17} />
            </button>
            {!all && category === "Todas" && (
              <>
                <button
                  className="round"
                  aria-label="Anterior"
                  onClick={() => move(-1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="round"
                  aria-label="Próxima"
                  onClick={() => move(1)}
                >
                  <ChevronRight />
                </button>
              </>
            )}
          </div>
        </div>
        <p className="shelfIntro">
          Toque na capa para folhear ou personalize com o nome e a idade da
          criança.
        </p>
        <div
          key={category}
          ref={list}
          className={"shelf " + (all || category !== "Todas" ? "expanded" : "")}
        >
          {selected.map((b) => (
            <article className="book" key={b.id}>
              <BookButton
                className="collectionChoice"
                book={b}
                selected={reading}
                openBook={openBook}
              />
              <span className="bookDetails">
                {b.category} · {b.age}
              </span>
              <button
                type="button"
                className="personalizeBook"
                aria-label={"Personalizar " + b.title}
                onClick={() => personalize(b)}
              >
                <Sparkles size={16} />
                Personalizar
              </button>
            </article>
          ))}
        </div>
        <button className="primary quick" onClick={() => open("choose")}>
          <Sparkles size={18} />
          Criar prévia grátis
        </button>
      </div>
      {reader}
    </section>
  );
}
function StudioCollection() {
  const [catalog, setCatalog] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    platformAPI("collections", { signal: controller.signal })
      .then(setCatalog)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return (
    <section className="wrap originals" id="estudio">
      <div className="studioIntro">
        <h2>Estúdio com IA</h2>
        <p>
          Invente uma história ou adapte um livro da coleção. Revise o roteiro e
          aprove a capa antes de ilustrar as páginas.
        </p>
        <a className="primary" href="#/create">
          <Sparkles size={18} /> Criar do zero
        </a>
        <a href="#/home" className="text">
          Meu estúdio <ArrowRight size={16} />
        </a>
      </div>
      <div className="originalList">
        {failed ? (
          <p role="status">
            Não conseguimos carregar a coleção.{" "}
            <a href="#/collection">Tentar no estúdio</a>
          </p>
        ) : !catalog ? (
          <p role="status">Carregando coleção…</p>
        ) : !catalog.length ? (
          <p>Novos livros em breve.</p>
        ) : (
          catalog.slice(0, 4).map((item) => (
            <article key={item.id}>
              {item.cover ? (
                <img loading="lazy" src={item.cover} alt="" />
              ) : (
                <BookHeart size={48} />
              )}
              <div>
                <h3>{item.title}</h3>
                <a href={"#/create/" + item.id}>Personalizar</a>
                <a href={item.pdf} target="_blank" rel="noopener">
                  Ver PDF
                </a>
              </div>
            </article>
          ))
        )}
        {catalog?.length > 4 && (
          <a href="#/collection">Ver coleção completa →</a>
        )}
      </div>
    </section>
  );
}
function App() {
  const [view, setView] = useState(null),
    [category, filter] = useState("Todas");
  const style = useShowcaseStyle();
  const input = useRef();
  const photoSequence = useRef(0);
  function pick() {
    input.current.click();
  }
  const [order, checkout] = useState(null);
  useEffect(() => {
    const section = window.location.hash.slice(1);
    if (
      [
        "presente",
        "cinema",
        "realismo",
        "estilos",
        "aventuras",
        "colecoes",
      ].includes(section)
    )
      document.getElementById(section).scrollIntoView({ behavior: "instant" });
  }, []);
  function open(screen, id = 0, sampleName) {
    setView({ screen, id, sampleName });
  }
  return (
    <div id="inicio">
      <Header open={open} filter={filter} />
      <main>
        <input
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Foto para as duas prévias"
          ref={input}
          onChange={(e) => {
            const file = e.target.files[0];
            e.target.value = "";
            if (file)
              setView({ screen: "photo", file, key: ++photoSequence.current });
          }}
        />
        <Hero open={open} pick={pick} style={style} />
        <Adventures checkout={checkout} />
        <StyleGallery {...style} open={open} pick={pick} />
        <Collection {...{ open, category, filter, checkout }} />
        <GiftDemo open={open} checkout={checkout} active={style.active} />
        <PortraitDemo pick={pick} {...style} />
        <Cinema select={style.select} />
        <section className="how" id="como">
          <div className="wrap">
            <h2>
              Como funciona
              <Rays />
            </h2>
            <div className="steps">
              {steps.map(([title, text], i) => (
                <div key={title}>
                  <div className="bubble">
                    <img
                      loading="lazy"
                      src={"/art/step-" + i + ".webp"}
                      alt=""
                    />
                    <b>{i + 1}</b>
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            <a className="primary big" href="#/create">
              <Sparkles />
              Começar minha história
            </a>
            <a
              className="watchDemo"
              href="/simulacao.mp4"
              target="_blank"
              rel="noopener"
            >
              <Play size={16} fill="currentColor" /> Assistir à simulação do
              pedido
            </a>
          </div>
        </section>
        <StudioCollection />
        <section className="faq wrap" id="duvidas">
          <h2>Dúvidas frequentes</h2>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
        <Bedtime />
      </main>
      <footer>
        <div className="wrap">
          <Logo />
          <a href="#duvidas">Dúvidas</a>
          <a href="#/admin">Administração</a>
          <span className="credit">
            Feito com <Heart size={16} fill="currentColor" /> para pequenos
            leitores
          </span>
          <button className="my" onClick={() => open("library")}>
            <BookOpen size={20} />
            Meus livros
          </button>
        </div>
      </footer>
      {view?.screen === "photo" ? (
        <PhotoPreview
          checkout={checkout}
          style={style.active}
          select={style.select}
          file={view.file}
          key={view.key}
          pick={pick}
          close={() => setView(null)}
        />
      ) : (
        view && (
          <Studio
            sampleStyle={style.active}
            checkout={checkout}
            {...view}
            close={() => setView(null)}
          />
        )
      )}
      {order && <Checkout order={order} close={() => checkout(null)} />}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);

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
  Plus,
  Heart,
  Camera,
  BookHeart,
} from "lucide-react";
import Logo from "./Logo";
import BookCreator from "./BookCreator";
import PhotoPreview from "./PhotoPreview";
import { StyleScene, PortraitDemo, Cinema } from "./Showcase";
import { books } from "./books";
import Studio from "./Studio";
import Adventures, { BookButton, useStoryShelf } from "./Adventures";
import { platformAPI } from "../assets/piloto/studio.js";
import "@fontsource-variable/nunito";
import "@fontsource/fredoka-one/latin-400.css";
import "./style.css";
import { GiftDemo, Bedtime } from "./Gift";
import { composeCover } from "../assets/piloto/cover";
import Checkout from "./Checkout";
import "./gift.css";
import "./checkout.css";
import { useCheckoutPage } from "./useCheckoutPage";
import "./adventures.css";

// Start before mounting the gallery and before the service worker fills the
// offline image cache. Avoid competing with all of the cover requests.
const initialCatalog = platformAPI("collections", { priority: "high" }).catch(
  () => null,
);
const categories = ["Todas", ...new Set(books.map((b) => b.category))];
const steps = [
  [
    "Escolha a aventura",
    "Escolha uma história da coleção ou invente uma aventura com até quatro personagens.",
  ],
  [
    "Apresente o protagonista",
    "Envie uma foto autorizada para ver uma prévia em Realismo, com rosto natural e cenário ilustrado.",
  ],
  [
    "Abra seu livro",
    "Confira a capa e aprove para ver as duas primeiras páginas ilustradas. A prévia fica em Meus livros.",
  ],
];
const faq = [
  [
    "Como meu filho aparece nas ilustrações?",
    "Toque em Enviar foto e escolha uma imagem JPG, PNG ou WebP de até 15 MB. Escolha a história e autorize a criação da capa e de duas páginas em Realismo. O rosto mantém o aspecto natural e o corpo e o cenário são ilustrados. A semelhança pode variar.",
  ],
  [
    "Qual a diferença entre Coleção e Crie do Zero?",
    "A Coleção tem textos definidos e permite personalizar os nomes e pedir correções pontuais de imagem no livro completo. No Crie do Zero, você conta a aventura e poderá editar o texto de cada página, solicitar correções pontuais e gerar o livro completo mais uma vez. No piloto, você testa a prévia e simula o pedido.",
  ],
  [
    "Posso criar sem enviar uma foto?",
    "Sim. Para testar sem foto, use a prévia rápida com nome e idade e veja as ilustrações de exemplo. Para criar as cenas com o rosto da criança, envie uma foto autorizada.",
  ],
  [
    "O que está incluído na prévia rápida?",
    "Na prévia rápida, o nome e a idade da criança entram no texto. Durante a leitura, vocês podem escolher entre dois finais. A foto opcional aparece ao lado da dedicatória. As ilustrações de cada aventura são fixas.",
  ],
  [
    "Preciso pagar para ver o livro?",
    "Você vê a capa e duas páginas gratuitamente, sem cadastro prévio. O checkout é uma simulação. Ainda não há cobrança, impressão ou entrega.",
  ],
  [
    "Como funciona a simulação do pedido?",
    "Personalize a capa com um nome, uma ilustração da coleção ou uma prévia gerada com sua foto. Escreva uma dedicatória e teste quantidades, frete e formas de pagamento. Os preços são ilustrativos. O exemplo rápido funciona sem dados de compra. No checkout da prévia salva, use apenas dados fictícios para testar o pedido, sem cobrança ou entrega.",
  ],
  [
    "Onde ficam as fotos e os livros?",
    "Após sua autorização, processamos fotos e dados com a OpenAI. As prévias personalizadas ficam na estante privada por até 30 dias. Use a chave de Meus livros para continuar em outro aparelho. Na prévia rápida, a foto da dedicatória, se houver, é salva junto com o livro. Você pode excluir cada item em Meus livros.",
  ],
  [
    "Posso baixar uma cópia?",
    "Na prévia rápida, use Imprimir / PDF. Para a prévia ilustrada com sua foto, abra Meus livros para baixar o PDF da prévia.",
  ],
];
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
          <a href="#realismo">Realismo</a>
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
                <a href="#estudio">Livros originais</a>
              </div>
            )}
          </div>
          <a href="#como">Como funciona</a>
          <a href="#criar">Criar com foto</a>
        </nav>
        <div className="actions">
          <button className="my" onClick={() => open("library")}>
            <BookOpen size={21} />
            Meus livros
          </button>
          <a className="primary" href="#criar">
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
function Hero({ open, pick }) {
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
            Envie uma foto e veja seu filho na capa e nas duas primeiras páginas
            de uma aventura ilustrada. É grátis!
          </p>
          <div className="heroactions">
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
          <a className="giftLink" href="#presente">
            <BookHeart size={18} /> Testar com um nome, sem foto{" "}
            <ChevronRight size={16} />
          </a>
        </div>
        <StyleScene />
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
              <p className="bookIntro">{b.intro}</p>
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
function Originals({ create, catalog, setCatalog }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    initialCatalog.then((items) =>
      items ? setCatalog(items) : setFailed(true),
    );
  }, []);
  return (
    <section className="wrap originals" id="estudio">
      <div className="studioIntro">
        <h2>Crie do seu jeito</h2>
        <p>
          Na Coleção, a aventura já está escrita. No Crie do Zero, a Whiz ajuda
          a transformar uma lembrança em uma história inédita com até quatro
          personagens.
        </p>
        <button className="primary" onClick={() => create({ story: "custom" })}>
          <Sparkles size={18} /> Criar do zero
        </button>
      </div>
      <div className="originalList">
        {failed ? (
          <p role="status">
            Não conseguimos carregar a coleção.{" "}
            <a href="#criar">Criar com foto</a>
          </p>
        ) : !catalog ? (
          <p role="status">Carregando coleção…</p>
        ) : !catalog.length ? (
          <p>Novos livros em breve.</p>
        ) : (
          catalog.map((item) => (
            <article key={item.id}>
              {item.cover ? (
                <img loading="lazy" src={item.cover} alt="" />
              ) : (
                <BookHeart size={48} />
              )}
              <div>
                <h3>{item.title}</h3>
                {item.intro && <p className="originalIntro">{item.intro}</p>}
                {item.version && (
                  <>
                    <p className="originalIntro">
                      {item.age} · {item.names.length}{" "}
                      {item.names.length === 1 ? "personagem" : "personagens"} ·{" "}
                      {(item.price / 100).toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </p>
                    <button
                      className="text"
                      onClick={() => create({ story: "catalog-" + item.id })}
                    >
                      Personalizar
                    </button>
                  </>
                )}
                {item.currentPDF && (
                  <a href={item.currentPDF} target="_blank" rel="noopener">
                    Ver edição completa
                  </a>
                )}
                <a href={item.pdf} target="_blank" rel="noopener">
                  Ver PDF
                </a>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
function App() {
  const [view, setView] = useState(null),
    [category, filter] = useState("Todas");

  const input = useRef();
  const photoSequence = useRef(0);
  const [catalog, setCatalog] = useState(null);
  const [draft, begin] = useState(() =>
    location.hash === "#criar" ? {} : null,
  );
  const coverUpload = useRef(false);
  function create(initial = {}) {
    setView(null);
    begin({ ...initial, key: ++photoSequence.current });
    history.replaceState(null, "", "#criar");
  }
  function closeCreator() {
    begin(null);
    if (location.hash === "#criar")
      history.replaceState(null, "", location.pathname + location.search);
    document.getElementById("inicio").scrollIntoView();
  }
  useEffect(() => {
    const go = () => {
      if (location.hash === "#criar") begin((existing) => existing || {});
    };
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  function pick(forBook = false) {
    coverUpload.current = forBook === true;
    input.current.click();
  }
  const { order, checkout, closeCheckout } = useCheckoutPage();
  const [demo, setDemo] = useState(location.hash === "#teste-checkout");
  const [demoStatus, describeDemo] = useState("");
  async function testCheckout() {
    describeDemo("Abrindo…");
    try {
      const sample = await platformAPI("shop/demo", {
        method: "POST",
        body: "{}",
      });
      const cover = await composeCover(sample.cover, sample.title);
      checkout({ ...sample, cover, library: () => open("library") });
      describeDemo("");
    } catch (e) {
      describeDemo(e.message);
    }
  }
  useEffect(() => {
    const change = () => setDemo(location.hash === "#teste-checkout");
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    const section = ["estilos", "rosto-3d"].includes(hash) ? "realismo" : hash;
    if (
      ["presente", "cinema", "realismo", "aventuras", "colecoes"].includes(
        section,
      )
    )
      document.getElementById(section).scrollIntoView({ behavior: "instant" });
  }, []);
  function open(screen, id = 0, sampleName) {
    setView({ screen, id, sampleName });
  }
  return (
    <>
      <div id="inicio" hidden={!!order}>
        <Header open={open} filter={filter} />
        <main>
          <input
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Foto para a prévia em Realismo"
            ref={input}
            onChange={(e) => {
              const file = e.target.files[0];
              e.target.value = "";
              if (file && coverUpload.current) create({ file });
              else if (file)
                setView({
                  screen: "photo",
                  file,
                  key: ++photoSequence.current,
                });
            }}
          />
          {demo && (
            <section className="demoShop">
              <img src="/cast/0-7-0.webp" alt="Lia e a chave dourada" />
              <div>
                <h1>Uma compra de faz de conta</h1>
                <p>
                  Teste os formatos, o frete, o cupom MAGIA10 e o pagamento com
                  dados fictícios. Depois de aprovar, volte aqui para testar
                  outro método. Você pode guardar até três exemplos em Meus
                  livros por 24 horas.
                </p>
                <button
                  className="primary"
                  disabled={demoStatus === "Abrindo…"}
                  onClick={testCheckout}
                >
                  Testar checkout com Lia <ArrowRight />
                </button>
                <p role="status">{demoStatus}</p>
              </div>
            </section>
          )}
          <Hero open={open} pick={() => pick(true)} />
          {draft && (
            <BookCreator
              key={draft.key}
              initial={draft}
              catalog={catalog || []}
              close={closeCreator}
              checkout={checkout}
              library={() => open("library")}
            />
          )}
          <Adventures checkout={checkout} create={create} />
          <PortraitDemo pick={pick} />
          <Collection {...{ open, category, filter, checkout }} />
          <GiftDemo open={open} checkout={checkout} />

          <Cinema open={open} />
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
              <a className="primary big" href="#criar">
                <Sparkles />
                Começar minha história
              </a>
              <a
                className="watchDemo"
                href="/simulacao.mp4?v=realismo"
                target="_blank"
                rel="noopener"
              >
                <Play size={16} fill="currentColor" /> Assistir à apresentação
                da Whizpic
              </a>
            </div>
          </section>
          <Originals
            create={create}
            catalog={catalog}
            setCatalog={setCatalog}
          />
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
            <a href="/termos">Termos de uso</a>
            <a href="/privacidade">Privacidade</a>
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
            create={create}
            checkout={checkout}
            suspended={!!order}
            file={view.file}
            key={view.key}
            pick={pick}
            close={() => setView(null)}
          />
        ) : (
          view && (
            <Studio
              create={create}
              suspended={!!order}
              checkout={checkout}
              {...view}
              close={() => setView(null)}
            />
          )
        )}
      </div>
      {order && <Checkout order={order} close={closeCheckout} />}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

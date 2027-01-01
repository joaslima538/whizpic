import React, { useEffect, useState, useRef } from "react";
import { set } from "idb-keyval";
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Camera,
  Check,
  Crop,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { platformAPI } from "../assets/piloto/studio";
import { composeCover } from "../assets/piloto/cover";
import { books } from "./books";
import { preparePhoto, CropPhoto } from "./PhotoPreview";
import "./creator.css";

const shelf = [
  {
    key: "shelf-8",
    title: "O Dragão das Nuvens",
    cover: "/art/hero-realista.webp",
  },
  { key: "concha", title: "A Concha das Estrelas", cover: "/cast/0-3-0.webp" },
  ...books.map((b) => ({ ...b, key: "shelf-" + b.id })),
];
const person = () => ({ name: "", photo: "", file: null });
const discard = (id) =>
  id &&
  platformAPI("pilot/jobs/" + id, { method: "DELETE", keepalive: true }).catch(
    () => {},
  );

function Character({ value, update, initial, second = false, children }) {
  const [crop, cropping] = useState(false),
    [error, fail] = useState("");
  const token = useRef(0);
  async function choose(file) {
    if (!file) return;
    const current = ++token.current;
    fail("");
    update({ file: null, photo: "" });
    try {
      const photo = await preparePhoto(file);
      if (token.current === current) update({ file, photo });
    } catch (e) {
      if (token.current === current) fail(e.message);
    }
  }
  useEffect(() => {
    if (initial && !value.photo) choose(initial);
    return () => {
      token.current++;
    };
  }, [initial]);
  return (
    <div className="makerPerson">
      <div className="makerPair">
        <label>
          {second ? "Nome do acompanhante" : "Nome da criança"}
          <input
            required
            maxLength={28}
            value={value.name}
            onChange={(e) => update({ name: e.target.value })}
            placeholder={second ? "Ex. Lucas" : "Ex. Sofia"}
          />
        </label>
        {children}
      </div>
      {crop ? (
        <div className="makerCrop">
          <CropPhoto
            file={value.file}
            save={(photo) => {
              update({ photo });
              cropping(false);
            }}
            cancel={() => cropping(false)}
          />
        </div>
      ) : (
        <div className="makerUpload">
          {value.photo ? (
            <img
              src={value.photo}
              alt={second ? "Foto do acompanhante" : "Foto selecionada"}
            />
          ) : (
            <Camera size={28} />
          )}
          <div>
            <label className="makerFile">
              {value.photo ? "Trocar foto" : "Escolher foto"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={second ? "Foto do acompanhante" : "Foto da criança"}
                onChange={(e) => {
                  choose(e.target.files[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {value.photo ? (
              <button type="button" onClick={() => cropping(true)}>
                <Crop size={14} /> Enquadrar rosto
              </button>
            ) : (
              <small>Uma pessoa de frente, com boa luz e sem filtros.</small>
            )}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export default function BookCreator({
  initial,
  close,
  checkout,
  catalog,
  library,
}) {
  const [story, select] = useState(initial.story || "shelf-8"),
    [idea, describe] = useState("");
  const [child, edit] = useState({
      ...person(),
      name: initial.name || "",
      photo: initial.photo || "",
      file: initial.file || null,
    }),
    [other, add] = useState(null);
  const [age, ageTo] = useState(initial.age || 6),
    [consent, allow] = useState(false);
  const [book, show] = useState(initial.saved || null),
    [page, turn] = useState(0);
  const [status, progress] = useState(""),
    [error, fail] = useState(""),
    [saved, mark] = useState(!!initial.saved);
  const [compare, toggle] = useState(false);
  const [offline, reconnect] = useState(false);
  const panel = useRef(),
    job = useRef(),
    request = useRef();
  const options = [
    ...shelf,
    ...catalog.map((b) => ({ ...b, key: "catalog-" + b.id })),
  ];
  const custom = story === "custom";
  const selected = options.find((b) => b.key === story);
  const complete = book?.pages.length === 2;
  const scene = book?.pages[page - 1];
  function scroll() {
    panel.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }
  function stop() {
    request.current?.abort();
    discard(job.current);
    job.current = null;
  }
  useEffect(() => {
    scroll();
    return stop;
  }, []);
  function reset() {
    stop();
    show(null);
    turn(0);
    toggle(false);
    mark(false);
    fail("");
    progress("");
    allow(false);
    reconnect(false);
    scroll();
  }
  function update(setter, patch) {
    allow(false);
    setter((p) => ({ ...p, ...patch }));
  }
  function change(value) {
    select(value);
    allow(false);
    fail("");
  }
  async function run(mode) {
    if (status) return;
    const control = new AbortController();
    request.current = control;
    const { signal } = control;
    const post = (path, data) =>
      platformAPI(path, { signal, method: "POST", body: JSON.stringify(data) });
    let result = book;
    fail("");
    progress("Preparando sua aventura…");
    reconnect(false);
    scroll();
    try {
      if (mode === "cover") {
        await platformAPI("pilot/status", { signal });
        const characters = (custom && other ? [child, other] : [child]).map(
          (p) => ({ name: p.name.trim(), photos: [p.photo] }),
        );
        const { id } = await post("pilot/book", {
          story,
          idea: custom ? idea : undefined,
          characters,
          age: Number(age),
          consent,
        });
        if (signal.aborted) {
          discard(id);
          return;
        }
        job.current = id;
      }
      if (mode === "pages")
        await post("pilot/jobs/" + job.current + "/pages", { approved: true });
      let failures = 0;
      while (!signal.aborted) {
        const query = result ? "?cover=1&pages=" + result.pages.length : "";
        let response;
        try {
          response = await platformAPI("pilot/jobs/" + job.current + query, {
            signal,
          });
          failures = 0;
        } catch (e) {
          if (signal.aborted || e.status || ++failures > 3) throw e;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          continue;
        }
        if (signal.aborted) return;
        if (response.result?.cover) {
          const { cover, title } = response.result;
          const art = await composeCover(cover, title);
          if (signal.aborted) return;
          result = {
            name: child.name.trim(),
            age: Number(age),
            title,
            cover: art,
            pages: [],
            style: "Realismo",
          };
          show(result);
        }
        if (response.result?.pages.length) {
          result = {
            ...result,
            pages: [...result.pages, ...response.result.pages],
          };
          show(result);
          turn(result.pages.length);
          toggle(false);
        }
        if (response.state === "failed" || response.state === "done") {
          discard(job.current);
          job.current = null;
        }
        if (response.error) {
          fail(response.error);
          break;
        }
        if (response.state !== "running") break;
        progress(response.stage || "Ilustrando a aventura");
        await new Promise((resolve) => setTimeout(resolve, 1800));
      }
    } catch (e) {
      if (signal.aborted) return;
      if (e.status === 404 || e.status === 401) {
        job.current = null;
        show(null);
        turn(0);
        toggle(false);
      } else if (job.current && !e.status) reconnect(true);
      fail(
        e.status === 503
          ? "A geração está indisponível agora. Tente novamente em alguns minutos."
          : e.status
            ? e.message
            : job.current
              ? "A conexão caiu. Verifique a internet e retome a prévia."
              : "Confira sua conexão e tente novamente.",
      );
    } finally {
      if (!signal.aborted) progress("");
    }
  }
  async function save() {
    const key = crypto.getRandomValues(new Uint32Array(4)).join("-");
    try {
      await set(key, { ...book, generated: true, key, date: Date.now() });
      mark(true);
      fail("");
    } catch {
      fail("Não foi possível salvar a prévia neste navegador.");
    }
  }
  const pending = status || offline;
  const step = complete ? 3 : book ? 2 : 1;
  return (
    <section
      id="criar"
      ref={panel}
      className="maker"
      aria-labelledby="makerTitle"
    >
      <div className="wrap">
        <div className="makerHeading">
          <div>
            <span>
              <Sparkles size={16} /> Realismo · Prévia gratuita
            </span>
            <h2 id="makerTitle">
              {complete
                ? "Sua história ganhou vida!"
                : book
                  ? "É esse o rostinho?"
                  : "Vamos criar seu livro?"}
            </h2>
          </div>
          <button className="round" aria-label="Fechar criação" onClick={close}>
            <X />
          </button>
        </div>
        <ol className="makerSteps">
          {["Foto e história", "Capa", "Duas páginas"].map((s, i) => (
            <li
              key={s}
              aria-current={step === i + 1 ? "step" : undefined}
              data-active={step > i}
            >
              <b>{step > i + 1 ? <Check size={16} /> : i + 1}</b>
              {s}
            </li>
          ))}
        </ol>
        <div className={"makerGrid" + (book ? " hasBook" : "")}>
          <div className="makerStage">
            {book ? (
              <div className="makerSpread" key={page + "-" + compare}>
                <img
                  src={compare ? child.photo : scene?.image || book.cover}
                  alt={
                    compare
                      ? "Foto original"
                      : scene
                        ? "Ilustração da página " + page
                        : "Capa de " + book.title
                  }
                />
                {scene && !compare && <p>{scene.body}</p>}
              </div>
            ) : (
              <>
                <div className="makerExample">
                  <img
                    src={selected?.cover || "/art/hero-realista.webp"}
                    alt=""
                  />
                  <b>
                    {child.name.trim() || "Seu nome"}
                    <small>{selected?.title || "Uma aventura original"}</small>
                  </b>
                </div>
                <span>Exemplo de capa</span>
              </>
            )}
            {book && (
              <div className="makerNav">
                {["Capa", "Página 1", "Página 2"].map((t, i) => (
                  <button
                    key={i}
                    disabled={i > book.pages.length}
                    aria-pressed={page === i && !compare}
                    onClick={() => {
                      turn(i);
                      toggle(false);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="makerControls">
            {!book && !pending && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run("cover");
                }}
              >
                <div className="makerModes">
                  {[
                    ["shelf-8", "Coleção"],
                    ["custom", "Crie do Zero"],
                  ].map(([id, name]) => (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={custom === (id === "custom")}
                      onClick={() => {
                        if (custom !== (id === "custom")) change(id);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {!custom && (
                  <div className="makerMobileCover">
                    <img
                      src={selected?.cover || "/art/hero-realista.webp"}
                      alt=""
                    />
                    <div>
                      <small>Exemplo de aventura</small>
                      <strong>{selected?.title}</strong>
                    </div>
                  </div>
                )}
                {custom ? (
                  <label>
                    Qual aventura vocês imaginaram?
                    <textarea
                      required
                      minLength={10}
                      maxLength={1200}
                      value={idea}
                      onChange={(e) => {
                        allow(false);
                        describe(e.target.value);
                      }}
                      placeholder="Ex. Sofia e o irmão descobrem um mapa escondido na casa da avó…"
                    />
                  </label>
                ) : (
                  <label>
                    Escolha a história
                    <select
                      value={story}
                      onChange={(e) => change(e.target.value)}
                    >
                      {options.map((b) => (
                        <option key={b.key} value={b.key}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <Character
                  initial={initial.file}
                  value={child}
                  update={(p) => update(edit, p)}
                >
                  <label>
                    Idade
                    <select
                      value={age}
                      onChange={(e) => {
                        allow(false);
                        ageTo(e.target.value);
                      }}
                    >
                      {Array.from({ length: 9 }, (_, i) => (
                        <option key={i} value={i + 2}>
                          {i + 2} anos
                        </option>
                      ))}
                    </select>
                  </label>
                </Character>
                {custom && other && (
                  <Character
                    second
                    value={other}
                    update={(p) => update(add, p)}
                  />
                )}
                {custom && (
                  <button
                    type="button"
                    className="text"
                    onClick={() => {
                      add(other ? null : person());
                      allow(false);
                    }}
                  >
                    {other
                      ? "Remover acompanhante"
                      : "+ Incluir outro personagem"}
                  </button>
                )}
                <label className="permission">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => allow(e.target.checked)}
                  />
                  <span>
                    Sou responsável ou tenho autorização dos responsáveis.
                    Autorizo o envio dos dados e fotos à OpenAI para criar esta
                    prévia.
                  </span>
                </label>
                <button
                  className="primary"
                  disabled={
                    !consent ||
                    !child.photo ||
                    !child.name.trim() ||
                    (custom && other && (!other.photo || !other.name.trim()))
                  }
                >
                  <Sparkles size={19} />
                  Gerar minha capa
                </button>
                <small>
                  Sem cadastro. Confira a capa antes de ilustrar as duas
                  primeiras páginas. A semelhança pode variar.
                </small>
              </form>
            )}
            {book && (
              <>
                <h3>{book.title}</h3>
                {child.photo && (
                  <div className="makerCompare">
                    <img src={child.photo} alt="Referência" />
                    {custom && other && (
                      <img src={other.photo} alt="Referência do acompanhante" />
                    )}
                    <button className="text" onClick={() => toggle(!compare)}>
                      {compare ? "Voltar ao livro" : "Comparar com a foto"}
                    </button>
                  </div>
                )}
                {!pending && !complete && (
                  <>
                    <p>
                      {book.pages.length
                        ? "Uma página está pronta. Continue de onde parou."
                        : "Confira o rosto, o cabelo e o nome. Vamos usar a foto original e esta capa para ilustrar as duas primeiras páginas."}
                    </p>
                    <button
                      className="primary"
                      onClick={() => {
                        toggle(false);
                        run("pages");
                      }}
                    >
                      {book.pages.length
                        ? "Continuar a prévia"
                        : "Aprovar capa e gerar 2 páginas"}
                      <ArrowRight size={17} />
                    </button>
                  </>
                )}
                {complete && (
                  <>
                    <p>
                      Toque em Capa, Página 1 ou Página 2 para folhear. Você
                      pode guardar a prévia neste navegador ou experimentar o
                      checkout sem cobrança.
                    </p>
                    <button
                      className="primary"
                      onClick={() => checkout({ ...book, composed: true })}
                    >
                      Simular pedido <ArrowRight size={18} />
                    </button>
                    <button className="text" onClick={saved ? library : save}>
                      {saved ? <BookOpen size={17} /> : <Bookmark size={17} />}
                      {saved ? "Abrir Meus livros" : "Salvar em Meus livros"}
                    </button>
                  </>
                )}
              </>
            )}
            {status && (
              <div role="status" className="makerProgress">
                <LoaderCircle size={34} />
                <h3>{status}</h3>
                <p>Pode levar alguns minutos. Mantenha a página aberta.</p>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {offline && (
              <button className="primary" onClick={() => run("resume")}>
                Retomar prévia
              </button>
            )}
            {(book || pending) && (
              <button className="makerReset" onClick={reset}>
                <RefreshCw size={15} />
                {pending
                  ? "Cancelar criação"
                  : complete
                    ? "Criar outra história"
                    : "Trocar foto ou história"}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

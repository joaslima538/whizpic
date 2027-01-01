import React, { useEffect, useState, useRef } from "react";

import {
  ArrowRight,
  BookOpen,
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
const person = () => ({ name: "", photo: "", angle: "", file: null });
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
    update({ file: null, photo: "", angle: "", loading: false });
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
            {value.photo && value.file ? (
              <button type="button" onClick={() => cropping(true)}>
                <Crop size={14} /> Enquadrar rosto
              </button>
            ) : (
              <small>Uma pessoa de frente, com boa luz e sem filtros.</small>
            )}
          </div>
        </div>
      )}
      {value.photo && !crop && (
        <div className="makerAngle">
          {value.angle ? (
            <>
              <img src={value.angle} alt="Outro ângulo" />
              <button
                type="button"
                className="text"
                onClick={() => update({ angle: "" })}
              >
                Remover outra foto
              </button>
            </>
          ) : (
            <label className="makerFile">
              + Adicionar outro ângulo (opcional)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={
                  second
                    ? "Outro ângulo do acompanhante"
                    : "Outro ângulo da criança"
                }
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  e.target.value = "";
                  const current = ++token.current;
                  fail("");
                  update({ loading: true });
                  try {
                    const angle = await preparePhoto(file);
                    if (current === token.current) update({ angle });
                  } catch (err) {
                    if (current === token.current) fail(err.message);
                  } finally {
                    if (current === token.current) update({ loading: false });
                  }
                }}
              />
            </label>
          )}
          <small>
            Use uma foto da mesma pessoa, levemente de lado, para ajudar nas
            cenas de perfil.
          </small>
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
  const [contact, setContact] = useState(
    initial.contact || { guardian: "", email: "", phone: "" },
  );
  const restored =
    initial.characters?.map((p) => ({
      ...person(),
      name: p.name,
      photo: p.photos[0],
      angle: p.photos[1] || "",
    })) || [];
  const [story, select] = useState(initial.story || "shelf-8"),
    [idea, describe] = useState(initial.idea || "");
  const [child, edit] = useState({
      ...person(),
      name: initial.name || "",
      photo: initial.photo || "",
      file: initial.file || null,
      ...restored[0],
    }),
    [other, add] = useState(restored[1] || null);
  const [age, ageTo] = useState(initial.age || 6),
    [consent, allow] = useState(false);
  const [book, show] = useState(initial.saved || null),
    [page, turn] = useState(0);
  const [status, progress] = useState(""),
    [error, fail] = useState("");
  const [portraits, setPortraits] = useState(null);
  const [approved, approve] = useState([]);
  const cast = story === "custom" && other ? [child, other] : [child];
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
    job.current = null;
  }
  useEffect(() => {
    scroll();
    if (initial.resume) {
      job.current = initial.resume;
      run("resume");
    }
    const deleted = ({ detail }) => {
      if (detail === job.current) close();
    };
    window.addEventListener("whizpic:deleted", deleted);
    return () => {
      window.removeEventListener("whizpic:deleted", deleted);
      stop();
    };
  }, []);
  function reset() {
    if (pending && job.current) discard(job.current);
    stop();
    show(null);
    setPortraits(null);
    approve([]);
    turn(0);
    toggle(false);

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
  async function run(mode, person) {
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
      if (mode === "start") {
        await platformAPI("pilot/status", { signal });
        const characters = cast.map((p) => ({
          name: p.name.trim(),
          photos: [p.photo, p.angle].filter(Boolean),
        }));
        const { id } = await post("pilot/book", {
          story,
          idea: custom ? idea : undefined,
          characters,
          contact: {
            guardian: contact.guardian,
            email: contact.email,
            phone: contact.phone,
          },
          legal: "piloto-2",
          age: Number(age),
          consent,
        });
        if (signal.aborted) {
          // A closed tab must not cancel an accepted generation.
          return;
        }
        job.current = id;
      }
      if (mode === "retry")
        await post("pilot/jobs/" + job.current + "/portrait", {
          person,
          version: portraits[person].version,
        });
      if (mode === "cover")
        await post("pilot/jobs/" + job.current + "/cover", {
          versions: portraits.map((p) => p.version),
        });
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
        if (response.portraits) {
          setPortraits(response.portraits);
          approve((old) =>
            old.filter((v) => response.portraits.some((p) => p.version === v)),
          );
        }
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
          setPortraits(null);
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
        setPortraits(null);
        approve([]);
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
  const pending = status || offline;
  const step = complete ? 4 : book ? 3 : portraits ? 2 : 1;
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
                  ? "Gostou da capa?"
                  : portraits
                    ? "É esse o rostinho?"
                    : "Vamos criar seu livro?"}
            </h2>
          </div>
          <button className="round" aria-label="Fechar criação" onClick={close}>
            <X />
          </button>
        </div>
        <ol className="makerSteps">
          {["Foto", "Rosto", "Capa", "Páginas"].map((s, i) => (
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
        <div className={"makerGrid" + (book || portraits ? " hasBook" : "")}>
          <div className="makerStage">
            {portraits ? (
              <div className="portraitPairs">
                {portraits.map((p, i) => (
                  <div className="portraitPair" key={p.version}>
                    <strong>{cast[i].name}</strong>
                    <figure>
                      <img
                        src={cast[i].photo}
                        alt={"Foto de " + cast[i].name}
                      />
                      <figcaption>Foto original</figcaption>
                    </figure>
                    <figure>
                      <img src={p.image} alt={"Retrato de " + cast[i].name} />
                      <figcaption>Personagem</figcaption>
                    </figure>
                  </div>
                ))}
              </div>
            ) : book ? (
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
            {portraits && !pending && (
              <>
                <h3>Antes de abrir o livro…</h3>
                <p>
                  Compare o formato do rosto, os olhos, o sorriso e o cabelo.
                  Vamos usar cada foto e o retrato aprovado como referência para
                  a capa e as páginas.
                </p>
                {portraits.map(({ version, retried }, i) => (
                  <div className="portraitAction" key={version}>
                    <label className="permission">
                      <input
                        type="checkbox"
                        checked={approved.includes(version)}
                        onChange={(e) =>
                          approve(
                            e.target.checked
                              ? [...approved, version]
                              : approved.filter((v) => v !== version),
                          )
                        }
                      />
                      <span>Reconheço {cast[i].name} e aprovo o retrato</span>
                    </label>
                    {!retried && (
                      <button className="text" onClick={() => run("retry", i)}>
                        <RefreshCw size={14} /> Refazer retrato de{" "}
                        {cast[i].name}
                      </button>
                    )}
                  </div>
                ))}
                <button
                  className="primary"
                  disabled={
                    !portraits.every((p) => approved.includes(p.version))
                  }
                  onClick={() => run("cover")}
                >
                  Gerar minha capa <ArrowRight size={17} />
                </button>
              </>
            )}
            {!book && !portraits && !pending && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run("start");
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
                <fieldset className="makerContact">
                  <legend>Contato do responsável</legend>
                  {[
                    ["guardian", "Seu nome", "text", "name"],
                    ["email", "Seu e-mail", "email", "email"],
                    ["phone", "WhatsApp com DDD", "tel", "tel"],
                  ].map(([key, label, type, hint]) => (
                    <label key={key}>
                      {label}
                      <input
                        type={type}
                        autoComplete={hint}
                        value={contact[key] || ""}
                        required
                        minLength={key === "phone" ? 10 : 2}
                        maxLength={
                          key === "phone" ? 30 : key === "email" ? 180 : 90
                        }
                        onChange={(e) => {
                          setContact({ ...contact, [key]: e.target.value });
                          allow(false);
                        }}
                      />
                    </label>
                  ))}
                  <small>
                    Ao criar, sua prévia fica em Meus livros por até 30 dias.
                    Guarde sua chave privada para acessar em outro aparelho. No
                    piloto os dados podem ser apagados em uma republicação.
                  </small>
                </fieldset>
                <label className="permission">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => allow(e.target.checked)}
                  />
                  <span>
                    Sou responsável ou tenho autorização dos responsáveis.
                    Autorizo o uso e armazenamento dos dados e fotos para criar
                    os retratos e guardar a prévia em Meus livros.
                  </span>
                </label>
                <details className="makerPrivacy">
                  <summary>Quem processa as fotos?</summary>
                  Enviamos os dados e as imagens à OpenAI para criar a história
                  e as ilustrações. Seu contato fica separado das instruções de
                  criação. Para revogar a autorização, apague o livro em Meus
                  livros.
                </details>
                <div className="legalLinks">
                  <a href="/termos" target="_blank" rel="noopener">
                    Termos de uso
                  </a>
                  <a href="/privacidade" target="_blank" rel="noopener">
                    Privacidade
                  </a>
                </div>
                <button
                  className="primary"
                  disabled={
                    cast.some((p) => p.loading) ||
                    !consent ||
                    !child.photo ||
                    !child.name.trim() ||
                    (custom && other && (!other.photo || !other.name.trim()))
                  }
                >
                  <Sparkles size={19} />
                  Criar personagem
                </button>
                <small>
                  Sem senha. Aprove o rosto e a capa antes de ilustrar as duas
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
                      pode retomar a prévia em Meus livros ou experimentar o
                      checkout sem cobrança.
                    </p>
                    <button
                      className="primary"
                      onClick={() => checkout({ ...book, composed: true })}
                    >
                      Simular pedido <ArrowRight size={18} />
                    </button>
                    <button className="text" onClick={library}>
                      <BookOpen size={17} /> Abrir Meus livros
                    </button>
                  </>
                )}
              </>
            )}
            {status && (
              <div role="status" className="makerProgress">
                <LoaderCircle size={34} />
                <h3>{status}</h3>
                <p>Você pode fechar esta tela e continuar em Meus livros.</p>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {offline && (
              <button className="primary" onClick={() => run("resume")}>
                Retomar prévia
              </button>
            )}
            {(book || portraits || pending) && (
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

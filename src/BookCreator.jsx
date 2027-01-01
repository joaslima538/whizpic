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
import VolumeCheck from "./VolumeCheck";
import { volumes, fillNames, shellStory } from "./volumes";
import { books } from "./books";
import { preparePhoto, CropPhoto } from "./PhotoPreview";
import "./creator.css";
import { WhizGuide, emptyGuide } from "./WhizGuide";
import useDraft from "./useDraft";

const shelf = [
  {
    key: "shelf-8",
    title: "O Dragão das Nuvens",
    story: volumes[8],
    intro:
      "Um pequeno dragão e uma estrela perdida precisam encontrar o caminho de volta para o céu.",
    cover: "/art/hero-realista.webp",
  },
  {
    key: "concha",
    story: shellStory,
    title: "A Concha das Estrelas",
    intro:
      "Uma concha com soluço está apagando as estrelas. Quem conseguirá ajudá-la?",
    cover: "/cast/0-3-0.webp",
  },
  ...books.map((b) => ({ ...b, story: volumes[b.id], key: "shelf-" + b.id })),
];
const person = () => ({
  name: "",
  gender: "não informado",
  photo: "",
  angle: "",
  file: null,
});
const discard = (id) =>
  id &&
  platformAPI("pilot/jobs/" + id, { method: "DELETE", keepalive: true }).catch(
    () => {},
  );

function Character({ value, update, initial, index = 0, children }) {
  const second = index > 0;
  const suffix = index > 1 ? " " + (index + 1) : "";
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
          {second ? "Nome do acompanhante" + suffix : "Nome da criança"}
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
      <label>
        Gênero {second ? "do acompanhante" + suffix : "da criança"}
        <select
          value={value.gender}
          onChange={(e) => update({ gender: e.target.value })}
        >
          <option value="não informado">Prefiro não informar</option>
          <option value="feminino">Feminino</option>
          <option value="masculino">Masculino</option>
        </select>
      </label>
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
              alt={
                second ? "Foto do acompanhante" + suffix : "Foto selecionada"
              }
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
                aria-label={
                  second ? "Foto do acompanhante" + suffix : "Foto da criança"
                }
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
                    ? "Outro ângulo do acompanhante" + suffix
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
      gender: p.gender || "não informado",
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
    [others, add] = useState(restored.slice(1));
  const [reminder, remind] = useState(initial.reminder || "off");
  const [guide, setGuide] = useState(initial.guide || emptyGuide);
  const [balance, setBalance] = useState({
    generation: initial.generation || 0,
    limit: initial.limit || 3,
  });
  const [replacing, replace] = useState(initial.state === "failed");
  const [age, ageTo] = useState(initial.age || 6),
    [consent, allow] = useState(false);
  const [book, show] = useState(initial.saved || null),
    [page, turn] = useState(0);
  const [status, progress] = useState(""),
    [error, fail] = useState("");
  const [portraits, setPortraits] = useState(null);
  const [approved, approve] = useState([]);
  const confirmations = useRef(Promise.resolve());
  function confirmFace(person, version, checked) {
    const id = job.current;
    approve((old) =>
      checked ? [...old, version] : old.filter((v) => v !== version),
    );
    confirmations.current = confirmations.current.then(async () => {
      if (job.current !== id) return;
      try {
        const data = await platformAPI("pilot/jobs/" + id + "/confirm", {
          method: "POST",
          body: JSON.stringify({ person, version, approved: checked }),
        });
        if (job.current === id) draft.ref.current = data;
      } catch {
        if (job.current === id)
          fail(
            "A confirmação não foi salva. Confira o retrato ao retomar em outro aparelho.",
          );
      }
    });
  }
  const [dedication, dedicate] = useState(initial.dedication || "");
  const [compare, toggle] = useState(false);
  const [offline, reconnect] = useState(false);
  const panel = useRef(),
    job = useRef(),
    request = useRef();
  const options = [
    ...shelf,
    ...catalog
      .filter((b) => b.version)
      .map((b) => ({ ...b, key: "catalog-" + b.id })),
  ];
  const custom = story === "custom";
  const selected = options.find((b) => b.key === story);
  const count = custom
    ? others.length + 1
    : story.startsWith("catalog-")
      ? initial.resume && balance.generation > 0 && !replacing
        ? restored.length
        : selected?.names?.length || restored.length || 1
      : 1;
  const cast = [
    child,
    ...Array.from({ length: count - 1 }, (_, i) => others[i] || person()),
  ];
  const complete = book?.pages.length >= 2;
  const scene = book?.pages[page - 1];
  const ready =
    consent &&
    (custom || !!selected) &&
    cast.every((p) => p.name.trim() && p.photo && !p.loading) &&
    contact.guardian.trim().length > 1 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) &&
    /^(?:55)?[1-9]\d{9,10}$/.test(contact.phone.replace(/\D/g, ""));
  const payload = {
    story,
    dedication,
    reminder,
    edition: selected?.version,
    idea: custom ? idea : undefined,
    guide: custom ? guide : undefined,
    characters: cast.map((p) => ({
      name: p.name.trim(),
      gender: p.gender,
      photos: [p.photo, p.angle].filter(Boolean),
    })),
    contact: {
      guardian: contact.guardian,
      phone: contact.phone,
      email: contact.email,
    },
    consent,
    age: Number(age),
    legal: "piloto-2",
  };
  const remaining = Math.max(0, balance.limit - balance.generation);
  const draft = useDraft(
    initial,
    payload,
    ready &&
      !replacing &&
      !job.current &&
      !status &&
      !portraits &&
      !book &&
      !offline,
  );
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
      if (detail === job.current || detail === draft.ref.current.id) close();
    };
    window.addEventListener("whizpic:deleted", deleted);
    return () => {
      window.removeEventListener("whizpic:deleted", deleted);
      stop();
    };
  }, []);
  function reset(same = false) {
    replace(same);
    if (!same) {
      draft.ref.current = {};
      setBalance({ generation: 0, limit: balance.limit });
    }
    if (pending && job.current && !balance.full) discard(job.current);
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
    if (value !== story) add([]);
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
        const saved = await draft.beforeSubmit();
        if (signal.aborted) return;
        await platformAPI("pilot/status", { signal });
        const { id } = await post("pilot/book", { ...payload, ...saved });
        draft.ref.current = { id };
        if (signal.aborted) {
          // A closed tab must not cancel an accepted generation.
          return;
        }
        job.current = id;
      }
      await confirmations.current;
      if (signal.aborted) return;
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
        await post("pilot/jobs/" + job.current + "/pages", {
          approved: true,
          generation: balance.generation,
        });
      let failures = 0;
      while (!signal.aborted) {
        const query = result
          ? "?cover=1&pages=" +
            result.pages.length +
            "&generation=" +
            result.generation
          : "";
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
        draft.ref.current = { id: job.current, revision: response.revision };
        setBalance({
          generation: response.generation,
          limit: response.limit,
          delivered: response.delivered,
          full: response.full,
          ordered: response.ordered,
          assessment: response.assessment,
          state: response.state,
        });
        if (response.portraits) {
          setPortraits(response.portraits);
          approve(
            response.portraits
              .filter((p) => p.confirmedAt)
              .map((p) => p.version),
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
            price: response.result.price,
            message: response.result.dedication,
            originals: response.result.originals,
            generation: response.generation,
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
        if (response.state === "failed") {
          replace(true);
          allow(false);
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
              <Sparkles size={16} /> Realismo ·{" "}
              {balance.full ? "Livro de teste" : "Prévia gratuita"}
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
                  src={
                    compare === "original"
                      ? book.originals[page]
                      : compare
                        ? child.photo
                        : scene?.image || book.cover
                  }
                  alt={
                    compare
                      ? compare === "original"
                        ? "Arte da coleção"
                        : "Foto original"
                      : scene
                        ? "Ilustração da página " + page
                        : "Capa de " + book.title
                  }
                />
                {scene && !compare && <p>{scene.body}</p>}
              </div>
            ) : (
              <>
                <div className="makerPoster">
                  <div className="makerExample">
                    <img
                      src={selected?.cover || "/art/hero-realista.webp"}
                      alt=""
                    />
                    <b>
                      {child.name.trim() || "Seu nome"}
                      <small>
                        {selected?.title || "Uma aventura original"}
                      </small>
                    </b>
                  </div>
                  <span>Exemplo de capa</span>
                </div>
              </>
            )}
            {book && (
              <div className="makerNav">
                {balance.full ? (
                  <>
                    <button
                      disabled={!page}
                      onClick={() => {
                        turn(page - 1);
                        toggle(false);
                      }}
                    >
                      ← Anterior
                    </button>
                    <select
                      aria-label="Folhear livro"
                      value={page}
                      onChange={(e) => {
                        turn(Number(e.target.value));
                        toggle(false);
                      }}
                    >
                      {[
                        "Capa",
                        ...book.pages.map((_, i) => "Página " + (i + 1)),
                      ].map((t, i) => (
                        <option key={i} value={i}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={page >= book.pages.length}
                      onClick={() => {
                        turn(page + 1);
                        toggle(false);
                      }}
                    >
                      Próxima →
                    </button>
                  </>
                ) : (
                  ["Capa", "Página 1", "Página 2"].map((t, i) => (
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
                  ))
                )}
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
                          confirmFace(i, version, e.target.checked)
                        }
                      />
                      <span>Reconheço {cast[i].name} e aprovo o retrato</span>
                    </label>
                    {!retried && remaining > 0 && (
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
                  if (
                    ready &&
                    (!custom || (!guide.active && idea.trim().length >= 10))
                  )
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
                      disabled={replacing}
                      aria-pressed={custom === (id === "custom")}
                      onClick={() => {
                        if (custom !== (id === "custom")) change(id);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <div className="makerPromise">
                  <strong>
                    {custom
                      ? "Uma história só de vocês"
                      : "Uma história pronta para estrelar"}
                  </strong>
                  <p>
                    {custom
                      ? "Conte uma ideia e inclua até quatro pessoas, cada uma com sua foto. A versão completa prevê texto editável e uma nova geração do livro."
                      : "Escolha um conto com texto definido e personalize o protagonista. A versão completa prevê correções pontuais nas ilustrações."}
                  </p>
                  <small>
                    Grátis agora · Capa e duas páginas em Realismo. Compra e
                    entrega em simulação.
                  </small>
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
                  <WhizGuide
                    guide={guide}
                    name={child.name}
                    set={setGuide}
                    idea={idea}
                    write={describe}
                  />
                ) : (
                  <label>
                    Escolha a história
                    <select
                      disabled={replacing}
                      value={story}
                      onChange={(e) => change(e.target.value)}
                    >
                      {options.map((b) => (
                        <option key={b.key} value={b.key}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                    <small>{selected?.intro}</small>
                    {selected?.names && (
                      <small>
                        {count} {count === 1 ? "personagem" : "personagens"} ·{" "}
                        {selected.age} · Realismo
                      </small>
                    )}
                  </label>
                )}
                {!custom && selected?.story && (
                  <details className="readFirst" key={story}>
                    <summary>
                      <BookOpen size={17} /> Ler a história completa
                    </summary>
                    {selected.story.map((text, i) => (
                      <p key={i}>
                        {fillNames(
                          text,
                          cast.map(
                            (p, k) =>
                              p.name.trim() ||
                              selected.names?.[k] ||
                              selected.hero?.name ||
                              "Lia",
                          ),
                        ).replaceAll(
                          "@",
                          () =>
                            child.name.trim() || selected.hero?.name || "Lia",
                        )}
                      </p>
                    ))}
                  </details>
                )}
                {!custom && selected?.pdf && (
                  <a
                    className="text"
                    href={selected.currentPDF || selected.pdf}
                    target="_blank"
                    rel="noopener"
                  >
                    {selected.currentPDF
                      ? "Ler a edição completa em PDF"
                      : "Ler o original em PDF"}
                  </a>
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
                {cast.slice(1).map((item, i) => (
                  <section className="extraCast" key={item.key || i}>
                    <div className="whizLine">
                      <strong>Personagem {i + 2} · Realismo</strong>
                      {custom && (
                        <button
                          type="button"
                          className="text"
                          onClick={() => {
                            add((old) => old.filter((_, k) => k !== i));
                            allow(false);
                          }}
                        >
                          Remover
                        </button>
                      )}
                    </div>
                    <Character
                      index={i + 1}
                      value={item}
                      update={(patch) => {
                        allow(false);
                        add((old) =>
                          Array.from(
                            { length: Math.max(count - 1, old.length) },
                            (_, k) => old[k] || person(),
                          ).map((p, k) => (k === i ? { ...p, ...patch } : p)),
                        );
                      }}
                    />
                  </section>
                ))}
                {custom && others.length < 3 && (
                  <button
                    type="button"
                    className="text"
                    onClick={() => {
                      add((old) => [
                        ...old,
                        { ...person(), key: crypto.randomUUID() },
                      ]);
                      allow(false);
                    }}
                  >
                    + Incluir outro personagem ({cast.length}/4)
                  </button>
                )}
                <label>
                  Dedicatória (opcional)
                  <input
                    maxLength={350}
                    placeholder="Uma mensagem só de vocês"
                    value={dedication}
                    onChange={(e) => dedicate(e.target.value)}
                  />
                  <small>Ela ganha uma página própria no livro completo.</small>
                </label>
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
                    Ao autorizar com fotos e contato completos, o rascunho é
                    salvo automaticamente em Meus livros por até 30 dias. Guarde
                    sua chave privada para acessar em outro aparelho. No piloto
                    os dados podem ser apagados em uma republicação.
                  </small>
                </fieldset>
                <label>
                  Lembrete da prévia (opcional)
                  <select
                    value={reminder}
                    onChange={(e) => remind(e.target.value)}
                  >
                    <option value="off">Não quero receber</option>
                    <option value="email">Por e-mail</option>
                    <option value="whatsapp">Por WhatsApp</option>
                    <option value="both">E-mail e WhatsApp</option>
                  </select>
                  <small>
                    Se eu não concluir o pedido, autorizo um lembrete pelos
                    canais escolhidos. Avisos em teste.
                  </small>
                </label>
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
                {consent && !ready && (
                  <small role="status">
                    Confira o nome e a foto de cada pessoa, seu e-mail e o
                    WhatsApp com DDD.
                  </small>
                )}
                {draft.message && (
                  <div role="status" className="draftNotice">
                    {draft.message}
                  </div>
                )}
                {draft.message === "Rascunho salvo em Meus livros" && (
                  <button type="button" className="text" onClick={library}>
                    Abrir minha estante
                  </button>
                )}
                {replacing && (
                  <small>
                    A nova geração substituirá a prévia anterior em Meus livros
                    e pedirá uma nova aprovação dos rostos.
                  </small>
                )}
                <button
                  className="primary"
                  disabled={
                    !ready ||
                    (custom && (guide.active || idea.trim().length < 10)) ||
                    (replacing && !remaining)
                  }
                >
                  <Sparkles size={19} />
                  {replacing ? "Gerar novamente" : "Criar personagem"}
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
                    {cast.slice(1).map((o, i) => (
                      <img
                        key={i}
                        src={o.photo}
                        alt={"Referência de " + o.name}
                      />
                    ))}
                    <button className="text" onClick={() => toggle(!compare)}>
                      {compare ? "Voltar ao livro" : "Comparar com a foto"}
                    </button>
                  </div>
                )}
                {book.originals?.[page] && (
                  <button
                    className="text"
                    onClick={() =>
                      toggle(compare === "original" ? false : "original")
                    }
                  >
                    {compare === "original"
                      ? "Voltar à versão personalizada"
                      : "Comparar com a arte da coleção"}
                  </button>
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
                {balance.full && (
                  <>
                    {balance.state === "complete" &&
                      child.photo &&
                      !balance.delivered && (
                        <VolumeCheck
                          comparing={!!compare}
                          id={job.current}
                          cast={cast}
                          page={page}
                          initial={balance.assessment}
                          turn={(i) => {
                            turn(i);
                            toggle(false);
                          }}
                        />
                      )}
                    {balance.state === "complete" && (
                      <p>Leia a dedicatória e baixe o livro em Meus livros.</p>
                    )}
                    <button className="text" onClick={library}>
                      <BookOpen size={17} /> Abrir Meus livros
                    </button>
                  </>
                )}
                {complete && !balance.full && (
                  <>
                    <p>
                      Toque em Capa, Página 1 ou Página 2 para folhear. Você
                      pode retomar a prévia em Meus livros ou experimentar o
                      checkout sem cobrança.{" "}
                      <small>
                        Código do livro · {job.current?.slice(0, 8)}
                      </small>
                    </p>
                    <button
                      className="primary"
                      onClick={() =>
                        checkout({
                          ...book,
                          composed: true,
                          bookId: job.current,
                          demo: initial.demo,
                          contact,
                          library,
                        })
                      }
                    >
                      {balance.ordered
                        ? "Consultar pedido"
                        : "Escolher formato e comprar"}{" "}
                      <ArrowRight size={18} />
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
            {!pending &&
              balance.generation > 0 &&
              !balance.delivered &&
              !balance.full &&
              !balance.ordered && (
                <div className="makerBalance">
                  <small>
                    {remaining
                      ? remaining +
                        " de " +
                        balance.limit +
                        " gerações restantes nesta prévia. Refazer um retrato também usa uma geração."
                      : "Limite de gerações desta prévia atingido."}
                  </small>
                  {remaining > 0 && (book || portraits) && (
                    <button
                      className="text"
                      onClick={async () => {
                        await confirmations.current;
                        if (!request.current?.signal.aborted) reset(true);
                      }}
                    >
                      Trocar foto desta prévia
                    </button>
                  )}
                </div>
              )}
            {(book || portraits || pending || replacing) && (
              <button className="makerReset" onClick={() => reset(false)}>
                <RefreshCw size={15} />
                {pending
                  ? balance.full
                    ? "Sair da leitura"
                    : "Cancelar criação"
                  : complete
                    ? "Criar outra história"
                    : "Começar outra história"}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

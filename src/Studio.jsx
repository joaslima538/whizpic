import React, { useState, useEffect, useRef } from "react";
import { set, del, values } from "idb-keyval";
import {
  Gift,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Sparkles,
  Camera,
  BookOpen,
  Check,
  Trash2,
  Printer,
  Bookmark,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import { artStyles } from "../assets/piloto/styles";
import { sampleMessage, defaultMessage, dragonTitle } from "./Gift";
import { FacePicker, storyArt } from "./Adventures";
import { books, personalize, paths, sampleBook } from "./books";

const blank = { path: 0, name: "", age: "5", photo: "", message: "" };
const steps = ["choose", "child", "message"];

async function portrait(file) {
  if (file.size > 15 * 1024 * 1024) throw Error();
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 480;
  canvas
    .getContext("2d")
    .drawImage(
      img,
      (img.width - side) / 2,
      (img.height - side) / 2,
      side,
      side,
      0,
      0,
      480,
      480,
    );
  img.close();
  return canvas.toDataURL("image/jpeg", 0.87);
}

function illustrationFor(data, book, index) {
  if (data.child) return storyArt(data.child, book, index);
  if (data.sampleStyle)
    return index === 0
      ? "/art/hero-" + data.sampleStyle + ".webp"
      : "/art/sample-" + data.sampleStyle + "-" + index + ".webp";
  return index > 0
    ? "/art/scene-" + (book.id * 2 + index - 1) + ".webp"
    : book.cover;
}

function previewOrder(data, book) {
  const { name, message, photo, age, sampleStyle } = data;
  if (sampleStyle)
    return {
      name,
      message,
      style: artStyles.find((s) => s.id === sampleStyle).label,
    };
  return {
    name,
    message,
    photo,
    age,
    title: book.title,
    cover: illustrationFor(data, book, 0),
    ending: data.child ? undefined : paths[book.id].choices[data.path],
  };
}

function Spread({ data, index, book }) {
  const story =
    data.path === 1
      ? [...book.story.slice(0, 2), ...paths[data.id].ending]
      : book.story;
  const scene = illustrationFor(data, book, index);
  return (
    <div className="spread">
      <img
        alt={
          data.child
            ? data.name + " em " + book.title
            : index
              ? "Ilustração da história"
              : book.title
        }
        src={scene}
      />
      <div className="page">
        {index === 0 ? (
          <>
            {data.photo && (
              <img className="portrait" src={data.photo} alt="Retrato" />
            )}
            <h3>Para {data.name}</h3>
            <p>{data.message || defaultMessage}</p>
          </>
        ) : (
          <>
            {story.slice(index * 2 - 2, index * 2).map((t) => (
              <p key={t}>{personalize(t, data)}</p>
            ))}
            {index === 2 && <b>Fim ✦</b>}
          </>
        )}
      </div>
    </div>
  );
}

export default function Studio({
  screen,
  id,
  close,
  checkout,
  child,
  choose,
  sampleStyle,
  sampleName = "Miguel",
}) {
  const adventure = screen === "adventure";
  const example = screen === "sample" || adventure;
  const [view, setView] = useState(example ? "read" : screen);
  const [project, update] = useState(() =>
    screen === "sample"
      ? {
          ...blank,
          name: sampleName,
          message: sampleMessage,
          sampleStyle,
        }
      : { ...blank, id },
  );
  const data = adventure
    ? {
        ...project,
        child,
        name: child.name,
        age: "6",
        photo: child.portrait,
        message: defaultMessage,
      }
    : project;
  const [index, page] = useState(0);
  const [library, setLibrary] = useState([]);
  const [remove, confirm] = useState(null);
  const [error, warn] = useState("");
  const [pending, busy] = useState(false);
  const [saved, mark] = useState(false);
  const dialog = useRef();
  const touch = useRef();
  function swipe(e) {
    const start = touch.current;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5)
      page(Math.max(0, Math.min(2, index - Math.sign(dx))));
    touch.current = null;
  }
  const book =
    screen === "sample"
      ? { ...sampleBook, title: dragonTitle(data.name) }
      : books[data.id];
  const step = steps.indexOf(view);
  const edit = (patch) => {
    update({ ...data, ...patch });
    mark(false);
  };
  function go(next) {
    warn("");
    confirm(null);
    setView(next);
    page(0);
  }
  function start() {
    update({ ...blank, id: 0 });

    mark(false);
    go("choose");
  }
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  useEffect(() => {
    if (view === "read") dialog.current.scrollTop = 0;
  }, [index]);
  useEffect(() => {
    dialog.current.scrollTop = 0;
    dialog.current.querySelector("h2")?.focus({ preventScroll: true });
    if (view === "library")
      values()
        .then((items) => setLibrary(items.sort((a, b) => b.date - a.date)))
        .catch(() => warn("Este navegador bloqueou o acesso à biblioteca."));
  }, [view]);
  async function upload(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    busy(true);
    warn("");
    try {
      const photo = await portrait(file);
      update((prev) => ({ ...prev, photo }));
      mark(false);
    } catch {
      warn("Use uma foto JPG, PNG ou WebP de até 15 MB.");
    } finally {
      busy(false);
    }
  }
  async function save() {
    busy(true);
    warn("");
    try {
      const item = {
        ...data,
        key: data.key || crypto.getRandomValues(new Uint32Array(4)).join("-"),
        date: Date.now(),
      };
      await set(item.key, item);
      update(item);
      mark(true);
    } catch {
      warn(
        "Não foi possível salvar neste navegador. Use Imprimir / PDF para guardar uma cópia.",
      );
    } finally {
      busy(false);
    }
  }
  async function erase(key) {
    try {
      await del(key);
      setLibrary(library.filter((b) => b.key !== key));
      confirm(null);
    } catch {
      warn("Não foi possível apagar o livro. Tente novamente.");
    }
  }
  const title = {
    choose: "Escolha uma aventura",
    child: "Quem vai viver essa história?",
    message: "Um toque de carinho",
    library: "Meus livros",
    read: book.title,
  }[view];
  return (
    <dialog
      ref={dialog}
      aria-labelledby="title"
      className={"studio " + view + (adventure ? " adventureReader" : "")}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      onKeyDown={(e) => {
        if (view === "read") {
          if (e.key === "ArrowRight") page(Math.min(index + 1, 2));
          if (e.key === "ArrowLeft") page(Math.max(index - 1, 0));
        }
      }}
    >
      <div className="inside">
        <div className="modalbar">
          {adventure ? (
            <button type="button" className="plain" onClick={close}>
              <ChevronLeft size={18} />
              Livros
            </button>
          ) : step > 0 ? (
            <button
              disabled={pending}
              className="plain"
              onClick={() => go(steps[step - 1])}
            >
              <ChevronLeft size={18} />
              Voltar
            </button>
          ) : (
            <span />
          )}
          <b>
            {step >= 0
              ? "Passo " + (step + 1) + " de 3"
              : view === "read"
                ? example
                  ? "Livro de exemplo"
                  : "Livro de " + data.name
                : "Neste navegador"}
          </b>
          <button aria-label="Fechar" className="round" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {step >= 0 && (
          <div className="progress">
            {steps.map((s, i) => (
              <span key={s} className={i <= step ? "on" : ""} />
            ))}
          </div>
        )}
        <h2 id="title" tabIndex={-1}>
          {title}
        </h2>
        {error && <p role="alert">{error}</p>}
        {view === "choose" && (
          <>
            <div className="options">
              {books.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    edit({ id: b.id, path: 0 });
                    go("child");
                  }}
                >
                  <img src={b.cover} alt={b.title} />
                  {b.age}
                </button>
              ))}
            </div>
            <a className="studioLink" href="#/create">
              Ou invente uma história no Estúdio com IA →
            </a>
          </>
        )}
        {view === "child" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!data.name.trim()) {
                warn("Digite o nome da criança.");
                return;
              }
              edit({ name: data.name.trim() });
              go("message");
            }}
          >
            <div className="picked">
              <img src={book.cover} alt="" />
              <div>
                <strong>{book.title}</strong>
                <p>{book.intro}</p>
              </div>
            </div>
            <div className="fields">
              <label>
                Nome da criança
                <input
                  required
                  maxLength="28"
                  placeholder="Ex.: Sofia"
                  value={data.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label>
                Idade
                <select
                  value={data.age}
                  onChange={(e) => edit({ age: e.target.value })}
                >
                  {Array.from({ length: 11 }, (_, i) => (
                    <option key={i} value={i + 2}>
                      {i + 2} anos
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button className="primary">
              Continuar <ArrowRight size={20} />
            </button>
          </form>
        )}
        {view === "message" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go("read");
            }}
          >
            <label>
              Dedicatória para {data.name} (opcional)
              <textarea
                rows="4"
                maxLength="180"
                value={data.message}
                onChange={(e) => edit({ message: e.target.value })}
                placeholder="Escreva uma mensagem especial para a primeira página…"
              />
            </label>
            {data.photo ? (
              <div className="photo">
                <img className="portrait" alt="Retrato" src={data.photo} />
                <button
                  type="button"
                  className="plain"
                  onClick={() => edit({ photo: "" })}
                >
                  Remover foto
                </button>
              </div>
            ) : (
              <label className="upload">
                <Camera />
                Foto na dedicatória (opcional)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={upload}
                  disabled={pending}
                />
              </label>
            )}
            <p className="privacy">
              <ShieldCheck size={18} /> A foto fica apenas neste navegador.
            </p>
            <button className="primary" disabled={pending}>
              <Sparkles size={20} />
              {pending ? "Preparando foto…" : "Gerar prévia grátis"}
            </button>
          </form>
        )}
        {view === "read" && (
          <>
            {adventure && <FacePicker child={child} choose={choose} />}
            <div
              className="spreads"
              onTouchStart={(e) => {
                touch.current = e.touches.length === 1 ? e.touches[0] : null;
              }}
              onTouchEnd={swipe}
            >
              {[0, 1, 2].map((i) => (
                <div className={index === i ? "current" : ""} key={i}>
                  <Spread book={book} data={data} index={i} />
                </div>
              ))}
            </div>
            {!example && index === 1 && (
              <div className="paths">
                <strong>Como a história continua?</strong>
                <div>
                  {paths[book.id].choices.map((choice, i) => (
                    <button
                      key={choice}
                      aria-pressed={i === data.path}
                      onClick={() => {
                        if (i !== data.path) edit({ path: i });
                        page(2);
                      }}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="pagination">
              <button
                className="round"
                aria-label="Página anterior"
                disabled={!index}
                onClick={() => page(index - 1)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">
                {["Dedicatória", "Parte 1", "Parte 2"][index]} · {index + 1}/3
              </span>
              <button
                className="round"
                aria-label="Próxima página"
                disabled={index === 2}
                onClick={() => page(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
            <div className="readerActions">
              {example ? (
                <a className="primary" href="#/create">
                  <Sparkles />
                  Criar meu livro
                </a>
              ) : (
                <>
                  <button className="plain" onClick={() => go("child")}>
                    <Pencil size={17} />
                    Editar
                  </button>
                  <button className="plain" onClick={() => window.print()}>
                    <Printer size={18} />
                    Imprimir / PDF
                  </button>
                  <button
                    className="primary"
                    disabled={pending}
                    onClick={() => (saved ? go("library") : save())}
                  >
                    {saved ? <Check /> : <Bookmark size={18} />}
                    {saved ? "Meus livros" : "Salvar livro"}
                  </button>
                </>
              )}
              <button
                className="simulate"
                onClick={() => checkout(previewOrder(data, book))}
              >
                <Gift size={18} />
                Simular pedido
              </button>
            </div>
          </>
        )}
        {view === "library" && (
          <>
            <a className="studioLink libraryLink" href="#/library">
              Abrir livros e rascunhos do Estúdio →
            </a>
            {!library.length && !error && (
              <div className="empty">
                <BookOpen size={52} />
                <p>
                  Sua primeira aventura começa aqui.
                  <br />
                  Salve um livro para encontrá-lo depois.
                </p>
              </div>
            )}
            {library.map((item) => (
              <div className="stored" key={item.key}>
                <button
                  onClick={() => {
                    update(item);
                    mark(true);
                    go("read");
                  }}
                >
                  <img src={books[item.id].cover} alt="" />
                  <span>
                    {books[item.id].title}
                    <small>Para {item.name}</small>
                  </span>
                </button>
                {remove === item.key ? (
                  <div>
                    <button onClick={() => erase(item.key)}>Apagar</button>
                    <button onClick={() => confirm(null)}>Cancelar</button>
                  </div>
                ) : (
                  <button
                    aria-label={"Excluir livro de " + item.name}
                    onClick={() => confirm(item.key)}
                  >
                    <Trash2 size={20} />
                  </button>
                )}
              </div>
            ))}
            <button className="primary" onClick={start}>
              <Sparkles size={20} />
              Criar livro
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}

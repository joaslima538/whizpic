import React, { useState, useEffect } from "react";
import { BookOpen, Trash2, KeyRound } from "lucide-react";
import { platformAPI } from "../assets/piloto/studio";

const call = (path, body, method = "POST") =>
  platformAPI(
    "family/" + path,
    body ? { method, body: JSON.stringify(body) } : {},
  );
const labels = {
  draft: "Rascunho",
  running: "Em criação",
  failed: "Rever dados",
  paused: "Retomar páginas",
  portraits: "Conferir retratos",
  cover: "Conferir capa",
  done: "Prévia pronta",
  complete: "Livro completo",
  fullPaused: "Produção pausada",
};

function ShelfCover({ id }) {
  const [src, show] = useState("");
  useEffect(() => {
    let active = true;
    call("books/" + id + "/cover", {})
      .then(({ url }) => {
        if (active) show(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  return src ? (
    <img className="shelfThumb" alt="" src={src} onError={() => show("")} />
  ) : (
    <BookOpen />
  );
}
export default function FamilyShelf({ create, onCount }) {
  const [data, show] = useState(),
    [error, fail] = useState(""),
    [key, reveal] = useState(""),
    [busy, working] = useState(false),
    [code, enter] = useState("");
  async function refresh() {
    const result = await call("books");
    show(result);
    onCount(result.books.length);
  }
  useEffect(() => {
    refresh().catch(() =>
      fail(
        "Sem conexão com a estante. Os livros deste aparelho continuam disponíveis.",
      ),
    );
  }, []);
  const creating = data?.books.some((item) => item.state === "running");
  useEffect(() => {
    if (!creating) return;
    const timer = setInterval(() => {
      if (!document.hidden)
        refresh().catch(() => fail("Sem conexão com a estante."));
    }, 5000);
    return () => clearInterval(timer);
  }, [creating]);
  async function act(task) {
    if (busy) return;
    working(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail(e.status ? e.message : "Confira sua conexão e tente novamente.");
    } finally {
      working(false);
    }
  }
  function link(id, asset) {
    return call("books/" + id + "/" + asset, {}).then((r) => r.url);
  }
  async function open(item) {
    const response = await fetch(await link(item.id, "draft"), {
      cache: "no-store",
    });
    if (!response.ok) throw Error();
    const draft = await response.json();
    if (draft.state === "failed") delete draft.resume;
    create(draft);
  }
  const list = data?.books || [];
  return (
    <section
      className="cloudShelf"
      aria-label="Estante privada"
      aria-busy={busy}
    >
      {list.map((item) => (
        <div className="cloudRow" key={item.id}>
          <button
            disabled={busy}
            className="cloudOpen"
            onClick={() => act(() => open(item))}
          >
            {item.hasCover ? <ShelfCover id={item.id} /> : <BookOpen />}
            <span>
              {item.demo && "Demonstração · "}
              {item.state === "draft"
                ? item.story === "custom"
                  ? "Crie do Zero"
                  : "Coleção WhizPic"
                : item.title}
              <small>
                {item.name ? "Para " + item.name : "Livro entregue"}
              </small>
            </span>
            {item.payment && (
              <small>
                {
                  {
                    paid: "Pagamento de teste confirmado",
                    pending: "Pagamento pendente",
                    creating: "Preparando pagamento",
                    checking: "Conferindo pagamento",
                    declined: "Recusado",
                    expired: "Vencido",
                    cancelled: "Cancelado",
                  }[item.payment.status]
                }{" "}
                ·{" "}
                {(item.payment.total / 100).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })}
              </small>
            )}
            <b>{item.delivered ? "Entregue" : labels[item.state]}</b>
          </button>
          <div className="cloudLinks">
            {item.state === "complete" &&
              (item.payment?.format === "pdf" ? ["pdf"] : ["pdf", "print"]).map(
                (asset) => (
                  <button
                    key={asset}
                    disabled={busy}
                    onClick={() =>
                      act(async () =>
                        location.assign(await link(item.id, asset)),
                      )
                    }
                  >
                    {asset === "pdf" ? "PDF digital" : "PDF para impressão"}
                  </button>
                ),
              )}
            {item.state === "done" && (
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    location.assign(await link(item.id, "pdf"));
                  })
                }
              >
                Baixar PDF da prévia
              </button>
            )}
            <button
              disabled={busy}
              onClick={() =>
                act(async () => {
                  if (
                    !window.confirm(
                      "Revogar o consentimento e apagar este livro, as fotos e os dados de criação da estante?",
                    )
                  )
                    return;
                  await call("books/" + item.id, {}, "DELETE");
                  window.dispatchEvent(
                    new CustomEvent("whizpic:deleted", { detail: item.id }),
                  );
                  reveal("");
                  await refresh();
                })
              }
            >
              <Trash2 size={15} /> Apagar e revogar
            </button>
          </div>
          <small>
            Autorização de {new Date(item.consent).toLocaleDateString("pt-BR")}{" "}
            · {item.version}
            {item.expires
              ? " · Até " + new Date(item.expires).toLocaleDateString("pt-BR")
              : ""}
          </small>
        </div>
      ))}
      {data && (
        <details>
          <summary>
            <KeyRound size={17} />{" "}
            {list.length
              ? "Acessar em outro aparelho"
              : "Já tenho uma chave de acesso"}
          </summary>
          {list.length ? (
            <>
              <p>
                Guarde sua chave em local seguro. Ela dá acesso aos livros e
                fotos por 30 dias. Gerar outra substitui a anterior.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => reveal((await call("access", {})).code))
                }
              >
                Gerar chave privada
              </button>
              {key && (
                <>
                  <output>{key}</output>
                  <button
                    onClick={() =>
                      act(() => navigator.clipboard.writeText(key))
                    }
                  >
                    Copiar chave
                  </button>
                </>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    if (
                      !confirm(
                        "Você precisa da chave privada para entrar novamente. Sair deste aparelho?",
                      )
                    )
                      return;
                    await call("logout", {});
                    location.reload();
                  })
                }
              >
                Sair deste aparelho
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    if (
                      !confirm(
                        "Apagar todos os livros e dados da estante privada, revogar as autorizações e encerrar os acessos? Essa ação não pode ser desfeita.",
                      )
                    )
                      return;
                    await call("books", { confirm: true }, "DELETE");
                    location.reload();
                  })
                }
              >
                Excluir minha estante privada
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(async () => {
                  await call("login", { code: code.trim() });
                  enter("");
                  await refresh();
                });
              }}
            >
              <label>
                Chave privada
                <input
                  autoComplete="off"
                  type="password"
                  required
                  value={code}
                  onChange={(e) => enter(e.target.value)}
                />
              </label>
              <button disabled={busy}>Abrir minha estante</button>
            </form>
          )}
        </details>
      )}
      {data?.temporary && list.length > 0 && (
        <small>
          Piloto com armazenamento temporário. Baixe o PDF antes de uma nova
          publicação.
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

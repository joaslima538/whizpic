import React, { useState } from "react";
import { platformAPI } from "../assets/piloto/studio";

export default function VolumeCheck({
  id,
  cast,
  page,
  initial,
  turn,
  comparing,
}) {
  const [marks, set] = useState(initial || {}),
    [person, choose] = useState(0),
    [saving, wait] = useState(false),
    [error, fail] = useState("");
  const key = person + "-" + page;
  const values = marks[key] || [false, false, false, false];
  const ok = (i) => marks[person + "-" + i]?.every(Boolean);
  const count = Array.from({ length: 12 }, (_, i) => i + 1).filter(ok).length;
  async function save(index) {
    wait(true);
    fail("");
    try {
      const next = values.map((v, i) => (i === index ? !v : v));
      set({ ...marks, [key]: next });
      set(
        await platformAPI("family/books/" + id + "/review", {
          method: "POST",
          body: JSON.stringify({ page, person, values: next }),
        }),
      );
    } catch {
      set(marks);
      fail("Não foi possível salvar. Reabra o livro e confira a avaliação.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="volumeCheck">
      <strong>Você reconhece {cast[person].name}?</strong>
      {cast.length > 1 && (
        <div>
          {cast.map((p, i) => (
            <button
              className="text"
              key={i}
              aria-pressed={i === person}
              onClick={() => choose(i)}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="checkRow">
        <img src={cast[person].photo} alt={"Foto de " + cast[person].name} />
        <fieldset disabled={saving || comparing}>
          <legend>{page ? "Página " + page : "Capa"}</legend>
          {["Reconheço o rosto", "Olhos", "Cabelo", "Tom de pele"].map(
            (label, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={values[i]}
                  onChange={() => save(i)}
                />
                {label}
              </label>
            ),
          )}
        </fieldset>
      </div>
      {comparing && <small>Volte ao livro para avaliar esta cena.</small>}
      <small aria-live="polite">
        {saving
          ? "Salvando…"
          : (ok(0) ? "Capa conferida" : "Capa a conferir") +
            " · " +
            count +
            " de 12 páginas conferidas"}
      </small>
      <progress max={12} value={count} />
      <button className="text" onClick={() => turn((page + 1) % 13)}>
        {page === 12 ? "Voltar à capa" : "Conferir página " + (page + 1)} →
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

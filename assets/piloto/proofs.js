import { platformAPI } from "./studio.js";
import { bookPDF } from "./book-pdf.js";
import { composeCover } from "./cover.js";
import { filePicker } from "./upload.js";

const api = (path = "", body, method = "POST") =>
  platformAPI(
    "admin/proofs" + path,
    body ? { method, body: JSON.stringify(body) } : {},
  );
const label = (i) => (i === -1 ? "Capa" : "Página " + (i + 1));
const money = (n) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const style = (s) => (s === "digital" ? "Ilustração digital" : "Realismo");
const product = (s) => (s === "custom" ? "Crie do Zero" : "Coleção");
const criteria = {
  family: "A família reconhece o rosto",
  eyes: "Olhos fiéis",
  hair: "Cabelo fiel",
  skin: "Tom de pele fiel",
  names: "Nome correto em todas as ocorrências",
};
const download = (blob, filename) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
async function portrait(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12000000
  )
    throw Error("Escolha um JPG, PNG ou WebP de até 12 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (Math.min(bitmap.width, bitmap.height) < 400)
      throw Error("Use fotos com pelo menos 400 pixels no lado menor.");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", 0.93);
    return jpeg.length < 1550000 ? jpeg : canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    bitmap.close();
  }
}

export function mountProofs(host, esc, ready) {
  if (host.dataset.proofs) return;
  host.dataset.proofs = "true";
  host.className = "proof";
  host.innerHTML =
    '<div role="status" class="proof-status"></div><div class="proof-body"></div>';
  const info = host.firstElementChild,
    body = host.lastElementChild;
  let run,
    page = -1,
    working = false;
  const button = (action, text, disabled = false, primary = false) =>
    `<button type="button" class="btn small ${primary ? "" : "secondary"}" data-proof="${action}" ${disabled ? "disabled" : ""}>${text}</button>`;
  const path = () => "/" + run.id;
  const change = async (input) =>
    api(path(), { revision: run.revision, ...input });
  const fetchImage = async (i) => (await api(path() + "/" + i)).image;
  async function task(fn) {
    if (working) return;
    working = true;
    body.inert = true;
    info.textContent = "Carregando…";
    try {
      await fn();
      info.textContent = "";
    } catch (e) {
      info.textContent = e.message;
      if (!body.childElementCount)
        body.innerHTML = button("back", "Tentar novamente");
      info.scrollIntoView({ block: "nearest" });
    } finally {
      working = false;
      body.inert = false;
    }
  }
  function member(i) {
    return `<div class="proof-person"><strong>${i ? "Segundo personagem" : "Protagonista"}</strong>
      <label>Nome exato<input name="name${i}" maxlength="32" required></label>
      <label>Foto frontal e, se houver, outro ângulo
      ${filePicker('name="photos' + i + '" accept="image/jpeg,image/png,image/webp" multiple required', { title: "Selecionar fotos", hint: "Até duas fotos, uma pessoa por foto" })}</label></div>`;
  }

  function matrix(list) {
    const cell = (sample, product, style) => {
      const matches = list.filter(
        (r) =>
          r.sample === sample && r.style === style && r.product === product,
      );
      const book = matches.find((r) => r.score.ready) || matches[0];
      if (!book) return '<td><span aria-label="Não iniciada">—</span></td>';
      const status = book.score.ready
        ? "Pronta"
        : book.stage
          ? "Gerando"
          : book.error
            ? "Retomar"
            : book.generated === 13
              ? "Revisar"
              : book.generated + "/13";
      return `<td><button type="button" data-proof="open-${book.id}" class="admin-pill ${book.score.ready ? "good" : ""}" aria-label="Abrir amostra ${sample}, ${status}">${status}</button></td>`;
    };
    const rows = ["collection", "custom"].flatMap((type) =>
      ["realista", "digital"].map(
        (id) =>
          `<tr><th scope="row">${product(type)}<small>${style(id)}</small></th>${[1, 2, 3].map((n) => cell(n, type, id)).join("")}</tr>`,
      ),
    );
    return `<section class="admin-card"><h2>Conferência por amostra</h2>
      <p>Abra uma célula para retomar a prova. Cada livro tem uma capa e 12 páginas.</p>
      <table class="proof-matrix"><thead><tr><th scope="col">Livro</th><th scope="col">01</th><th scope="col">02</th><th scope="col">03</th></tr></thead>
      <tbody>${rows.join("")}</tbody></table>
      <p>Confira os nomes em todas as cenas e os traços de cada personagem em pelo menos 11 das 12 páginas.</p></section>`;
  }

  async function home() {
    run = null;
    const list = await api();
    const complete = new Set(
      list
        .filter((r) => r.score.ready)
        .map((r) => [r.sample, r.style, r.product].join("-")),
    );
    body.innerHTML = `<section class="admin-card proof-intro"><div><small>MARCO 2 · AMOSTRAS</small><h2>Da foto à última página</h2>
      <p>Use o mesmo número para a mesma criança nos dois produtos e estilos. Revise cada rosto com a família. O aceite formal é separado.</p></div>
      <strong>${complete.size} / 12<small> prontas para análise</small></strong></section>
      ${!ready ? '<p class="proof-note">Geração indisponível. Configure a chave do provedor no servidor. As provas salvas continuam disponíveis para revisão.</p>' : ""}
      <div class="proof-layout"><form class="admin-card" data-new>
        <h2>Nova prova</h2><label>Criança de teste<select name="sample">${[1, 2, 3].map((n) => '<option value="' + n + '">Amostra ' + n + "</option>").join("")}</select></label>
        <label>Produto<select name="product"><option value="collection">Coleção · A Concha das Estrelas</option><option value="custom">Crie do Zero · dois personagens</option></select></label>
        <label>Estilo<select name="style"><option value="realista">Realismo</option><option value="digital">Ilustração digital</option></select></label>
        ${member(0)}<div data-extra></div>
        <label class="proof-check"><input type="checkbox" name="consent" required>Confirmo a autorização dos responsáveis para esta prova e o envio das imagens ao provedor.</label>
        <p>Fotos e livros ficam no servidor por até 7 dias, acessíveis aos administradores. É possível apagar antes. A geração consome créditos.</p>
        <button class="btn" ${ready ? "" : "disabled"}>Salvar amostra</button></form>
      <div class="proof-list">${matrix(list)}<section class="admin-card"><h2>Provas salvas</h2>
        ${
          list
            .map(
              (
                r,
              ) => `<div class="proof-row"><strong>Amostra ${r.sample} · ${product(r.product)}</strong>
          <span class="admin-pill ${r.score.ready ? "good" : ""}">${r.score.ready ? "Para análise" : r.stage ? "Gerando" : r.generated + " / 13 imagens"}</span>
          <p>${style(r.style)} · ${new Date(r.created).toLocaleString("pt-BR")}${r.cost ? " · " + money(r.score.total) : ""}</p>
          ${button("open-" + r.id, "Abrir prova")}</div>`,
            )
            .join("") ||
          "<p>Nenhuma prova salva. Comece pelo Realismo e confira a capa antes de gerar as páginas.</p>"
        }
      </section></div></div>`;
  }
  async function create(form) {
    const fields = new FormData(form);
    const custom = fields.get("product") === "custom";
    const characters = [];
    for (let i = 0; i < (custom ? 2 : 1); i++) {
      const files = fields.getAll("photos" + i);
      if (files.length > 2)
        throw Error("Selecione até duas fotos por personagem.");
      characters.push({
        name: fields.get("name" + i),
        photos: await Promise.all(files.map(portrait)),
      });
    }
    const item = await api("", {
      sample: Number(fields.get("sample")),
      product: fields.get("product"),
      style: fields.get("style"),
      premise: fields.get("premise"),
      consent: fields.has("consent"),
      characters,
    });
    await open(item.id);
  }
  async function open(id) {
    run = await api("/" + id);
    page = -1;
    if (run.stage) await wait();
    await draw();
  }
  const approved = () =>
    run.art[-1]?.reviews?.every((r) => Object.values(r).every(Boolean));
  const complete = () => run.generated === 13;
  function reviewForm(art) {
    if (!art) return "";
    const fixed = page === -1 && run.generated > 1;
    return `<form class="admin-card" data-review><h2>Conferência · ${label(page)}</h2>
      <p>Marque apenas o que foi confirmado. Uma caixa vazia registra falha ao salvar.</p>
      <div class="proof-grid">${run.brief.characters
        .map(
          (
            person,
            i,
          ) => `<fieldset ${fixed ? "disabled" : ""}><legend>${esc(person.name)}</legend>
        ${Object.entries(criteria)
          .map(
            ([key, title]) =>
              `<label class="proof-check"><input type="checkbox" name="${i}-${key}" ${art.reviews?.[i][key] ? "checked" : ""}>${title}</label>`,
          )
          .join("")}</fieldset>`,
        )
        .join("")}</div>
      ${fixed ? "<p>Capa fixada para manter a continuidade do livro.</p>" : '<button class="btn">Salvar avaliação</button>'}</form>`;
  }
  function costForm() {
    if (!run.score.all) return "";
    const values = {
      text: "Texto e revisões",
      images: "Imagens iniciais",
      extras: "Tentativas extras",
      target: "Meta por livro",
    };
    return `<form class="admin-card" data-cost><h2>Conferência financeira</h2>
      <p>Confira os registros de uso no relatório com a fatura do provedor. Informe os valores cobrados em reais, sem contar uma tentativa duas vezes.</p>
      <div class="proof-grid">${Object.entries(values)
        .map(
          ([k, v]) =>
            `<label>${v} (R$)<input type="number" name="${k}" min="0" step=".01" value="${run.cost ? run.cost[k] / 100 : ""}" required></label>`,
        )
        .join("")}</div>
      <label>Referência da fatura e da meta escrita, sem dados pessoais<input name="record" required minlength="3" maxlength="100" value="${esc(run.cost?.record || "")}"></label>
      <label class="proof-check"><input type="checkbox" name="poses" ${run.cost?.poses ? "checked" : ""}>Conferi frente, perfil, corpo inteiro e mudança de roupa.</label>
      <button class="btn">Registrar custos</button>
      ${run.cost ? `<strong>Total ${money(run.score.total)} · ${run.score.total <= run.cost.target ? "Dentro da meta" : "Acima da meta"}</strong>` : ""}</form>`;
  }

  async function draw() {
    const art = run.art[page],
      cover = page === -1,
      locked = cover && run.generated > 1;
    const sheet = cover ? null : run.plan?.pages[page];
    const photos = run.brief.characters
      .map(
        (
          p,
          i,
        ) => `<div><strong>${esc(p.name)}</strong><div class="proof-refs">${p.photos.map((src) => `<img src="${src}" alt="Referência de ${esc(p.name)}">`).join("")}</div>
      ${run.plan ? `<p>${esc(run.plan.cast[i].appearance)} ${esc(run.plan.cast[i].signature)}</p>` : ""}</div>`,
      )
      .join("");
    const image = art ? await fetchImage(page) : null;
    const approvedCover = !cover && run.art[-1] ? await fetchImage(-1) : null;
    const score = run.score;
    body.innerHTML = `<div class="proof-actions">${button("back", "← Todas as provas")}${button("reload", "Atualizar")}${button("report", "Relatório de uso e avaliação")}${complete() ? button("pdf", "Baixar livro PDF") : ""}${button("delete", "Excluir prova")}</div>
      <section class="admin-card proof-intro"><div><small>AMOSTRA ${run.sample} · ${product(run.product).toUpperCase()} · ${style(run.style).toUpperCase()}</small>
      <h2>${esc(run.plan?.title || "Preparar referências e roteiro")}</h2><p>${run.calls} chamadas ao provedor · Expira em ${new Date(run.expires).toLocaleString("pt-BR")}</p></div>
      <strong>${run.generated} / 13<small> imagens geradas</small></strong></section>
      ${run.error ? `<p class="proof-note" role="alert">${esc(run.error)}</p>` : ""}
      ${
        run.plan
          ? `<nav class="proof-pages" aria-label="Cenas da prova">${[
              -1,
              ...run.plan.pages.keys(),
            ]
              .map((i) => {
                const item = run.art[i];
                const result = item?.reviews
                  ? item.reviews.every((r) => Object.values(r).every(Boolean))
                    ? "✓"
                    : "!"
                  : item
                    ? "•"
                    : "";
                return `<button data-proof="page:${i}" aria-label="${label(i)} ${result}" aria-current="${i === page}" ${i >= 0 && !approved() ? "disabled" : ""}>${i === -1 ? "Capa" : i + 1} ${result}</button>`;
              })
              .join("")}</nav>
      <details class="admin-card"><summary>Roteiro e enquadramentos · 12 páginas</summary>
      ${(run.notes || []).map((n) => `<p>${esc(n.issue)}</p>`).join("")}
      ${run.plan.pages.map((s, i) => `<p><b>${i + 1} · ${esc(s.heading)}</b> — ${esc(s.body)} <em>${esc(s.framing)}</em></p>`).join("")}</details>`
          : ""
      }
      <div class="proof-layout"><section class="admin-card"><h2>Referências originais</h2>${photos}
      ${approvedCover ? `<h3>Capa aprovada</h3><img class="proof-art" src="${approvedCover}" alt="Capa aprovada">` : ""}</section>
      <section class="admin-card proof-scene"><h2>${label(page)}${sheet ? " · " + esc(sheet.heading) : ""}</h2>
      ${image ? `<img class="proof-art" src="${cover ? await composeCover(image, run.plan.title) : image}" alt="${label(page)}">` : ""}
      ${sheet ? `<p>${esc(sheet.body)}</p><p><em>${esc(sheet.framing)}</em></p>` : ""}
      ${!run.plan ? "<p>Verifique a nitidez e a iluminação. A primeira etapa analisa as fotos e prepara o roteiro. A capa só será criada quando você solicitar.</p>" : ""}
      ${art ? `<p>Tentativa ${art.attempt} · ${art.issues === null ? "Revisão automática indisponível" : esc(art.issues.join(" ") || "Sem alertas automáticos")}. Confira com a família.</p>` : ""}
      ${art && !locked ? '<label>Ajuste da cena<textarea maxlength="500" placeholder="Ex. Preservar os cachos na testa e manter a íris castanha."></textarea></label>' : ""}
      <div class="proof-actions">${!locked ? button("generate", !run.plan ? "Verificar fotos e preparar roteiro" : art ? "Refazer esta imagem" : cover ? "Gerar capa" : "Gerar página", !ready, !art) : ""}
      ${approved() && !complete() ? button("batch", "Gerar páginas restantes", !ready, true) : ""}
      ${page < 11 && approved() ? button("next", "Próxima página →") : ""}</div>
      </section></div>
      ${reviewForm(art)}
      <section class="admin-card"><h2>Resultado por personagem</h2>
      ${score.people.map((s, i) => `<p><b>${esc(run.brief.characters[i].name)}</b> · ${s.reviewed}/13 avaliações · ${s.pages}/12 páginas com olhos, cabelo e pele fiéis (mínimo 11) · ${s.names ? "Nomes conferidos" : "Nomes a conferir"} · ${s.recognized ? "Reconhecimento confirmado" : "Reconhecimento a conferir"}</p>`).join("")}
      <span class="admin-pill ${score.ready ? "good" : ""}">${score.ready ? "Para análise da contratante" : score.visual ? "Conferir custos e poses" : "Revisão pendente"}</span></section>
      ${costForm()}`;
  }

  async function wait() {
    while (true) {
      const status = await api(path() + "/status");
      if (!status.stage) break;
      info.textContent = status.stage + "…";
      await new Promise((r) => setTimeout(r, 1500));
    }
    run = await api(path());
  }
  async function generate(index, feedback) {
    info.textContent = "Iniciando geração…";
    await change({ action: "generate", index, feedback });
    await wait();
  }
  async function batch() {
    const missing = run.plan.pages.map((_, i) => i).filter((i) => !run.art[i]);
    if (
      !confirm(
        "Gerar " +
          missing.length +
          " páginas com consumo de créditos? Mantenha esta tela aberta. A sequência pausa se houver um alerta crítico.",
      )
    )
      return;
    for (const i of missing) {
      if (!host.isConnected) break;
      page = i;
      try {
        await generate(page, "");
      } catch (error) {
        await draw();
        throw error;
      }
      if (run.error || run.art[page]?.critical !== false) break;
    }
    await draw();
  }
  async function act(key) {
    if (key === "back") return home();
    if (key === "reload") return open(run.id);
    if (key.startsWith("open-")) return open(key.slice(5));
    if (key === "delete") {
      if (
        !confirm(
          "Excluir definitivamente fotos, imagens e registros desta prova?",
        )
      )
        return;
      await api(path(), { revision: run.revision }, "DELETE");
      return home();
    }
    if (key === "report") {
      const report = await api(path() + "/report");
      return download(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json",
        }),
        "marco-2-" + run.id + ".json",
      );
    }
    if (key === "pdf") {
      const images = {};
      for (let i = -1; i < 12; i++) images[i] = await fetchImage(i);
      return download(
        await bookPDF(run.plan, images),
        "livro-" + run.id + ".pdf",
      );
    }
    if (key === "batch") return batch();
    if (key.startsWith("page:")) page = Number(key.split(":")[1]);
    if (key === "next") page++;
    if (key === "generate") {
      if (
        run.art[page] &&
        !confirm(
          "Substituir a imagem e sua avaliação? Esta operação consome créditos.",
        )
      )
        return;
      await generate(
        run.plan ? page : -2,
        body.querySelector("textarea")?.value || "",
      );
    }
    await draw();
  }

  host.addEventListener("change", (e) => {
    if (e.target.name === "product")
      body.querySelector("[data-extra]").innerHTML =
        e.target.value === "custom"
          ? member(1) +
            '<label>Ideia da família<textarea required name="premise" minlength="50" maxlength="2400" placeholder="Descreva a aventura em pelo menos 50 caracteres."></textarea></label>'
          : "";
  });
  host.addEventListener("click", (event) => {
    const key = event.target.closest("[data-proof]")?.dataset.proof;
    if (key) task(() => act(key));
  });
  host.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    task(async () => {
      if (form.matches("[data-new]")) return create(form);
      const data = new FormData(form);
      if (form.matches("[data-review]")) {
        const reviews = run.brief.characters.map((_, i) =>
          Object.fromEntries(
            Object.keys(criteria).map((k) => [k, data.has(i + "-" + k)]),
          ),
        );
        await change({ action: "review", index: page, reviews });
      } else {
        const cost = { record: data.get("record"), poses: data.has("poses") };
        for (const k of ["text", "images", "extras", "target"])
          cost[k] = Math.round(Number(data.get(k)) * 100);
        await change({ action: "cost", cost });
      }
      run = await api(path());
      await draw();
    });
  });
  task(home);
}

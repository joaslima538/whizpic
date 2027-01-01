import { platformAPI } from "./studio.js";

const api = (body) =>
  platformAPI("admin/editions", { method: "POST", body: JSON.stringify(body) });
async function upload(file) {
  if (
    !file ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12000000
  )
    throw Error("Envie uma imagem JPEG, PNG ou WebP até 12 MB.");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 1152 / image.width, 1152 / image.height);
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.88);
}
export function mountEditions(host, refresh, esc) {
  const editor = document.createElement("details");
  editor.className = "admin-card editionDesk";
  host.prepend(editor);
  editor.innerHTML = `<summary>Estúdio da Coleção · criar ou editar uma edição</summary>
 <p>Use nomes fictícios e artes autorizadas sem texto. Os nomes de exemplo viram os marcadores {1} a {4}, da esquerda para a direita nas ilustrações. Inclua todos em cada página.</p>
 <form>
 <fieldset>
 <label>Abrir obra<select name="source"><option value="">Nova história</option></select></label>
 <button type="button" class="btn secondary small" data-open>Abrir edição</button>
 <label>Nomes de exemplo, separados por vírgula<input name="roles" value="Nina" maxlength="120" required></label>
 <label>Idade de leitura<select name="ages"><option>6–10</option><option>2–5</option></select></label>
 <label class="wide">Ideia para uma nova história<textarea name="idea" maxlength="1200"></textarea></label>
 <button type="button" class="btn secondary" data-plan>Criar roteiro com IA</button>
 <label>Título<input name="title" maxlength="90" required></label>
 <label>Faixa etária na vitrine<input name="age" maxlength="35" required value="6 a 10 anos"></label>
 <label>Preço em reais<input name="price" type="number" min="0.01" max="9999.99" step=".01" required value="119.00"></label>
 <label class="wide">Sinopse<textarea name="intro" maxlength="260" required></textarea></label>
 <label>Realismo · navegar pelas cenas<select name="scene">${Array.from({ length: 13 }, (_, i) => '<option value="' + i + '">' + (i ? "Página " + i : "Capa") + "</option>").join("")}</select></label>
 <div class="editionScene wide">
 <div><img alt="Ilustração atual" hidden><label>Substituir arte<input name="image" type="file" accept="image/jpeg,image/webp,image/png"></label></div>
 <div><label>Texto da página<textarea name="body" maxlength="380"></textarea></label>
 <label>Direção da cena<textarea name="direction" maxlength="300"></textarea></label>
 <p data-example></p>
 <label>Ajuste visual opcional<input name="feedback" maxlength="500"></label>
 <button class="btn secondary" type="button" data-generate>Gerar ilustração com IA</button></div>
 </div>
 <label class="wide"><span><input type="checkbox" required name="approved"> Revisei as 12 páginas, a capa, os nomes e as ilustrações. Autorizo a publicação.</span></label>
 <button class="btn">Publicar edição</button><p data-count></p>
 </fieldset>
 <p role="status"></p></form>`;
  const form = editor.querySelector("form"),
    f = form.elements,
    find = (s) => editor.querySelector(s),
    message = find("[role=status]");
  let pages, art, id, version;
  const names = () => f.roles.value.split(",").map((x) => x.trim());
  const current = () => Number(f.scene.value);
  function preview() {
    const text = current() ? f.body.value : f.title.value;
    find("[data-example]").textContent =
      "Exemplo · " +
      text.replace(/\{([1-4])\}/g, (_, i) => names()[i - 1] || "<?>");
    find("[data-count]").textContent =
      pages.filter((p) => p.body && p.direction).length +
      "/12 textos · " +
      art.filter(Boolean).length +
      "/13 artes";
  }
  function draw() {
    const i = current(),
      page = pages[i - 1];
    f.body.value = page?.body || "";
    f.direction.value = page?.direction || "";
    f.body.disabled = f.direction.disabled = !i;
    f.feedback.value = f.image.value = "";
    const img = find("img");
    img.hidden = !art[i];
    if (art[i]) img.src = art[i];
    else img.removeAttribute("src");
    preview();
  }
  function load(data = {}) {
    id = data.id;
    version = data.version;
    f.roles.value = (data.names || ["Nina"]).join(", ");
    f.age.value = data.age || "6 a 10 anos";
    f.price.value = ((data.price || 11900) / 100).toFixed(2);
    f.title.value = data.title || "";
    f.intro.value = data.intro || "";
    f.scene.value = "0";
    f.approved.checked = false;
    pages =
      data.pages ||
      Array.from({ length: 12 }, () => ({ body: "", direction: "" }));
    art = Array.from({ length: 13 }, (_, i) => data.art?.[i] || null);
    draw();
  }
  function payload() {
    return {
      id,
      version,
      names: names(),
      idea: f.idea.value.trim(),
      audience: f.ages.value,
      age: f.age.value,
      price: Math.round(Number(f.price.value) * 100),
      title: f.title.value,
      intro: f.intro.value,
      pages,
    };
  }
  async function run(fn) {
    const fields = find("fieldset");
    if (fields.disabled) return;
    fields.disabled = true;
    message.textContent = "Preparando a edição…";
    try {
      message.textContent = (await fn()) || "Confira a cena antes de publicar.";
    } catch (e) {
      message.textContent = e.message;
    } finally {
      fields.disabled = false;
    }
  }
  editor.ontoggle = async () => {
    if (!editor.open) return;
    try {
      const books = await platformAPI("admin/collections");
      f.source.innerHTML =
        '<option value="">Nova história</option>' +
        books
          .map(
            (b) =>
              '<option value="' + esc(b.id) + '">' + esc(b.title) + "</option>",
          )
          .join("");
      f.source.value = id || "";
    } catch (e) {
      message.textContent = e.message;
    }
  };
  find("[data-open]").onclick = () =>
    run(async () => {
      const result = f.source.value
        ? await api({ action: "load", id: f.source.value })
        : {};
      load(result);
      f.idea.value = "";
      return result.id
        ? "Edição aberta. Publicar cria uma nova versão."
        : "Nova edição iniciada.";
    });
  form.oninput = (e) => {
    if (["body", "direction"].includes(e.target.name))
      pages[current() - 1][e.target.name] = e.target.value;
    if (!["approved", "scene", "source"].includes(e.target.name))
      f.approved.checked = false;
    preview();
  };
  f.scene.onchange = draw;
  f.image.onchange = () =>
    run(async () => {
      art[current()] = await upload(f.image.files[0]);
      draw();
    });
  find("[data-plan]").onclick = () =>
    run(async () => {
      if (!f.idea.value.trim()) throw Error("Conte a ideia da história.");
      if (
        !confirm(
          "Criar um roteiro consome créditos e substitui os textos e as artes deste formulário. Continuar?",
        )
      )
        return "Roteiro mantido.";
      const data = await api({ ...payload(), action: "plan" });
      load({ ...payload(), ...data, age: f.ages.value + " anos" });
      f.scene.value = "1";
      draw();
      return data.editorNotes?.length
        ? data.editorNotes.map((x) => x.issue).join(" ")
        : "Roteiro pronto para revisão. Comece pela capa.";
    });
  find("[data-generate]").onclick = () =>
    run(async () => {
      if (!confirm("Gerar esta arte consome créditos de IA. Continuar?"))
        return "Arte mantida.";
      const i = current();
      if (i && !art[0]) throw Error("Prepare a capa antes do miolo.");
      const { image, warning } = await api({
        ...payload(),
        action: "art",
        index: i - 1,
        feedback: f.feedback.value,
        previousImage: art[i],
        anchor: art[0],
      });
      art[i] = image;
      f.approved.checked = false;
      draw();
      return warning
        ? "A conferência automática sinalizou a cena. Revise antes de aprovar."
        : "Arte pronta para revisão.";
    });
  form.onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const gap = pages.findIndex((p) => !p.body.trim() || !p.direction.trim());
      if (gap >= 0)
        throw Error(
          "Preencha o texto e a direção da página " + (gap + 1) + ".",
        );
      if (!art.every(Boolean))
        throw Error("Falta uma ilustração. Confira a capa e as 12 páginas.");
      const result = await api({
        ...payload(),
        art,
        approved: f.approved.checked,
        action: "publish",
      });
      id = result.id;
      version = result.version;
      f.approved.checked = false;
      await refresh();
      return "Edição publicada.";
    });
  };
  load();
}

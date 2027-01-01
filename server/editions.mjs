import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { books, storyArt } from "../src/books.js";
import { fillNames } from "../src/volumes.js";
import { PilotError, containsName, editorialVersion } from "./engine.mjs";
import { directProof } from "./proof-story.mjs";

async function jpeg(input) {
  const bytes = await sharp(
    input instanceof URL ? await readFile(input) : input,
    { limitInputPixels: 18000000 },
  )
    .rotate()
    .resize({ width: 1152, withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
  return "data:image/jpeg;base64," + bytes.toString("base64");
}
export function shelfPath(story, index) {
  if (!/^shelf-[0-8]$/.test(story)) return;
  const b = books[Number(story.slice(6))];
  if (!b) return index === -1 ? "/art/hero-realista.webp" : undefined;
  // The short sampler has three illustrations after the cover.
  const slot = [-1, 0, 5, 11].indexOf(index);
  if (slot !== -1) return storyArt(b.hero, b, slot);
}
export function shelfArt(story, index) {
  const path = shelfPath(story, index);
  if (path) return jpeg(new URL("../public" + path, import.meta.url));
}
const inserts = {
  farol: [
    1,
    "{1} viu uma asa branca dar voltas sobre o cais. “E se ninguém enxergar a ilha?”, perguntou {2}.",
    "{2} acendeu a lanterna. {1} ficou na ponta dos pés. A luz mal passava dos telhados!",
    "“Vamos levar a luz até o farol!” {1} enrolou o mapa e {2} guardou a lanterna no casaco.",
    "{1} abriu o mapa. A trilha virara um riacho! {2} apontou para uma escada seca, atrás das redes de pesca.",
    "{2} contou os degraus. No vigésimo, o vento quase levou o mapa. {1} prendeu a folha com um pregador.",
    "{1} empurrou a porta da torre. {2} espiou a ilha lá embaixo. A praça parecia um punhado de confete.",
    "O vento apagou a lanterna. {2} tentou outra vez. Com o mapa, {1} fez uma parede contra o vento.",
    3,
    "“Faltam três!” {1} contou os pontinhos no céu. {2} balançou a lanterna bem devagar.",
    "{2} ouviu asas no telhado. {1} contou de novo. Um, dois… cadê o terceiro?",
    4,
  ],
  natal: [
    1,
    "{1} segurou a estrela pela alça. {2} rodou devagar. Uma chuva de pontinhos dourados caiu no chão da cozinha.",
    "{2} levou um guarda-chuva enorme. {1} carregou a estrela bem no meio, onde nem uma gotinha podia entrar.",
    2,
    "{1} e {2} seguiram a luz até a padaria. A padeira chamou os dois para perto do balcão.",
    3,
    "{2} abriu um saco de pão. {1} recortou um quadrado de papel. Era pequeno, mas dava uma estrela!",
    4,
    "{1} e {2} voltaram para a praça. Uma menina veio atrás, com uma estrela do tamanho de uma bolacha.",
    5,
    "Quando {1} soltou o galho, {2} ouviu uma risadinha. A estrela fazia cócegas no nariz da menina.",
    6,
  ],
};
function mark(text, names) {
  return text.replace(/[\p{L}\p{M}'’-]+/gu, (word) =>
    names.includes(word) ? "{" + (names.indexOf(word) + 1) + "}" : word,
  );
}
export async function pilotEdition(item, withArt = true) {
  if (!item.seed || !Object.hasOwn(inserts, item.id)) return;
  const base = new URL("../assets/" + item.id + "/", import.meta.url);
  const story = JSON.parse(await readFile(new URL("story.json", base), "utf8"));
  const names = ["Nina", "Theo"],
    art = withArt ? [await jpeg(new URL("cover.webp", base))] : [],
    pages = [];
  for (const part of inserts[item.id]) {
    const original = typeof part === "number" && story.pages[part - 1];
    pages.push({
      body: original ? mark(original.body, names) : part,
      direction: original
        ? mark(original.place + " " + original.wardrobe, names).slice(0, 300)
        : "Continue a cena conforme o texto, com os mesmos objetos e roupas da história.",
    });
    if (withArt)
      art.push(
        original ? await jpeg(new URL("page-" + part + ".webp", base)) : null,
      );
  }
  return {
    id: item.id,
    version: "piloto-1",
    title: mark(story.title, names),
    intro: mark(item.intro, names),
    age: "4 a 8 anos",
    price: 11900,
    names,
    pages,
    art,
    style: "realista",
  };
}
function check(ok, msg) {
  if (!ok) throw new PilotError(msg);
}
function field(s, n) {
  check(
    typeof s === "string" && s.trim() && s.length <= n,
    "Confira os campos obrigatórios e os limites de texto.",
  );
  return s.trim();
}
function roles(input) {
  const names = input?.names;
  check(
    Array.isArray(names) &&
      names.length >= 1 &&
      names.length <= 4 &&
      names.every(
        (n) => typeof n === "string" && /^[\p{L}\p{M}'’-]{1,28}$/u.test(n),
      ) &&
      new Set(names.map((n) => n.toLowerCase())).size === names.length,
    "Use um a quatro nomes fictícios diferentes, sem espaços.",
  );
  return names;
}
function template(input, strict) {
  const names = roles(input);
  function mapped(value, max, all = false) {
    const s = field(value, max);
    check(
      !/[{}]/.test(
        fillNames(
          s,
          names.map(() => ""),
        ),
      ) &&
        ![...s.matchAll(/\{([1-4])\}/g)].some((m) => m[1] > names.length) &&
        names.every(
          (name, i) =>
            !containsName(s.toLowerCase(), name.toLowerCase()) &&
            (!all || s.includes("{" + (i + 1) + "}")),
        ),
      "Use marcadores válidos no lugar dos nomes e inclua cada personagem nas 12 páginas.",
    );
    check(
      fillNames(
        s,
        names.map(() => "x".repeat(28)),
      ).length <= 680,
      "O texto é longo demais após substituir os nomes.",
    );
    return s;
  }
  check(
    Array.isArray(input.pages) && input.pages.length === 12,
    "São necessárias doze páginas.",
  );
  const pages = input.pages.map((p) => ({
    body: mapped(p?.body, 380, true),
    direction: mapped(p?.direction, 300),
  }));
  check(
    Number.isInteger(input.price) && input.price >= 1 && input.price <= 999999,
    "Confira o preço do livro.",
  );
  const result = {
    title: mapped(input.title, 90),
    intro: mapped(input.intro, 260),
    age: field(input.age, 35),
    price: input.price,
    names,
    pages,
    style: "realista",
    editorialVersion,
  };
  if (strict) {
    check(
      input.approved === true &&
        Array.isArray(input.art) &&
        input.art.length === 13,
      "Aprove a edição com capa e 12 ilustrações.",
    );
  }
  return result;
}
async function artwork(url) {
  check(
    typeof url === "string" &&
      url.length <= 1400000 &&
      /^data:image\/jpeg;base64,\/9j\//.test(url),
    "Inclua uma imagem JPEG em cada posição.",
  );
  try {
    return await jpeg(Buffer.from(url.split(",")[1], "base64"));
  } catch {
    throw new PilotError("Imagem inválida.");
  }
}
export async function approvedEdition(input) {
  const e = template(input, true);
  e.art = [];
  for (const image of input.art) e.art.push(await artwork(image));
  return e;
}
export function editionPlan(e, cast) {
  const names = cast.map((p) => p.name),
    fill = (s) => fillNames(s, names);
  const scene = (setting, action) => ({
    setting,
    action,
    emotion: "Natural, conforme a ação",
    time: "Preserve a luz do original",
    wardrobe: "Figurino da obra",
    continuity: "Mesmo cenário, objetos e paleta",
  });
  const title = fill(e.title),
    synopsis = fill(e.intro);
  const plan = directProof(
    {
      title,
      synopsis,
      styleGuide: "Realismo WhizPic. Preserve as ilustrações originais.",
      cover: scene(title, synopsis),
      pages: e.pages.map((p) => ({
        ...scene(fill(p.direction), fill(p.body)),
        heading: title.slice(0, 130),
        body: fill(p.body),
      })),
    },
    cast,
  );
  const label = new Intl.ListFormat("pt-BR").format(names);
  plan.title = names.every((n) => containsName(title, n))
    ? title
    : label + " • " + title;
  if (plan.title.length > 140) plan.title = label;
  for (const [i, s] of [plan.cover, ...plan.pages].entries())
    if (e.art?.[i])
      s.framing =
        "Preserve a composição original. Rostos visíveis, da esquerda para a direita: " +
        s.characters.join(", ");
  return plan;
}

export async function author(input, engine) {
  const names = roles(input),
    update = () => {};
  const brief = {
    characters: names.map((name) => ({ name, photos: [] })),
    count: 12,
    style: "realista",
    theme: "Aventura",
    audience: input.audience === "2–5" ? "2–5" : "6–10",
    tone: "Infantil",
    premise:
      "Crie um livro inédito infantil para a coleção WhizPic, seguindo a ideia editorial. " +
      field(input.idea || input.intro, 1200),
  };
  if (input.action === "plan") {
    const { plan, editorNotes } = await engine.plan(
      brief,
      update,
      null,
      "editorial",
    );
    const map = (s) => mark(s, names);
    return {
      title: map(plan.title),
      intro: map(plan.synopsis),
      pages: plan.pages.map((p) => ({
        body: map(p.body),
        direction: map([p.setting, p.wardrobe, p.action].join(" ")).slice(
          0,
          300,
        ),
      })),
      editorNotes,
    };
  }
  check(
    input.action === "art" &&
      Number.isInteger(input.index) &&
      input.index >= -1 &&
      input.index < 12,
    "Confira a cena.",
  );
  const plan = editionPlan(
    template(input, false),
    names.map((name, i) => ({
      name,
      id: "P" + (i + 1),
      role: "Personagem fictícia",
    })),
  );
  const anchor = input.index < 0 ? undefined : await artwork(input.anchor);
  const previousImage = input.previousImage
    ? await artwork(input.previousImage)
    : undefined;
  const result = await engine.illustration(
    {
      brief,
      plan,
      index: input.index,
      anchor,
      previousImage,
      feedback: input.feedback,
    },
    update,
    null,
    "editorial",
  );
  return {
    image: await artwork(result.image),
    warning: result.critical !== false,
  };
}

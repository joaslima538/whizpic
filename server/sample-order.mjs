import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { day } from "./vault.mjs";
import { check } from "./commerce.mjs";
const story = {
  name: "Lia",
  cover: 7,
  title: "Lia e a chave dos quatro cantos",
  order: [2, 3, 1, 0],
  dedication:
    "Para quem pede só mais uma história e acaba abrindo um mundo inteiro.\n\nCom carinho, da sua família.",
  pages: [
    "Na biblioteca da floresta, Lia achou uma chave de ouro. A chave não abria portas. Quando girava, fazia a crina de um unicórnio aparecer entre as páginas!",
    "Lia desenhou o que faltava. Quatro patas, uma cauda e… “Espere!”, pediu o unicórnio. “Também preciso de um caminho.”",
    "Lia pintou um arco-íris. O unicórnio pulou na primeira cor e os dois escorregaram até a última. Tchibum!",
    "No fundo do mar, Lia encontrou uma tartaruguinha aflita. “A correnteza levou minha canção. Agora eu não sei voltar pra casa.”",
    "Uma concha brilhava na areia. Lia encostou o ouvido. De lá de dentro saiu um som pequenino. “Plim!”",
    "Lia girou a chave no baú do recife. Lá dentro, entre as pérolas, havia um mapa e uma segunda nota. “Plom!” O mapa apontava para um vale.",
    "No vale, Lia ouviu o plim, o plom e um som que parecia vir debaixo das folhas. “Poc!” Um focinho verde rompeu a casca de um ovo.",
    "Lia repetiu o barulhinho. “Poc!” O filhote respondeu com uma batida da cauda. O chão tremeu debaixo dos seus pés.",
    "A mãe do dinossauro apareceu e deu nos dois um abraço enorme. Lá no alto, Lia viu uma estrela bater palmas. Faltava descobrir a última nota!",
    "Lia pegou carona num foguete. A estrelinha estava com a boca aberta e os olhos arregalados. Era uma cantora com soluço!",
    "Lia tentou fazer uma careta. A estrela riu tanto que o soluço passou. “Tim!” As quatro notas fizeram a chave girar sozinha.",
    "Lia cantou no microfone. “Plim, plom, poc, tim!” Lá embaixo, uma tartaruguinha seguiu a música até o seu recife. E na biblioteca um livro novo começou a cantar.",
  ],
};
// Isolated checkout exercise. No provider calls, photos, real notifications or AI jobs.
const cache = new Map();
function art(world, frame) {
  const key = world + "-" + frame;
  if (!cache.has(key))
    cache.set(
      key,
      sharp(
        new URL("../public/cast/0-" + key + ".webp", import.meta.url).pathname,
      )
        .resize(520)
        .jpeg()
        .toBuffer()
        .then((b) => "data:image/jpeg;base64," + b.toString("base64")),
    );
  return cache.get(key);
}
export async function samplePages(count) {
  const pages = [];
  for (let i = 0; i < count; i++)
    pages.push({
      image: await art(story.order[Math.floor(i / 3)], i % 3),
      heading: story.title,
      body: story.pages[i],
    });
  return pages;
}
export async function sampleOrder(db, owner) {
  const created = Date.now(),
    key = "demo:" + owner;
  const index = (await db.get(key, owner)) || {
    id: key,
    kind: "demo",
    owner,
    body: { ids: [] },
  };
  const ids = [];
  let row;
  for (const previous of index.body.ids) {
    const sample = await db.get("book:" + previous, owner);
    if (sample && sample.expires > created) {
      ids.push(previous);
      if (sample.body.order?.status !== "paid") row = sample;
    }
  }
  if (!row) {
    check(
      ids.length < 3,
      "Você já tem três exemplos. Exclua um em Meus livros para repetir o teste.",
      429,
    );
    const id = randomUUID(),
      bookId = "book:" + id;
    index.body.ids = [...ids, id];
    index.expires = created + day;
    await db.put(index);
    const body = {
      id,
      created,
      previewAt: created,
      demo: true,
      state: "done",
      generations: 1,
      usage: [],
      history: [],
      retried: [],
      reminder: "off",
      receipt: {
        at: created,
        version: "demo",
        purpose: "Exemplo fictício",
        guardian: "Maria de Teste",
        email: "teste@example.org",
        phone: "11900000000",
      },
      book: {
        story: "sample",
        brief: { characters: [], readingAge: 6 },
        dedication: story.dedication,
      },
      result: {
        cover: await art(story.cover, 0),
        title: story.title,
        names: ["Lia"],
        dedication: story.dedication,
        pages: await samplePages(2),
      },
    };
    row = { id: bookId, kind: "book", owner, expires: created + day, body };
    await db.put(row);
  }
  check(row.body.demo, "Demonstração indisponível.");
  return {
    bookId: row.body.id,
    title: story.title,
    cover: row.body.result.cover,
    demo: true,
    generation: 1,
  };
}

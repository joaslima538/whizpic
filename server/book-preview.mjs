import { books, personalize, sampleBook } from "../src/books.js";
import { PilotError, validateBrief, containsName } from "./engine.mjs";
import { collectionPlan, directProof } from "./proof-story.mjs";
import { portrait, approvedImages } from "./portraits.mjs";
import { describeCast } from "./profiles.mjs";

// The quick shelf has four fixed paragraphs per book. Use its actual text
// instead of letting a language model rewrite an existing family selection.
const settings = [
  [
    "Um foguete vermelho sobre a Terra, céu índigo pontilhado de estrelas",
    "Traje espacial branco com detalhes violeta, capacete aberto",
  ],
  [
    "Vale verde com samambaias gigantes, cascata e filhote de dinossauro",
    "Colete verde de explorador e mochila pequena",
  ],
  [
    "Castelo rosado, nuvens de pêssego e um unicórnio de crina perolada",
    "Traje real violeta e dourado, coroa delicada",
  ],
  [
    "Recife turquesa, raios de luz através da água e a tartaruga Tuca",
    "Roupa de mergulho azul, bolha transparente sem reflexos no rosto",
  ],
  [
    "Savana de acácias, capim dourado e um leãozinho",
    "Camisa cáqui, lenço amarelo e binóculos pendurados",
  ],
  [
    "Bairro de telhados coloridos e o cachorrinho Pipoca voando",
    "Traje azul com capa vermelha, sem máscara",
  ],
  [
    "Quarto acolhedor com uma Lua amiga na janela e nuvens",
    "Pijama azul estampado de estrelas",
  ],
  [
    "Bosque de cogumelos, raposa e uma chave dourada",
    "Jardineira verde e camisa cor de mel",
  ],
  [
    "Um livro aberto solta nuvens, o pequeno dragão Pingo é turquesa com chifres dourados, céu estrelado",
    "Jaqueta amarela de aviador e cachecol vermelho",
  ],
];
function shelfPlan(id, person, age) {
  const book = books[id] || {
    ...sampleBook,
    title: "O Dragão das Nuvens",
    intro: "Pingo e uma estrela perdida",
  };
  const [setting, wardrobe] = settings[id];
  const base = {
    setting,
    wardrobe,
    time: "Luz de conto de fadas",
    emotion: "Encantamento natural",
    continuity: "Preserve os mesmos objetos, cores e traje entre as cenas.",
    framing: "Plano próximo",
    characters: ["P1"],
  };
  return {
    title: person.name + " em " + book.title,
    synopsis: book.intro,
    cast: [person],
    styleGuide:
      "WhizPic. Luz dourada suave, texturas ricas e profundidade cinematográfica no cenário ilustrado.",
    cover: { ...base, action: book.intro },
    pages: book.story.map((line, i) => {
      const body = personalize(line, { name: person.name, age });
      return {
        ...base,
        heading: book.title,
        body,
        action: body,
        emotion: i ? "Alegria e curiosidade" : "Surpresa e descoberta",
      };
    }),
  };
}

export async function prepareBook(input, catalog, draft = false) {
  const { story, characters, age, consent, idea } = input || {};
  if (!Number.isInteger(age) || age < 2 || age > 10)
    throw new PilotError("Escolha a idade de leitura.");
  if (
    !Array.isArray(characters) ||
    characters.length < 1 ||
    characters.length > (story === "custom" ? 4 : 1)
  )
    throw new PilotError("Confira as personagens do livro.");
  const custom = story === "custom";
  const shelf = typeof story === "string" && /^shelf-[0-8]$/.test(story);
  const fromPDF =
    typeof story === "string" && /^catalog-[a-z0-9-]{1,64}$/.test(story);
  if (!custom && !shelf && !fromPDF && story !== "concha")
    throw new PilotError("Escolha uma história disponível.");
  if (
    custom &&
    (typeof idea !== "string" ||
      (!draft && idea.trim().length < 10) ||
      idea.length > 1200)
  )
    throw new PilotError("Conte sua ideia em 10 a 1.200 caracteres.");
  if (
    characters.some(
      (p) =>
        p?.gender !== undefined &&
        !["feminino", "masculino", "não informado"].includes(p.gender),
    )
  )
    throw new PilotError("Confira o gênero de cada personagem.");
  let guide;
  if (custom && input.guide) {
    const { answers, step, active } = input.guide;
    if (
      !Array.isArray(answers) ||
      answers.length !== 4 ||
      answers.some((a) => typeof a !== "string" || a.length > 250) ||
      !Number.isInteger(step) ||
      step < 0 ||
      step > 3
    )
      throw new PilotError("Confira as respostas da conversa.");
    guide = { answers, step, active: active === true };
  }
  const brief = {
    consent,
    style: "realista",
    theme: "Aventura",
    count: shelf ? 4 : 12,
    readingAge: age,
    audience: age <= 5 ? "2–5" : "6–10",
    tone: "Infantil",
    characters: characters.map((person) => ({
      name: typeof person?.name === "string" ? person.name.trim() : "",
      photos: person?.photos,
      ...(person?.gender ? { gender: person.gender } : {}),
    })),
    premise: custom
      ? "Escreva uma aventura original seguindo a ideia da família. " +
        idea.trim()
      : "Personalize as cenas do livro da coleção com os dados da família.",
  };
  if (
    brief.characters.some(
      (p) =>
        !p.name ||
        p.name.length > 28 ||
        !Array.isArray(p.photos) ||
        !p.photos.length,
    )
  )
    throw new PilotError("Envie nome e foto para cada personagem.");
  const refs = brief.characters.flatMap((c) => c.photos);
  if (new Set(refs).size !== refs.length)
    throw new PilotError("Use uma foto diferente para cada referência.");
  validateBrief(brief, !shelf);
  let source;
  if (fromPDF) {
    const item = await catalog.get(story.slice(8));
    if (!draft) source = { title: item.title, pdf: await catalog.pdf(item) };
    brief.premise += " Preserve a história do livro " + item.title + ".";
  }
  return { brief, story, source, guide };
}

export async function makePortraits(
  book,
  engine,
  update,
  signal,
  retry,
  checkpoint = async () => {},
) {
  const { brief } = book;
  book.cast ??= await describeCast(brief, engine, update);
  book.portraits ??= [];
  for (const [i, person] of brief.characters.entries()) {
    if (retry === undefined ? book.portraits[i] : retry !== i) continue;
    signal.throwIfAborted();
    book.portraits[i] = await portrait(
      engine,
      person,
      book.cast[i],
      brief.style,
      update,
    );
    await checkpoint();
  }
}

function verified(answer) {
  if (answer.critical !== false)
    throw new PilotError(
      "A ilustração não passou pela conferência visual. Tente novamente ou escolha uma foto com boa luz.",
    );
  return answer.image;
}

export async function makeCover(
  book,
  engine,
  update,
  signal,
  checkpoint = async () => {},
) {
  const { brief, story, source, cast } = book;
  const portraits = approvedImages(book);
  if (!book.plan) {
    signal.throwIfAborted();
    let plan;
    if (story === "concha") plan = collectionPlan(cast[0]);
    else if (story.startsWith("shelf-"))
      plan = shelfPlan(Number(story.slice(6)), cast[0], brief.readingAge);
    else {
      update("Escrevendo a história");
      ({ plan } = await engine.plan(brief, update, source, true));
    }
    book.plan = directProof(plan, cast);
    if (cast.length === 1 && !containsName(book.plan.title, cast[0].name))
      book.plan.title = cast[0].name + " • " + book.plan.title;
    if (cast.length > 1 && book.plan.title.length > 140)
      book.plan.title = new Intl.ListFormat("pt-BR").format(
        cast.map((p) => p.name),
      );
    if (book.plan.title.length > 140) {
      delete book.plan;
      throw new PilotError("O título ficou longo demais. Tente novamente.");
    }
    delete book.source;
    await checkpoint();
  }
  signal.throwIfAborted();
  const image = verified(
    await engine.illustration(
      { brief, plan: book.plan, portraits, index: -1 },
      update,
      null,
      true,
    ),
  );
  return { title: book.plan.title, cover: image, pages: [] };
}

export async function makePages(
  book,
  result,
  engine,
  update,
  signal,
  checkpoint = async () => {},
) {
  const { brief, plan } = book;
  for (let index = result.pages.length; index < 2; index++) {
    signal.throwIfAborted();
    const image = verified(
      await engine.illustration(
        {
          brief,
          plan,
          index,
          portraits: approvedImages(book),
          anchor: result.cover,
        },
        update,
        null,
        true,
      ),
    );
    const { heading, body } = plan.pages[index];
    result.pages.push({ image, heading, body });
    await checkpoint();
  }
}

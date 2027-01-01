import { shellStory } from "../src/volumes.js";
// Directions for the twelve-page pilot. Only the protagonist's name varies.
const scenes = [
  [
    "Um som na areia",
    shellStory[0],
    "Na areia molhada, P1 se agacha e ergue uma concha azul luminosa.",
    "espanto",
  ],
  [
    "Um pedido baixinho",
    shellStory[1],
    "P1 aproxima a concha da orelha e olha o céu.",
    "curiosidade",
  ],
  [
    "A primeira tentativa",
    shellStory[2],
    "P1 segura a concha que bebe de uma poça nas pedras.",
    "expectativa",
  ],
  [
    "Um susto de mentira",
    shellStory[3],
    "P1 salta com os braços abertos atrás de uma pedra. A concha rola na espuma.",
    "alegria",
  ],
  [
    "O medo da concha",
    shellStory[4],
    "P1 abraça a concha perto do coração e olha para baixo.",
    "carinho",
  ],
  [
    "Uma pista no escuro",
    shellStory[5],
    "P1 observa a espuma que se afasta, com a concha na palma da mão.",
    "concentração",
  ],
  [
    "Uma capa para dois",
    shellStory[6],
    "P1 veste a capa amarela e abre uma aba para abrigar a concha.",
    "cuidado",
  ],
  [
    "O jogo das ondas",
    shellStory[7],
    "P1 respira fundo diante do mar e segura a concha junto ao ombro.",
    "calma",
  ],
  [
    "Devagar, devagar",
    shellStory[8],
    "P1 escuta a concha com atenção, gotas de chuva nas mangas.",
    "expectativa",
  ],
  [
    "O último plim",
    shellStory[9],
    "P1 levanta a concha. Um risco de luz azul alcança uma estrela.",
    "alívio",
  ],
  [
    "Uma praia de estrelas",
    shellStory[10],
    "P1 canta ao lado da concha. Estrelas se refletem nas poças.",
    "alegria",
  ],
  [
    "Boa noite, conchinha",
    shellStory[11],
    "P1 acena para a concha na areia, sob a estrela mais brilhante.",
    "ternura",
  ],
];

export function collectionPlan(profile) {
  const pages = scenes.map(([heading, text, action, emotion], i) => ({
    heading,
    body: text.replace("@", () => profile.name),
    action,
    emotion,
    setting: "Uma enseada com rochas de basalto e pequenas poças",
    time: "Começo da noite",
    wardrobe:
      i < 6
        ? "Suéter azul-marinho, calça areia e botas vermelhas"
        : "Capa de chuva amarela aberta sobre o mesmo suéter, calça e botas. Capuz abaixado.",
    framing: "Mostrar o rosto e a concha azul",
    characters: ["P1"],
    continuity:
      "A mesma concha espiral azul com três pintas douradas, do tamanho da palma de P1.",
  }));
  const { heading, body, ...cover } = pages[10];
  return {
    title: profile.name + " e a Concha das Estrelas",
    cast: [profile],
    cover,
    pages,
    styleGuide:
      "WhizPic • luz âmbar refletida nas faces, índigo profundo e turquesa nas ondas. Camadas de luz, contornos suaves e detalhes luminosos.",
    synopsis:
      "Uma criança ajuda uma concha a curar um soluço que apaga as estrelas.",
  };
}

export const framings = [
  "De frente, plano próximo",
  "Perfil lateral, olho visível",
  "Três quartos, plano médio",
  "Corpo inteiro, pés visíveis, rosto em foco",
  "Plano próximo, três quartos",
  "Perfil lateral",
  "Corpo inteiro, mostrar a mudança de roupa",
  "De frente, plano médio",
  "Três quartos, plano próximo",
  "Perfil lateral",
  "Corpo inteiro, em primeiro plano",
  "De frente, plano próximo para comparar com a capa",
];

export function directProof(plan, profiles) {
  const characters = profiles.map((p) => p.id);
  const names = profiles.map((p) => p.name);
  const direction = (scene, framing) => ({
    ...scene,
    characters,
    framing:
      framing +
      ". Todos os rostos visíveis, separados, bem iluminados, sem oclusão. Da esquerda para a direita, nesta ordem: " +
      characters.join(", ") +
      ".",
  });
  return {
    ...plan,
    cast: profiles,
    title:
      profiles.length === 1
        ? plan.title
        : new Intl.ListFormat("pt-BR").format(names) + " • " + plan.title,
    cover: direction(
      plan.cover,
      "Retrato frontal com os rostos em destaque, sem cobrir olhos nem cabelo",
    ),
    pages: plan.pages.map((page, i) => direction(page, framings[i])),
  };
}

// Internal, unpublished 12-page specimen. Only the protagonist's name varies.
const scenes = [
  [
    "Um som na areia",
    "Na praia, {nome} ouviu um plim debaixo do pé. Uma concha azul tremia na areia. A cada plim, uma estrelinha se apagava no céu.",
    "Na areia molhada, P1 se agacha e ergue uma concha azul luminosa.",
    "espanto",
  ],
  [
    "Um pedido baixinho",
    "{nome} encostou a concha no ouvido. “Estou com soluço!”, disse uma voz fininha. “E cada soluço apaga uma estrela. Plim!”",
    "P1 aproxima a concha da orelha e olha o céu.",
    "curiosidade",
  ],
  [
    "A primeira tentativa",
    "“Beba água devagar”, sugeriu {nome}. A concha tomou três golinhos de uma poça entre as pedras. Fez uma pausa bem comprida. Plim!",
    "P1 segura a concha que bebe de uma poça nas pedras.",
    "expectativa",
  ],
  [
    "Um susto de mentira",
    "{nome} pulou de trás de uma pedra. “Buu!” A concha deu uma risada tão gostosa que rolou até a beira do mar. Plim!",
    "P1 salta com os braços abertos atrás de uma pedra. A concha rola na espuma.",
    "alegria",
  ],
  [
    "O medo da concha",
    "“E se eu apagar a última estrela?”, perguntou a concha. {nome} guardou a concha junto ao peito. “Vou ficar aqui com você.”",
    "P1 abraça a concha perto do coração e olha para baixo.",
    "carinho",
  ],
  [
    "Uma pista no escuro",
    "No silêncio, {nome} reparou num som. As ondas chegavam bem devagar. Depois, voltavam. A concha tentava acompanhar, mas corria demais.",
    "P1 observa a espuma que se afasta, com a concha na palma da mão.",
    "concentração",
  ],
  [
    "Uma capa para dois",
    "Começou a garoar. {nome} vestiu a capa amarela que estava na mochila e abriu uma pontinha para a concha espiar o mar.",
    "P1 veste a capa amarela e abre uma aba para abrigar a concha.",
    "cuidado",
  ],
  [
    "O jogo das ondas",
    "“Vamos brincar de onda?”, chamou {nome}. Quando a água chegou, os dois puxaram o ar. Quando a água voltou, sopraram juntos.",
    "P1 respira fundo diante do mar e segura a concha junto ao ombro.",
    "calma",
  ],
  [
    "Devagar, devagar",
    "Na primeira onda, a concha fez plim. Na segunda, fez só um pi bem baixo. Na terceira, {nome} ficou esperando. E esperando.",
    "P1 escuta a concha com atenção, gotas de chuva nas mangas.",
    "expectativa",
  ],
  [
    "O último plim",
    "Nada de soluço! {nome} abriu um sorriso. A concha soltou um plim diferente, tão redondo e bonito que a primeira estrela acendeu.",
    "P1 levanta a concha. Um risco de luz azul alcança uma estrela.",
    "alívio",
  ],
  [
    "Uma praia de estrelas",
    "{nome} cantou com a concha, no ritmo das ondas. Uma a uma, as estrelas voltaram. Até as poças nas pedras ficaram cheias de céu.",
    "P1 canta ao lado da concha. Estrelas se refletem nas poças.",
    "alegria",
  ],
  [
    "Boa noite, conchinha",
    "Na hora de ir embora, {nome} deixou a concha numa cama de areia. Lá do alto, uma estrela piscou. E a concha respondeu bem baixinho. Plim.",
    "P1 acena para a concha na areia, sob a estrela mais brilhante.",
    "ternura",
  ],
];

export function collectionPlan(profile) {
  const pages = scenes.map(([heading, text, action, emotion], i) => ({
    heading,
    body: text.replace("{nome}", () => profile.name),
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

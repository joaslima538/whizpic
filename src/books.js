export const cast = ["Lia", "Theo", "Clara", "Davi"].map((name, id) => ({
  id,
  name,
  portrait: "/cast/face-" + id + ".webp",
}));

export function storyArt(child, book, page = 0) {
  return `/cast/${child.id}-${book.id}-${page}.webp`;
}

export const books = [
  {
    title: "Missão Espacial",
    hero: cast[0],
    category: "Aventura",
    age: "4 a 8 anos",
    intro: "Uma estrela perdida pede carona até a sua constelação.",
    story: [
      "Na noite em que completou o último risco no mapa do céu, @ ouviu três batidinhas na janela. Era uma estrela do tamanho de uma manga. “Você sabe o caminho de casa?”",
      "@ já tinha # anos e sabia reconhecer a Lua, Marte e até Saturno. Mas uma casa de estrela? Só havia um jeito de descobrir. “Suba no meu foguete!”",
      "Lá do alto, @ viu milhares de luzinhas. Como encontrar a certa? A estrela assobiou baixinho. @ ligou o microfone do foguete e o assobio atravessou o céu.",
      "Um assobio igualzinho respondeu atrás da Lua! A estrelinha correu para os braços da mãe. Desde então, toda noite, duas luzes piscam três vezes na janela de @.",
    ],
  },
  {
    title: "O Vale dos Dinossauros",
    hero: cast[1],
    category: "Animais",
    age: "3 a 7 anos",
    intro: "Um ovo misterioso e um filhote à procura da família.",
    story: [
      "No meio de uma samambaia gigante, @ achou uma pedra que soluçava. “Hic!” A pedra balançou. “Hic!” Uma rachadura apareceu.",
      "Em # anos de vida, @ nunca tinha visto uma pedra com dentes! Era um ovo, e dele saiu um pequeno dinossauro. “Mamãe?”",
      "Havia pegadas na lama. @ pôs o pé dentro de uma delas. Cabiam dez pés ali! “Vamos seguir as pegadas?” O filhote concordou com um soluço.",
      "Atrás da cachoeira, uma dinossaura enorme também soluçava. Quando os dois se abraçaram, os soluços pararam. E @ ganhou um beijo de língua do tamanho de um cobertor!",
    ],
  },
  {
    title: "O Reino Encantado",
    hero: cast[2],
    category: "Fantasia",
    age: "4 a 8 anos",
    intro: "Um unicórnio precisa de ajuda para devolver as cores ao reino.",
    story: [
      "Ao abrir uma caixinha de lápis, @ encontrou uma escada. Ela descia até um castelo onde tudo, até o sorvete de morango, tinha perdido a cor.",
      "“O arco-íris se apagou”, contou um unicórnio. Do alto de seus # anos, @ teve uma ideia. “Posso colorir sua crina?”",
      "A cada mecha pintada, o unicórnio dava um pulinho. Vermelho, laranja, amarelo… No último fio violeta, ele saltou tão alto que deixou um arco de cores no céu!",
      "Choveu cor sobre o reino. @ voltou pela escada com uma lembrança no bolso. Era um lápis que desenhava sete cores de uma vez.",
    ],
  },
  {
    title: "No Fundo do Mar",
    hero: cast[3],
    category: "Aventura",
    age: "3 a 7 anos",
    intro: "Uma tartaruga, um mapa de conchas e um tesouro musical.",
    story: [
      "Ao encostar uma concha na orelha, @ ouviu alguém cantando desafinado. “Falta a última nota!”, dizia uma voz. Era Tuca, a tartaruga.",
      "Tuca soprou uma bolha de ar para @ respirar debaixo d’água. Em # anos, nunca tinha sido tão fácil mergulhar. Um mapa de conchas apontava para o recife.",
      "No baú do recife, cada pérola tocava uma nota. Dó, ré, mi… Faltava uma! @ tirou a concha do bolso e viu uma bolinha brilhante lá no fundo.",
      "Plim! A última nota ecoou. Tuca regeu o coral dos peixinhos e @ dançou até a maré subir. Agora, de cada concha sai um pedacinho daquela canção.",
    ],
  },
  {
    title: "Safári Animal",
    hero: cast[2],
    category: "Animais",
    age: "3 a 7 anos",
    intro: "Uma viagem pela savana em busca de um rugido.",
    story: [
      "“Você viu um rugido por aí?”, perguntou a girafa. @ olhou debaixo do chapéu. Nada. O leãozinho tinha perdido a voz bem no dia do show da savana.",
      "Do alto do pescoço da girafa, @ avistou uma juba no capim. “Tenho # anos e também sinto frio na barriga quando todo mundo olha pra mim.”",
      "“E se a gente começar com um miado?” O leãozinho miou. @ miou de volta. A girafa tentou miar também. Saiu um barulho de buzina!",
      "O leãozinho caiu na gargalhada e, no meio do riso, soltou um rugido de tremer as árvores. Naquela noite, @ e os amigos abriram o show com um trio de miados.",
    ],
  },
  {
    title: "Superdupla",
    hero: cast[3],
    category: "Aventura",
    age: "4 a 8 anos",
    intro: "Um resgate nas alturas com um cãozinho de capa vermelha.",
    story: [
      "Toda manhã, Pipoca levava um chinelo para @. Mas naquele dia o cachorrinho trouxe duas capas vermelhas e um bilhete. “Precisamos de vocês!”",
      "Aos # anos, @ descobriu como voar. Bastava vestir a capa e pensar em alguém que precisava de ajuda. Num sopro, a dupla estava sobre a praça.",
      "Um gatinho tremia no galho mais alto. Pipoca se aproximou, mas o gato encolheu as patinhas. “Já sei!”, disse @. “Vamos fazer uma rede com as capas.”",
      "O gatinho pulou na rede e ronronou até chegar ao chão. A caminho de casa, @ encontrou um novo bilhete. “Tem lugar para mais um na equipe?”",
    ],
  },
  {
    title: "Boa Noite, Lua",
    hero: cast[1],
    category: "Hora de dormir",
    age: "2 a 6 anos",
    intro: "Uma viagem tranquila para embalar o sono da Lua.",
    story: [
      "Já era tarde. A rua dormia, o jardim dormia, até o relógio parecia cochilar. Só a Lua insistia em espiar o quarto de @.",
      "“Não consigo dormir”, ela suspirou. “Tenho # anos e já aprendi um truque”, disse @. “Primeiro, a gente abraça um amigo bem macio.”",
      "@ ergueu o coelhinho de pelúcia. Uma nuvem veio buscá-lo. “Agora, respire devagar. Sinta o cheirinho das flores… e sopre uma vela.”",
      "A Lua bocejou. O coelho fechou os olhinhos. @ se enrolou no cobertor. E a noite, com todo o cuidado do mundo, apagou a última luz.",
    ],
  },
  {
    title: "Floresta Mágica",
    hero: cast[0],
    category: "Fantasia",
    age: "4 a 8 anos",
    intro: "Uma chave dourada abre a biblioteca secreta das árvores.",
    story: [
      "Na trilha dos cogumelos, uma raposa entregou uma chave a @. “Preciso devolver um livro, mas a porta da biblioteca sumiu!”",
      "Aos # anos, @ já sabia que as árvores crescem um pouquinho por dia. E se a porta tivesse crescido junto? Os dois olharam para cima.",
      "Lá estava ela, entre os galhos! @ bateu três vezes no tronco. As raízes se desenrolaram e formaram uma escada até a biblioteca.",
      "Ao girar a chave, @ ouviu mil histórias sussurrando. A raposa devolveu o livro. E na primeira prateleira apareceu um novo, contando a aventura dos dois.",
    ],
  },
].map((book, id) => ({ ...book, id, cover: storyArt(book.hero, { id }) }));

export function personalize(text, { name, age }) {
  return text.replace(/[@#]/g, (mark) => (mark === "@" ? name : age));
}

// A primeira opção leva ao final original de cada conto.
export const paths = [
  {
    choices: ["Seguir o som", "Desenhar no céu"],
    ending: [
      "“E se a gente fizer um desenho bem grande?”, sugeriu @. A estrela pegou o mapa e desenhou um coração. O foguete copiou a curva no céu com um rastro de luz.",
      "De trás de Saturno veio a outra metade do coração! Era a mãe da estrelinha. As duas se abraçaram, e @ voltou para casa seguindo uma trilha de corações.",
    ],
  },
  {
    choices: ["Seguir as pegadas", "Imitar o soluço"],
    ending: [
      "“Hic!”, fez @. “Hic!”, respondeu o filhote. Logo os dois inventaram uma canção de soluços. De repente, a terra tremeu. HIIIIIC!",
      "Uma cabeça gigante apareceu por cima das árvores. Era a mamãe dinossaura! O filhote correu até ela, e @ ensinou aos dois o refrão da nova música da família.",
    ],
  },
  {
    choices: ["Pintar a crina", "Fazer uma dança"],
    ending: [
      "“Faz cócegas!”, riu o unicórnio. Então @ amarrou os lápis nas patinhas dele com fitas. Os dois dançaram uma valsa no jardim, desenhando flores e espirais.",
      "O unicórnio saltou e deixou sete linhas de cor sobre as nuvens. @ rodopiou bem embaixo do arco-íris. Onde os pés tocavam o chão, nasciam flores de todas as cores.",
    ],
  },
  {
    choices: ["Procurar a pérola", "Cantar com Tuca"],
    ending: [
      "No fundo do baú, as pérolas brilhavam em silêncio. “Vamos acordá-las!”, disse @. Tuca cantou a melodia e @ experimentou uma nota bem aguda no final.",
      "As pérolas piscaram juntas. Era a nota certa! Os peixes pediram bis, e @ cantou com Tuca até o pôr do sol. Até hoje as ondas repetem o dueto na areia.",
    ],
  },
  {
    choices: ["Brincar de miar", "Bater um ritmo"],
    ending: [
      "@ bateu palmas bem devagar. O leãozinho acompanhou com a ponta da cauda. A girafa entrou com os cascos. Tum, tum, pá! Tum, tum, pá!",
      "A batida subiu das patas até a garganta do leãozinho. Roooar! Ele olhou para @ e sorriu. No show, a savana inteira bateu palmas no ritmo do novo rugido.",
    ],
  },
  {
    choices: ["Fazer uma rede", "Levar um lanche"],
    ending: [
      "Um gatinho tremia na árvore. @ tirou um biscoito de peixe do bolso e fez uma trilha pelo galho. Pipoca ficou bem quietinho na outra ponta.",
      "De migalha em migalha, o gato chegou às costas de Pipoca e desceu voando. No chão, @ dividiu o resto do lanche. Era o primeiro piquenique aéreo da cidade!",
    ],
  },
  {
    choices: ["Respirar devagar", "Contar carneirinhos"],
    ending: [
      "A Lua abraçou o coelho de pelúcia de @. “Agora conte os carneirinhos.” Mas onde eles estavam? @ apontou para as nuvens redondas e fofas.",
      "Uma nuvem pulou a chaminé. Duas… três… Na quarta, a Lua adormeceu. E @ sonhou com um campo macio onde até as estrelas usavam pijama.",
    ],
  },
  {
    choices: ["Pedir uma escada", "Chamar as fadas"],
    ending: [
      "@ soprou um dente-de-leão. Cada sementinha virou uma fada! Juntas elas teceram um tapete de folhas e levaram os dois até a porta da biblioteca.",
      "A raposa girou a chave. As fadas escolheram um livro e @ leu em voz alta na varanda. Lá embaixo, a floresta inteira parou para escutar.",
    ],
  },
];

export const sampleBook = {
  story: [
    "Toda vez que @ abria seu livro, uma nuvem escapava das páginas. Naquela noite, veio também um dragão chamado Pingo.",
    "“Tem uma estrela chorando lá em cima!” @ subiu nas costas de Pingo. No alto, encontrou uma luzinha tremendo de frio. “Eu caí do céu e esqueci como voltar.”",
    "Os dois voaram até a torre mais alta do reino. “Eu tenho um pouco de medo”, confessou a estrela. “Pode levar minha coragem emprestada”, disse @.",
    "Um, dois, três e… lá foi ela! A estrela desenhou uma curva dourada no céu. Até hoje, quando abre o livro, @ encontra um pouquinho de luz entre as páginas.",
  ],
};

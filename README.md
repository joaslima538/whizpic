# WhizPic

Protótipo de livros infantis personalizados com landing, plataforma desktop e app web instalável para celular.

## Executar

Na raiz deste repositório, rode `python3 -m http.server 4173` e abra `http://localhost:4173`.

Clique em **Criar meu livro** e faça o cadastro local ou use **Experimentar demonstração**. No estúdio, escolha uma história da coleção ou crie do zero. Adicione personagem, foto opcional e dedicatória. Abra a prévia, arraste ou use as setas para folhear, revise, aprove e simule o pedido impresso. Rascunhos, livros e pedidos aparecem na estante e no acompanhamento.

A instalação do app pode ser acionada em **Perfil → Instalar app** ou pelo menu do navegador. O service worker funciona em localhost ou HTTPS e permite abrir o app offline após a primeira carga.

Perfis e livros são locais ao navegador. A foto aparece como retrato na prévia. A conversa, a composição narrativa, os pedidos e as etapas de entrega são simulações do protótipo.


## Publicar no Render

No painel do Render, escolha **New → Blueprint** e conecte o repositório GitHub. Selecione a branch que contém o protótipo e o arquivo `render.yaml`. O Blueprint cria um Static Site e publica apenas os arquivos usados pelo navegador no diretório `dist`.

Se preferir criar o Static Site manualmente, use o `buildCommand` de `render.yaml` e defina o **Publish Directory** como `dist`. O protótipo funciona sem variáveis de ambiente.

## Piloto Crie do Zero com IA

O piloto fica em `/assets/piloto/` e é acessível pelo botão **Começar do zero** no site ou no estúdio. Com o motor conectado, aceita um briefing inédito, com um clique cria e revisa o roteiro em português, gera a capa para revisão. Ao aprová-la, o livro abre e o estúdio cria as quatro ou seis páginas em sequência. O roteiro pode ser pré-visualizado e editado antes de ilustrar. Cada imagem pode ser refeita e aprovada separadamente. A saída é uma prévia folheável e um PDF salvo pela caixa de impressão do navegador.

### Executar localmente

Com Node.js 22 ou superior, rode `npm run build`, configure as variáveis no processo e execute `npm start`. O servidor local usa a porta 4260 por padrão.

| Variável | Uso |
| --- | --- |
| `OPENAI_API_KEY` | Chave de um projeto com acesso aos modelos de texto e de imagem. Configurar apenas no servidor. |
| `WHIZPIC_PILOT_CODE` | Código de acesso com pelo menos 12 caracteres, entregue somente a quem pode gerar. |
| `OPENAI_TEXT_MODEL` | Opcional. Padrão `gpt-4.1`. |
| `OPENAI_IMAGE_MODEL` | Opcional. Padrão `gpt-image-1.5`. Use um modelo compatível com os endpoints de imagens GPT Image. |
| `PILOT_HOURLY_LIMIT` | Opcional. Tarefas por hora para toda a instância. Padrão 36. Uma tarefa de roteiro pode fazer até quatro chamadas de texto; cada ilustração faz uma chamada de imagem e uma conferência visual pelo modelo de texto. Quando a conferência sinaliza um desvio crítico, o motor tenta uma única correção, com o custo adicional de uma imagem e outra conferência. |

### Render

O Static Site atual serve a interface e o livro de exemplo. Para habilitar geração, crie um **Web Service** Node na branch `prototipo-render`, com **Build Command** `npm run build` e **Start Command** `npm start`. Adicione as duas variáveis obrigatórias no painel **Environment** do serviço. Use a URL desse Web Service para acessar o piloto, porque a interface e a API rodam na mesma origem. O Blueprint existente permanece como Static Site. Para criar o serviço via Blueprint separado, use a branch `prototipo-render` com **Blueprint Path** `render-pilot.yaml`. O arquivo solicita as mesmas duas variáveis no painel e usa a modalidade gratuita do Render. As chamadas à API de IA podem ter custo próprio.

O rascunho, as fotos e as imagens geradas ficam salvos no navegador. Com autorização, as fotos usadas na geração são enviadas à API. As tarefas e seus resultados ficam temporariamente em memória e podem ser perdidos se a instância reiniciar; o navegador conserva o que já recebeu. Use **Limpar rascunho** em computadores compartilhados. Provedores externos possuem regras próprias de processamento e retenção; valide-as antes de usar fotos reais de clientes. O piloto usa referências em tempo de geração e revisão editorial. O aceite de semelhança e consistência exige avaliação das páginas; não é exibida uma porcentagem de fidelidade.

O livro em criação mostra a capa, escreve o texto da cena e revela a arte conforme fica pronta. A capa usa qualidade de imagem alta e recebe o título diagramado antes da prévia e do PDF. Aventuras vikings têm um figurino obrigatório compartilhado entre capa e miolo.

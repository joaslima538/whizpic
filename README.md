# WhizPic

Estúdio web para criar livros infantis personalizados. O Crie do Zero, a Coleção e a administração usam o mesmo Web Service.

## Executar

Use Node.js 22.12+ ou 24 e npm. Rode `npm ci`, `npm run build` e `npm start`. O servidor escuta em `http://localhost:4260`. Rode `npm test` para validar os fluxos da API e os cálculos da simulação. Para testar a interface, use `npm run test:e2e`. A suíte compila o site, inicia o servidor Node na porta 4173 com catálogo temporário e usa Chromium em `/usr/bin/chromium`, em `CHROMIUM_PATH` ou instalado por `npx playwright install chromium`.

## Página inicial e estúdio

- **Enviar foto** abre a prévia com IA na página inicial. A pessoa escolhe um JPG, PNG ou WebP de até 15 MB, ajusta o enquadramento se quiser e autoriza o envio. O navegador envia um JPEG sem os metadados originais. Cada prévia de Realismo consome uma chamada de imagem em qualidade alta e uma unidade de `PILOT_HOURLY_LIMIT`. A fidelidade de entrada é alta nos modelos compatíveis.
- As prévias ficam na memória e são acessíveis apenas à sessão da tarefa. O navegador pede a exclusão ao terminar ou cancelar. Tarefas de prévia concluídas que restarem no servidor expiram em cinco minutos e a limpeza roda a cada minuto. O histórico administrativo registra o resultado da operação sem fotos. O cliente pode comparar a ilustração com a foto, baixar ou tentar novamente. O processamento do provedor segue as condições de dados da conta da OpenAI.
- A prévia exige `OPENAI_API_KEY` no serviço Node e acesso à edição de imagens. Os testes usam um provedor simulado. Para verificar a qualidade, use uma foto autorizada com boa luz e um único rosto de frente.
- Em [Testar rostos](/#aventuras), escolha Lia, Theo, Clara ou Davi e folheie quatro aventuras. O livro se abre na estante em um cenário próprio. Use as setas, deslize o dedo ou use o teclado para folhear. O botão Livros e a tecla Escape fecham a capa. A leitura respeita a preferência por movimento reduzido. Cada combinação usa uma capa e duas cenas próprias em `public/cast`. Trocar de criança preserva a página aberta e atualiza o texto e as ilustrações. A simulação de pedido recebe o nome, o retrato e a capa escolhidos. Esses personagens fictícios dispensam envio de fotos e chamadas de IA.
- A [comparação](/#realismo) mostra como o Realismo preserva traços naturais em uma cena ilustrada. O botão **Ver de perto** amplia o rosto sem consumir uma geração. O [exemplo do Pingo](/#cinema) e a leitura usam ilustrações de exemplo.
- A prévia e os novos projetos usam apenas Realismo. Rascunhos sem arte ou geração em curso passam para Realismo. Para manter a continuidade, projetos já ilustrados ainda podem usar o acabamento anterior.
- Em [Nossas coleções](/#colecoes), as oito capas abrem no leitor animado. Cada personagem de exemplo protagoniza duas aventuras. **Personalizar** permite escolher o nome e a idade, criar uma dedicatória e escolher entre dois finais ilustrados. A foto dessa prévia aparece na dedicatória e as cenas mantêm o personagem de exemplo. Nome, idade, foto da dedicatória e mensagem são processados no navegador. As prévias salvas ficam no IndexedDB do mesmo perfil. Não consomem créditos de IA.
- Em [Personalizar a capa](/#presente), o nome muda a capa e o texto do exemplo do Pingo. A mesma simulação de pedido pode ser aberta na leitura de qualquer prévia rápida, inclusive as salvas, ou a partir de uma prévia de Realismo. O vídeo em `/simulacao.mp4` apresenta a história da Clara.
- O checkout abre uma página inteira na rota `#checkout` e simula Pix, cartão de crédito e boleto. A prévia permanece em memória até o retorno. O histórico do navegador não recebe dados da criança. Não cria pedido, não cobra, não pede endereço ou dados de pagamento e não modifica o livro salvo. Os valores ilustrativos ficam em `src/order.js` em centavos. A capa dura custa R$ 119 por exemplar (1 a 3). O frete padrão está incluído e o expresso adiciona R$ 19,90 por pedido.
- Depois da primeira visita e da instalação do service worker, o navegador pode repetir a simulação offline. Em erros 502, 503 ou 504 tenta recuperar o site do cache. O catálogo do Estúdio e a geração de imagens continuam dependendo da API.
- A seção **Estúdio com IA** exibe originais ativos de `/api/collections`. O painel controla esses títulos, independentemente das prévias rápidas. A biblioteca local oferece um link para a estante do estúdio.
- O build do serviço Node transforma `landing.html` no índice de produção e preserva o estúdio e as rotas `#/` existentes. A página e o estúdio carregam seus estilos separadamente. O `index.html` da raiz continua disponível para o site estático legado.

| Variável | Uso |
| --- | --- |
| `OPENAI_API_KEY` | Chave configurada apenas no servidor. A família entra no estúdio sem chave. |
| `WHIZPIC_ADMIN_CODE` | Código administrativo com pelo menos 12 caracteres. Na ausência dele, o servidor aceita o código legado `WHIZPIC_PILOT_CODE`. |
| `WHIZPIC_DATA_DIR` | Diretório do catálogo e dos PDFs. Padrão local `data`. No Render, aponte para um volume persistente. |
| `OPENAI_TEXT_MODEL` | Opcional. Padrão `gpt-4.1`. Para adaptar PDFs, mantenha um modelo que aceite arquivos PDF na Responses API. |
| `OPENAI_IMAGE_MODEL` | Opcional. Padrão `gpt-image-1.5`. |
| `PILOT_HOURLY_LIMIT` | Limite global de tarefas por hora. Padrão 36. Clientes do piloto compartilham essa cota. |

## Usar o estúdio

- **Crie do Zero**. Informe personagem, idade e enredo. Revise o roteiro e aprove a capa. O estúdio produz as páginas em sequência, permite refazer cenas e exporta o livro em PDF.
- **Coleção WhizPic**. Escolha um livro ativo. O servidor envia o PDF como referência para adaptar o enredo ao elenco personalizado. O piloto condensa a história em quatro ou seis páginas.
- **Administração**. Entre com o código administrativo. Importe um PDF legível de até 5 MB e publique na hora ou deixe oculto. Use o piloto do admin para criar um original e **Salvar na coleção**. Livros criados pelo piloto entram ocultos até a publicação.
- **Realismo**. A geração usa as fotos autorizadas como referência dos traços do rosto. O texto da página define expressão, ação e cenário. O motor faz uma conferência editorial e pode tentar uma correção de imagem. A qualidade e a semelhança são avaliadas no livro gerado.

Perfis e rascunhos ficam no navegador. Fotos são opcionais e, quando usadas, seguem à OpenAI com a confirmação de autorização. Catálogo e PDFs publicados ficam no servidor. Tarefas de IA são temporárias.

## Render

Use o Web Service Node na branch `prototipo-render`, com `npm run build` e `npm start`. O arquivo `render-pilot.yaml` configura o serviço do piloto. Use o endereço desse Web Service para o estúdio integrado, inclusive `/#/admin`. O Static Site é uma publicação legada da interface e não executa as APIs.

O plano gratuito do Render tem disco efêmero. Para preservar uploads ao reiniciar ou publicar uma nova versão, monte um volume persistente e configure `WHIZPIC_DATA_DIR` para o caminho desse volume.

O painel administrativo registra sessões do estúdio e resultados das tarefas de IA com gráficos de 7 e 30 dias. A lista de acessos mostra o nome informado pelo perfil local e um identificador da sessão. Esses registros começam após a instalação da versão do painel e usam o mesmo diretório do catálogo.

# WhizPic

Estúdio web para criar livros infantis personalizados. O Crie do Zero, a Coleção e a administração usam o mesmo Web Service.

## Executar

Use Node.js 22.13+ ou 24 e npm. Rode `npm ci`, `npm run build` e `npm start`. O servidor escuta em `http://localhost:4260`. Rode `npm test` para validar os fluxos da API e os cálculos da simulação. Para testar a interface, use `npm run test:e2e`. A suíte compila o site, inicia o servidor Node na porta 4173 com catálogo temporário e usa Chromium em `/usr/bin/chromium`, em `CHROMIUM_PATH` ou instalado por `npx playwright install chromium`.

## Página inicial e estúdio

- [Criar meu livro](/#criar) abre a criação diretamente na landing, sem cadastro ou estúdio. **Enviar foto** abre o mesmo fluxo a partir de uma foto. O navegador prepara o JPEG e envia os dados somente após consentimento. Use uma foto autorizada, frontal e nítida por personagem. A criança principal deve ter entre 2 e 10 anos.
- A Coleção oferece os oito títulos da estante, o dragão Pingo, A Concha das Estrelas e as edições do painel. As amostras rápidas com nome e idade são independentes dos 12 textos fixos de cada obra do piloto. Em Crie do Zero, a família descreve uma ideia ou conversa com a Whiz. Pode incluir até quatro personagens, cada um com foto obrigatória e gênero opcional. A família pode incluir um segundo ângulo de cada rosto. O serviço cria um retrato por pessoa. A família compara cada retrato com a foto e confirma cada versão antes da capa. É possível refazer cada retrato uma vez na mesma prévia. A aprovação da capa libera as duas primeiras páginas. Cada cena usa as fotos originais, os retratos aprovados e a capa sem título. A revisão visual tenta corrigir uma divergência crítica. Se o alerta persistir ou não houver revisão, a prévia pausa para nova tentativa.
- O serviço precisa de `OPENAI_API_KEY` com acesso a texto, visão e edição de imagens. Cada prévia completa consome no mínimo quatro unidades da cota global de tarefas com um personagem e sete com quatro. Análise, revisão e correções podem gerar chamadas adicionais faturáveis. As suítes automatizadas usam respostas controladas e não medem semelhança ou custo real.
- A prévia de livro registra a autorização do responsável e guarda cada etapa na estante privada. Em **Meus livros**, abra o item para aprovar os retratos, a capa e continuar nas duas páginas. O trabalho aceito continua ao fechar a aba enquanto o servidor estiver ativo.
- Em **Meus livros**, baixe o PDF da prévia, gere uma chave para outro aparelho ou revogue o consentimento apagando um item. As histórias rápidas locais continuam separadas no IndexedDB. O comparador de Realismo oferece um estudo de retrato avulso com **Testar com minha foto**.
- Em [Testar rostos](/#aventuras), escolha Lia, Theo, Clara ou Davi e folheie quatro aventuras. O livro se abre na estante em um cenário próprio. Use as setas, deslize o dedo ou use o teclado para folhear. O botão Livros e a tecla Escape fecham a capa. A leitura respeita a preferência por movimento reduzido. Cada combinação usa uma capa e duas cenas próprias em `public/cast`. Trocar de criança preserva a página aberta e atualiza o texto e as ilustrações. A simulação de pedido recebe o nome, o retrato e a capa escolhidos. Esses personagens fictícios dispensam envio de fotos e chamadas de IA.
- A [comparação](/#realismo) mostra como o Realismo preserva traços naturais em uma cena ilustrada. O botão **Ver de perto** amplia o rosto sem consumir uma geração. O [exemplo do Pingo](/#cinema) e a leitura usam ilustrações de exemplo.
- A prévia e os novos projetos usam apenas Realismo. Rascunhos sem arte ou geração em curso passam para Realismo. Para manter a continuidade, projetos já ilustrados ainda podem usar o acabamento anterior.
- Em [Nossas coleções](/#colecoes), as oito capas abrem no leitor animado. Cada personagem de exemplo protagoniza duas aventuras. **Personalizar** permite escolher o nome e a idade, criar uma dedicatória e escolher entre dois finais ilustrados. A foto dessa prévia aparece na dedicatória e as cenas mantêm o personagem de exemplo. Nome, idade, foto da dedicatória e mensagem são processados no navegador. As prévias salvas ficam no IndexedDB do mesmo perfil. Não consomem créditos de IA.
- Em [Personalizar a capa](/#presente), o nome muda a capa e o texto do exemplo do Pingo. A mesma simulação de pedido pode ser aberta na leitura de qualquer prévia rápida, inclusive as salvas, ou a partir de uma prévia de Realismo. O vídeo em `/simulacao.mp4` apresenta a história da Clara.
- Nos exemplos rápidos, o checkout abre uma página inteira na rota `#checkout` e simula Pix, cartão de crédito e boleto. A prévia permanece em memória até o retorno. O histórico do navegador não recebe dados da criança. Não cria pedido, não cobra, não pede endereço ou dados de pagamento e não modifica o livro salvo. Os valores ilustrativos ficam em `src/order.js` em centavos. A capa dura custa R$ 119 por exemplar (1 a 3). O frete padrão está incluído e o expresso adiciona R$ 19,90 por pedido.
- Depois da primeira visita e da instalação do service worker, o navegador pode repetir a simulação offline. Em erros 502, 503 ou 504 tenta recuperar o site do cache. O catálogo do Estúdio e a geração de imagens continuam dependendo da API.
- A seção **Crie do seu jeito** exibe originais ativos de `/api/collections`. O painel controla esses títulos, independentemente das prévias rápidas. A biblioteca local oferece um link para a estante do estúdio.
- O build do serviço Node transforma `landing.html` no índice de produção e preserva o estúdio e as rotas `#/` existentes. A página e o estúdio carregam seus estilos separadamente. O `index.html` da raiz continua disponível para o site estático legado.

| Variável | Uso |
| --- | --- |
| `OPENAI_API_KEY` | Chave configurada apenas no servidor. A família entra no estúdio sem chave. |
| `WHIZPIC_ADMIN_CODE` | Código administrativo com pelo menos 12 caracteres. Na ausência dele, o servidor aceita o código legado `WHIZPIC_PILOT_CODE`. |
| `DATABASE_URL` | Conexão privada ao PostgreSQL da aplicação. Sem essa variável, o piloto usa SQLite no diretório de dados. |
| `WHIZPIC_DATA_KEY` | Segredo com 64 dígitos hexadecimais, obrigatório com PostgreSQL. Preserve a chave ao atualizar o serviço e ao restaurar uma cópia. |
| `WHIZPIC_BACKUP_DIR` | Caminho privado persistente e independente, separado do diretório de dados. Sem destino configurado as cópias automáticas ficam desligadas. |
| `WHIZPIC_DATA_DIR` | Diretório do catálogo e dos PDFs. Padrão local `data`. No Render, aponte para um volume persistente. |
| `WHIZPIC_ADMIN_ACCOUNTS` | Contas individuais com segundo fator. Quando configuradas, desativam o login compartilhado. |
| `WHIZPIC_COMPARE_MODEL` | Modelo de texto alternativo com visão e saídas estruturadas. Padrão `gpt-4.1-mini` ou `gpt-4.1` se o primeiro já for o principal. |
| `OPENAI_TEXT_MODEL` | Opcional. Padrão `gpt-4.1`. Para adaptar PDFs, mantenha um modelo que aceite arquivos PDF na Responses API. |
| `OPENAI_IMAGE_MODEL` | Opcional. Padrão `gpt-image-1.5`. |
| `PILOT_HOURLY_LIMIT` | Limite global de tarefas por hora. Padrão 36. Clientes do piloto compartilham essa cota. |

## E5 · Como testar uma compra

1. Abra [Teste com Lia](/#teste-checkout) e clique em **Testar checkout com Lia**. Use apenas dados fictícios. Este exemplo usa imagens da galeria, dispensa IA e fica na estante por até 24 horas. Uma nova visita retoma a tentativa pendente. Uma compra aprovada permite iniciar outro exemplo, até três por estante. O exemplo não reserva cupons, não chama o Asaas e não envia avisos externos.
2. Experimente duas capas comuns, frete expresso para 01001-000 e o cupom de teste **MAGIA10**. A conta inicial dá R$ 179,80 em livros, menos R$ 17,98 de desconto, mais R$ 28,90 de frete, total de R$ 190,72. O PDF é uma unidade sem frete. A capa dura usa o preço congelado da edição quando houver. Para impressos, o frete usa zonas fictícias por CEP e quantidade. A previsão inclui produção e pula fins de semana, sem calendário de feriados. O ViaCEP recebe apenas o CEP consultado. Em caso de falha, complete o endereço à mão.
3. Selecione Pix, cartão parcelado ou boleto. Leia os termos e a política provisórios e aceite ambos. Clique em **Gerar pedido de teste**. No exemplo da Lia escolha aprovação, recusa ou vencimento. O QR e os códigos locais são fictícios. O livro aprovado fica em **Meus livros** com 12 páginas e PDF.
4. Para testar com material autorizado, use [Criar](/#criar), aprove os retratos e a capa, gere as duas cenas e clique em **Escolher formato e comprar**. Use **Preencher comprador de teste**. Guarde o código. Em modo local, somente o administrador pode clicar em **Confirmar teste** em [Produção](/#/admin/production) para esses pedidos. Isso consome créditos quando a IA está configurada. Acompanhe o resultado na estante. O atalho manual da E4 continua disponível para provas sem pedido.
5. Em [Configurações](/#/admin/settings), o administrador pode ajustar os preços, parcelamento, cupons, prazo do lembrete e textos. Há histórico das 12 configurações anteriores. A cotação é refeita no servidor antes da emissão. Um pedido pendente reserva o cupom. A confirmação libera uma única produção por livro. Em **Produção → Uso e consentimento** confira o resumo, os aceites, os eventos e os avisos. O pedido pertence ao registro privado do livro e acompanha sua exclusão e retenção. Use armazenamento persistente e chave estável antes de homologar com dados de clientes.

### Integrações opcionais da E5

O padrão é simulação local. Este código não possui endpoint bancário de produção. Para homologação externa, configure as três variáveis de servidor em um ambiente de teste separado. A configuração parcial bloqueia a emissão. Use credenciais de teste da conta aprovada.

| Variável | Uso |
| --- | --- |
| `ASAAS_SANDBOX_KEY` | Chave restrita ao sandbox do Asaas |
| `ASAAS_WEBHOOK_TOKEN` | Segredo aleatório com pelo menos 24 caracteres, igual ao do webhook |
| `WHIZPIC_PUBLIC_ORIGIN` | Origem pública HTTPS sem barra final |
| `WHIZPIC_TEST_NOTIFY_URL` e `WHIZPIC_TEST_NOTIFY_TOKEN` | Destino HTTPS de homologação e token do receptor de avisos, opcionais |

Cadastre o webhook de eventos de cobranças em `POST /api/asaas/events` com o cabeçalho `asaas-access-token`. O servidor consulta o sandbox, confere vínculo, método, soma e situação. A página de retorno nunca libera um livro. Para cartão, o preenchimento ocorre no checkout hospedado pelo Asaas. Não envie número de cartão ou código de segurança ao WhizPic. Em caso de resposta perdida, o reconciliador pesquisa pela referência antes de expirar a tentativa. Pagamentos sem confirmação permanecem bloqueados.

Sem receptor, os avisos ficam registrados como simulações. O receptor de homologação deve aceitar POST JSON com `channel`, `kind`, `to`, `text`, `order` e `environment=test`, validar Bearer, deduplicar pela chave `Idempotency-Key` e responder 2xx. Use somente destinatários de teste. O agendador tenta até cinco vezes por canal, envia lembrete apenas mediante opção expressa e o cancela após confirmação. Não há canal público de atendimento configurado.

Rode `npm test` e `npm run test:e2e -- --timeout=85000`. A suíte simula IA, resposta do ViaCEP, Asaas e receptor de avisos. Para homologação externa ainda é preciso exercitar emissão, vencimento, recusa, baixa e parcelamento na conta autorizada, conferir os eventos e comprovar a chegada dos avisos. Preços, fretes, condições e documentos comerciais definitivos dependem de aprovação.

## E4 · Catálogo e livro completo em homologação

1. Em [Coleção WhizPic](/#/admin/collections), abra o Estúdio da Coleção. Selecione uma obra ou crie uma nova. PDFs importados por si só ficam disponíveis para leitura. Para personalização, aprove um texto de 12 páginas, a capa e 12 artes sem letras. Cada vaga exige um nome de exemplo fictício e um marcador como `{1}` em todas as páginas. A ordem nas imagens é da esquerda para a direita. Use **Abrir edição** para editar uma obra já publicada. Confira a versão e o preço antes de publicar. Edições e arquivos originais ficam preservados no diretório privado. Os exemplares iniciados recebem uma cópia da edição.
2. Em [Criar meu livro](/#criar), preencha cada vaga com foto autorizada e escreva a dedicatória. Aprove os retratos e depois a capa. Salve o código da prévia. Oito aventuras da estante, o dragão, a concha, Farol e Natal são edições-piloto. Só há referência de composição nas cenas que já tinham arte. Nas demais, a IA usa a direção da cena e a capa. As artes novas e os textos-piloto precisam de validação editorial.
3. Em [Produção](/#/admin/production), localize o código e use **Gerar 12 páginas em teste** com perfil administrador. Essa liberação é manual e consome chamadas reais se houver provedor. O checkout simulado não libera produção. Um livro usa dez tarefas adicionais a partir da prévia, mais eventuais novas tentativas. A fila salva cada página e retoma da primeira pendente. Prévia antiga de quatro páginas requer uma nova criação.
4. Em **Meus livros**, reabra o livro para comparar a capa e cada cena com as fotos e, quando houver, a composição de referência. Confira o rosto, os olhos, o cabelo e a pele de cada personagem. A fila mostra contagens por personagem. A meta de 11 em 12 precisa de avaliação humana da contratante. A revisão automática verifica divergências editoriais e não comprova identidade ou aprovação. O relatório administrativo inclui os critérios por cena, sem enviar as fotos.
5. Os PDFs privados têm capa, guarda, dedicatória, 12 cenas com texto no rodapé e contracapa. A prova de impressão usa corte provisório de 210 mm por 210 mm com 3 mm de sangria, sujeito à validação da gráfica. O serviço não envia os arquivos à gráfica.
6. A direção narrativa inicial tem versão `piloto-E4.1`. Configure `WHIZPIC_EDITORIAL_CHARTER` e `WHIZPIC_EDITORIAL_VERSION` no servidor para usar a carta oficial com identificação da revisão. Não insira dados da família nessas variáveis.

## Usar o estúdio legado

- **Crie do Zero**. Informe personagem, idade e enredo. Revise o roteiro e aprove a capa. O estúdio produz as páginas em sequência, permite refazer cenas e exporta o livro em PDF.
- **Coleção WhizPic**. Escolha um livro ativo. O servidor envia o PDF como referência para adaptar o enredo ao elenco personalizado. O piloto condensa a história em quatro ou seis páginas.
- **Administração**. Entre com o código administrativo. Importe um PDF legível de até 5 MB e publique na hora ou deixe oculto. Use o piloto do admin para criar um original e **Salvar na coleção**. Livros criados pelo piloto entram ocultos até a publicação.
- **Realismo**. A geração usa as fotos autorizadas como referência dos traços do rosto. O texto da página define expressão, ação e cenário. O motor faz uma conferência editorial e pode tentar uma correção de imagem. A qualidade e a semelhança são avaliadas no livro gerado.

Perfis e rascunhos do estúdio legado continuam no navegador. O estúdio e o retrato avulso usam tarefas temporárias. Fotos autorizadas seguem à OpenAI. Os livros de família e as provas administrativas usam a fila descrita abaixo.

## Render

Use o Web Service Node na branch `prototipo-render`, com `npm run build` e `npm start`. O arquivo `render-pilot.yaml` configura o serviço do piloto. Use o endereço desse Web Service para o estúdio integrado, inclusive `/#/admin`. O Static Site é uma publicação legada da interface e não executa as APIs.

O plano gratuito do Render tem disco efêmero. Para preservar uploads ao reiniciar ou publicar uma nova versão, monte um volume persistente e configure `WHIZPIC_DATA_DIR` para o caminho desse volume.

O painel administrativo registra sessões do estúdio e resultados das tarefas de IA com gráficos de 7 e 30 dias. A lista de acessos mostra o nome informado pelo perfil local e um identificador da sessão. Esses registros começam após a instalação da versão do painel e usam o mesmo diretório do catálogo.
## E3 · Criação e retomada pela landing

- Em `/#criar`, a Coleção usa um protagonista. Os contos curtos têm leitura integral e os originais publicados têm PDF. A prova A Concha das Estrelas é uma história interna de teste. Na importação pelo painel, informe a capa e a sinopse. Registros antigos sem esses campos continuam disponíveis.
- Em **Crie do Zero → Conversar com a Whiz**, a entrevista por texto organiza lugar, missão, obstáculo e detalhe familiar. A família pode usar sugestões ou escrever, voltar e editar o relato. A conversa é guiada por perguntas locais. As respostas só seguem ao servidor após autorização, fotos, nomes e contato válidos.
- O rascunho fica na estante privada e tem um identificador associado ao e-mail dentro daquela estante. Para transferir o acesso use **Meus livros → Acessar em outro aparelho**. Por segurança, digitar o mesmo e-mail em um navegador vazio não abre as fotos de outra pessoa. Não há verificação de e-mail ou envio de mensagens. O canal público de atendimento por WhatsApp fica para outra etapa.
- Cada aprovação de rosto é salva por versão. Ao refazer um retrato, confirme a versão nova. **Trocar foto desta prévia** substitui o conteúdo sob o mesmo identificador quando uma nova geração é aceita. Refaça as aprovações antes de prosseguir. Alterações simultâneas desatualizadas são recusadas.
- Em **Administração → Produção**, configure de 1 a 10 gerações por prévia. O padrão do piloto é 3. A primeira geração, cada troca reenviada e cada pedido de refazer um retrato consomem uma unidade. Salvar rascunho, retomar, aprovar capa, gerar as duas páginas e repetir automaticamente uma etapa não consomem esse saldo. A cota horária do motor é separada. Iniciar outro livro cria outra prévia.
- O checkout das prévias personalizadas segue a E5. A cobrança real permanece desativada. Nos testes automatizados, as imagens das personagens são exemplos e o motor é simulado. Confirme semelhança, nomes e custo em homologação com material autorizado.

## E2 · Dados, fila e segurança

### Ativação no Render

1. Use uma instância com Node 24, HTTPS e acesso privado ao PostgreSQL. Configure `DATABASE_URL` e guarde `WHIZPIC_DATA_KEY` no cofre de segredos. Para uma instalação nova, gere uma vez com `openssl rand -hex 32`. Sem conexão externa ou chave configurada, o piloto cria `data/.vault-key` junto ao SQLite. Guarde a chave separadamente antes de migrar ou ativar backups. Trocar o segredo sem migração impede a leitura dos dados antigos.
2. Monte um volume privado em `WHIZPIC_DATA_DIR` para catálogo, arquivos de operação e provas de 12 páginas, mesmo com PostgreSQL. Configure outro destino protegido para `WHIZPIC_BACKUP_DIR`. Mantenha ambos fora de `dist`. Declarar o caminho no Render por si só não cria um volume. No plano gratuito, use apenas dados fictícios. A suspensão do serviço interrompe o processamento e o agendamento.
3. Configure contas individuais com segundo fator em `WHIZPIC_ADMIN_ACCOUNTS` e informe o campo `role`. Atendimento (`support`) vê o andamento. Produção (`production`) pode registrar entregas comprovadas. Administração (`admin`, padrão de compatibilidade) também configura prazos, custos e relatórios. Em `/#/admin/production`, confira banco, destino das cópias e data da última cópia.
4. Antes da abertura comercial, publique as versões aprovadas de `/termos` e `/privacidade`, mantenha as versões anteriores acessíveis e atualize a versão de consentimento no formulário e no servidor. Os textos do piloto são provisórios.

### Operação e testes

- A sessão de família e a chave privada duram 30 dias. O e-mail e o WhatsApp são declarados, sem verificação de identidade. A chave dá acesso a toda a estante, inclusive fotos. Gerar outra invalida a anterior para novas entradas. Sair encerra o acesso naquele aparelho. Cada link assinado expira em cinco minutos e exige a sessão que o solicitou.
- Uma prévia expira 30 dias após a criação. Registre uma entrega somente com comprovante. Isso mantém o livro e inicia a contagem para remoção dos originais e dados de geração, por padrão 90 dias. A rotina roda ao iniciar e de hora em hora. Alterar o prazo afeta entregas anteriores. A exclusão pelo titular remove o conteúdo ativo e marca as cópias para impedir sua recuperação. Arquivos baixados e retenção do provedor precisam de controle independente.
- O processo grava cada retrato e página. A reserva SQL expira em 60 segundos se o processo cair. Falhas transitórias têm até três tentativas. Uma resposta perdida pode gerar custo e exige conferência. Uma queda entre a cobrança do provedor e a gravação ainda pode repetir a chamada em curso. Confira os identificadores e a fatura antes de registrar o custo. A cota horária é por processo.
- Valide a criação em `/#criar`, feche a aba após aprovar a capa e retorne por **Meus livros**. Baixe o PDF em outro navegador com a chave, apague o item e confira a perda de acesso nos dois aparelhos. Para testes automatizados use `npm test`, `npm run test:e2e -- --timeout=85000` e `node --test server/e2.test.mjs` com `WHIZPIC_TEST_DATABASE` apontando para um PostgreSQL isolado com permissão para criar e remover esquemas de teste.

### Cópia e restauração

O servidor verifica a cópia diária ao iniciar e a cada hora. Mantém a cópia do dia UTC e as dos sete dias anteriores. É possível acionar a verificação com `node server/backup.mjs save`. Preserve juntos os arquivos `.wpb` e os marcadores `deleted-*` atualizados. A chave fica fora da cópia.

Para validar uma restauração, use outro banco vazio e outro diretório privado vazio, com a mesma chave. Com o servidor de destino parado, execute `node server/backup.mjs restore /caminho/whizpic-AAAA-MM-DD.wpb`. O utilitário verifica a integridade antes da importação. Se houver falha ao gravar, recomece em outro destino vazio. Faça o primeiro teste sem a chave da OpenAI para evitar chamadas reais, valide as exclusões e reconcilie tarefas pendentes antes de reativar a geração. A migração do SQLite para PostgreSQL usa o mesmo procedimento, com a origem parada e cópia atualizada em destino separado.


## Marco 2 · prova de conceito privada

Acesse **Administração → Prova de conceito** em `/#/admin/proofs`. O comparador público permanece em Realismo. Apenas a prova privada permite comparar ilustração digital com Realismo em 12 páginas. Os livros de demonstração publicados não são substituídos.

### E0 · Preparação e decisões

Abra **Preparação e decisões**. Confira o catálogo do servidor com os originais oficiais e a estante pública separadamente. Registre os códigos dos comprovantes de titularidade, aprovações, autorizações e os dois dias de início. Os prazos exibidos usam dias corridos e não aplicam prorrogações. Os códigos em `readiness.json` são mantidos até remoção manual. Para retirar um registro, apague o conteúdo do campo e salve. Não inclua links, arquivos, nomes, credenciais ou dados de crianças. Exporte o controle e guarde em local restrito.

- Confira com a titular GitHub, Render, domínio, dados, pagamento, e-mail e WhatsApp. Registre responsável, conta individual, permissão mínima, cofre, segundo fator, recuperação e última conferência no inventário privado.
- Configure `WHIZPIC_ADMIN_ACCOUNTS` como segredo no Render. Use uma lista JSON de objetos com os campos `user` (identificador de 2 a 48 caracteres, letras minúsculas, números, ponto, hífen ou sublinhado), `code` (código individual aleatório de 16 a 128 caracteres) e `secret` (semente TOTP aleatória de 20 bytes, 32 caracteres Base32 maiúsculos sem padding). Use valores exclusivos e distribua por canais seguros separados. O autenticador usa seis dígitos, 30 segundos e SHA-1. Uma configuração inválida bloqueia o painel. A proteção contra reutilização de código vale no processo atual. Reinicie ao revogar uma conta. Os testes locais não confirmam a ativação em produção.
- A contratante deve validar as finalidades, bases legais, operadores e transferências, inclusive o tratamento das imagens pelo provedor. Guarde a autorização por pessoa e a instrução de tratamento antes de gerar. Atenda a pedidos de retirada com exclusão da prova e conferência dos demais locais de retenção. Em incidente, restrinja o acesso, preserve evidências mínimas em canal protegido, informe a contratante em até 24 horas e documente a contenção e as medidas posteriores.
- Confira a edição, as artes, o guia de marca, a carta editorial e a redação com a contratante. Registre a aprovação escrita antes do lançamento. O piloto usa conteúdo de teste.

### Configuração e proteção

- Sem contas individuais, configure para o piloto `WHIZPIC_ADMIN_CODE` com pelo menos 12 caracteres e diferente de `WHIZPIC_PILOT_CODE`. O código legado isolado não libera provas privadas. Use `OPENAI_API_KEY` no servidor para gerar arte e texto.
- Use uma única instância do piloto, acesso restrito, HTTPS e diretório privado persistente em `WHIZPIC_DATA_DIR`, fora de `dist`. O disco gratuito do Render pode se perder ao reiniciar. O servidor renova as sessões após reinícios.
- Use somente imagens autorizadas, em conformidade com os termos de tratamento da contratante e do provedor. Administradores autenticados compartilham as amostras. O consentimento declarado e a data ficam no registro da prova. Mantenha a autorização original em local protegido.
- Novas provas usam arquivos cifrados. Arquivos antigos continuam legíveis no formato anterior até substituição ou exclusão. O acesso expira em 7 dias. O piloto limpa as provas expiradas na inicialização, na consulta e a cada hora em funcionamento. Downloads e dados do provedor têm controles independentes. Mantenha o PDF, a fatura e o relatório em ambiente privado.

### Roteiro de validação

1. Comece pelo Realismo. Reserve os números 1, 2 e 3 para três crianças diferentes. Repita cada número nos dois produtos e nos dois estilos para uma matriz de 12 amostras. Essa matriz é uma proposta de teste interna. A contagem não detecta crianças repetidas.
2. Na Coleção, a história interna **A Concha das Estrelas** mantém o texto fixo e substitui o nome. É uma obra de teste, sujeita à validação editorial da contratante. Em Crie do Zero, use uma ideia com pelo menos 50 caracteres e um segundo personagem personalizado. Ao comparar estilos, use as mesmas fotos e o mesmo relato. O texto do Crie do Zero pode variar entre execuções.
3. Autorize uma foto frontal e, se possível, outra em três quartos de cada pessoa. Confira as fichas, o roteiro e os nomes. A verificação de qualidade e a revisão de cena são auxiliares. Se a referência estiver inadequada, exclua a prova e envie outra.
4. Gere cada retrato separadamente e registre a aprovação da família. Refazer uma referência exige nova conferência. Depois de gerar a capa, os retratos ficam fixos para a prova. Em Crie do Zero, faça a comparação editorial antes da capa em ao menos uma amostra. O segundo modelo recebe o mesmo pedido. Registre valores, escolha e referência do parecer escrito. A decisão define o roteiro da amostra, sem mudar o modelo global. Gere a capa e peça à família que avalie cada rosto. Marque separadamente olhos, cabelo, pele, reconhecimento e nomes. A aprovação da capa libera o miolo. A primeira página gerada fixa a capa para o restante do livro. As fotos originais têm prioridade em cada chamada. Não há identificação biométrica nem porcentagem automática de semelhança.
5. Gere uma página ou inicie o lote em sequência. O servidor processa o lote mesmo com a aba fechada. Reabra a prova para acompanhar o progresso. O motor pode repetir uma imagem por divergência crítica e a sequência pausa se a revisão falhar ou apontar problema crítico persistente. Observe o limite global por hora. Cada prova completa requer pelo menos 15 tarefas na Coleção ou 16 no Crie do Zero, cada uma com uma ou mais chamadas faturáveis.
6. Abra **Comparar todas as cenas** para visualizar a sequência. Avalie a capa e todas as páginas, inclusive o figurino, a reação e o cenário. Confira os ângulos, o corpo inteiro e a mudança de roupa. O painel exige reconhecimento e nomes em todas as cenas, além de olhos, cabelo e pele simultaneamente fiéis em pelo menos 11 de 12 páginas por pessoa e na capa. Esses controles internos são conservadores. A avaliação da contratante prevalece. Ao refazer uma imagem, a avaliação daquela cena e o fechamento financeiro são invalidados.
7. Exporte o PDF para avaliação privada e o JSON de uso. O relatório registra chamadas, modelos, identificadores de requisição, tentativas e uso informado pelo provedor. O índice -5 representa o roteiro alternativo, -4 o retrato do acompanhante, -3 o retrato principal, -2 a preparação, -1 a capa e 0 a 11 o miolo. Uma chamada sem resposta pode exigir conciliação com o provedor. Some o custo de texto e revisões, de imagens (inclua retratos) e de tentativas extras sem duplicar valores. Quando houver comparação, inclua os dois roteiros. A média no painel considera as provas conciliadas ainda disponíveis, inclusive as reprovadas. Informe os valores em reais e a referência da fatura e da meta escrita. No JSON os custos são em centavos. Não há estimativa automática de preço nem integração com a fatura.
8. Leve o resultado por produto à contratante. Registre à parte a decisão sobre o estilo de lançamento, o custo por produto e o aceite expresso do Marco 2. O indicador interno de prontidão não constitui aceite.

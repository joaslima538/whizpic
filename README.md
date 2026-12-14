# WhizPic

Estúdio web para criar livros infantis personalizados. O Crie do Zero, a Coleção e a administração usam o mesmo Web Service.

## Executar

Use Node.js 22 ou superior. Rode `npm run build` e `npm start`. O servidor escuta em `http://localhost:4260`. Rode `npm test` para validar os fluxos da API.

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

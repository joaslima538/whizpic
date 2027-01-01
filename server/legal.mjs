// Keep past notices in the repository to resolve consent receipts by version.
export const currentVersion = "piloto-2";
const documents = {
  "checkout-e5-1": {
    termos: [
      "Termos da compra de teste",
      [
        "Ambiente de homologação",
        "Use apenas dados fictícios e documentos de teste válidos. O pedido é uma demonstração, sem cobrança de dinheiro, impressão ou entrega. Os preços e prazos são de teste.",
      ],
      [
        "Dados do pedido",
        "O pedido e os aceites ficam vinculados à estante privada do responsável. No sandbox, os dados necessários para emitir a cobrança são enviados ao Asaas. O cartão é preenchido apenas no ambiente do Asaas. A consulta de endereço informa o CEP ao ViaCEP.",
      ],
      [
        "Avisos",
        "A confirmação e um lembrete opcional usam apenas os canais de teste configurados. Você pode desativar o lembrete no checkout. A exclusão do livro remove o pedido local e interrompe os avisos.",
      ],
    ],
    cancelamento: [
      "Política de cancelamento do teste",
      [
        "Antes de confirmar",
        "É possível voltar à prévia sem emitir uma cobrança. Solicitações pendentes não iniciam a criação do livro completo.",
      ],
      [
        "Depois da solicitação",
        "Não existe débito real ou valor a reembolsar no piloto. Para encerrar o teste, apague o livro na estante. Dados já enviados ao sandbox estão sujeitos às regras do provedor.",
      ],
    ],
  },
  "piloto-2": {
    termos: [
      "Termos de uso do piloto",
      [
        "Para quem é a prévia",
        "Um adulto responsável ou autorizado pode criar uma história para a família. Use apenas fotos e informações que tenha autorização para fornecer. Não envie documentos, endereços ou dados sensíveis no relato.",
      ],
      [
        "Criação e revisão",
        "A geração pode levar alguns minutos e variar em semelhança. Confira cada personagem, a capa e os nomes. Antes de começar, saiba que este ambiente de teste pode perder dados ao reiniciar ou publicar uma versão.",
      ],
      [
        "Simulação e cancelamento",
        "O checkout é demonstrativo. Não gera contrato de compra, cobrança, impressão ou entrega. Você pode sair da simulação a qualquer momento. Para interromper uma criação, use Cancelar criação. Para apagar dados já salvos, use Meus livros.",
      ],
      [
        "Acesso",
        "Guarde a chave da estante em local privado. Quem tiver a chave poderá abrir suas prévias, ver dados pessoais e excluir livros. Em aparelho compartilhado, saia da estante ao terminar.",
      ],
    ],
    privacidade: [
      "Privacidade no piloto",
      [
        "Dados e finalidade",
        "Com a autorização do responsável, a WhizPic registra o contato do adulto, a data, a versão deste aviso, o nome, a idade de leitura, o relato, as fotos, os retratos e o livro. Esses dados permitem gerar e recuperar a história e tratar solicitações de exclusão. O contato não é usado para marketing neste piloto.",
      ],
      [
        "Processamento",
        "A hospedagem no Render e a geração com a OpenAI podem envolver processamento fora do Brasil. O serviço de geração recebe fotos e dados da história. O contato preenchido no formulário fica separado. Os fornecedores aplicam suas próprias condições de retenção.",
      ],
      [
        "Prazos",
        "Na criação de livro, a estante privada guarda prévias por até 30 dias. Depois de uma entrega registrada, o prazo padrão para apagar as fotos originais é de 90 dias, ajustável pela equipe. A sessão da estante usa cookie necessário de até 30 dias. O teste avulso de imagem usa armazenamento temporário. Histórias rápidas e simulações locais podem ficar no navegador.",
      ],
      [
        "Seus controles",
        "Em Meus livros, você pode baixar a prévia, revogar a autorização e excluir um livro ou a estante privada. Para corrigir as informações, apague o rascunho e crie outro. Exclua também as cópias locais em cada aparelho. Downloads ficam sob seu controle. Registros operacionais de exclusão, sem fotos, são conservados por até 90 dias. Cópias protegidas seguem o ciclo de descarte e devem respeitar exclusões na restauração.",
      ],
    ],
  },
};
export function legal(path, res) {
  const match = /^\/(termos|privacidade|cancelamento)(?:\/([a-z0-9-]+))?$/.exec(
    path,
  );
  if (!match) return false;
  const version = match[2] || currentVersion;
  const doc = documents[version]?.[match[1]];
  if (!doc) return false;
  const [title, ...sections] = doc;
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  });
  res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · WhizPic</title>
  <style>body{background:#f6f3ff;color:#322850;font:17px/1.6 system-ui;margin:auto;padding:6vw;max-width:720px}main{background:white;border-radius:24px;padding:clamp(18px,4vw,40px)}a{font-weight:bold;color:#5525af}h1,h2{line-height:1.18}h2{font-size:1.24em;margin-top:1.5em}</style>
  <main><a href="/">← WhizPic</a><h1>${title}</h1><small>Versão ${version} · Aviso provisório para testes</small>${sections.map(([t, p]) => `<h2>${t}</h2><p>${p}</p>`).join("")}<a href="/termos">Termos de uso</a> · <a href="/privacidade">Privacidade</a></main></html>`);
  return true;
}

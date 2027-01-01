import { platformAPI } from "./studio.js";

const stamp = (at) => new Date(at).toLocaleString("pt-BR");
const states = {
  draft: "Rascunho",
  done: "Prévia pronta",
  complete: "Livro completo",
  fullPaused: "Produção pausada",
  paused: "Pausada",
  cover: "Conferir capa",
  portraits: "Conferir retrato",
  running: "Na fila",
  failed: "Falha",
};
const money = (cents) =>
  Number.isInteger(cents)
    ? (cents / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      })
    : "A conferir";
const post = (path, body) =>
  platformAPI("admin/" + path, { method: "POST", body: JSON.stringify(body) });
export async function mountQueue(host, role, esc) {
  const admin = role === "admin";
  const panel = document.createElement("div");
  panel.className = "admin-card familyQueue";
  host.append(panel);
  panel.textContent = "Carregando a fila…";
  try {
    const { database, books, events, days, limit, backup, persistentData } =
      await platformAPI("admin/queue");
    const grouped = new Map();
    for (const item of books) {
      const stats = grouped.get(item.account) || {
        calls: 0,
        cost: 0,
        pending: 0,
      };
      stats.calls += item.calls;
      if (item.cents === undefined) stats.pending++;
      else stats.cost += item.cents;
      grouped.set(item.account, stats);
    }
    panel.innerHTML = `<div class="admin-card-head"><h2>Estantes e gerações</h2><button class="btn secondary small" data-update>Atualizar</button></div>
    <p>${database} · ${persistentData ? "Diretório dedicado. Confirme o volume." : "Disco padrão do serviço. Os arquivos podem ser temporários."}</p>
    ${
      admin
        ? `<p>Cópia diária · ${backup?.error ? "Falha ao gravar" : backup?.enabled ? backup.last || "Agendada" : "Destino externo não configurado"}</p>
      <form><label>Apagar fotos originais após a entrega (dias)<input type="number" required min="1" max="365" value="${days}"></label><button class="btn small">Salvar prazo</button></form>
      <form data-generation-limit><label>Gerações por prévia (inclui a primeira)<select name="limit">${Array.from({ length: 10 }, (_, i) => `<option ${i + 1 === limit ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label><button class="btn small">Salvar limite</button></form>
      <details><summary>Consumo por estante · até 100 livros recentes</summary>${Array.from(grouped, ([id, s]) => `<p>${id} · ${s.calls} chamadas · ${money(s.cost)} conferidos · ${s.pending} pendentes</p>`).join("")}</details>
      <details><summary>Últimos registros de auditoria</summary>${events.map((e) => `<p>${stamp(e.at)} · ${esc(e.actor)} · ${esc(e.action)} ${esc(e.subject)}</p>`).join("")}</details>`
        : ""
    }
    <p role="alert"></p>
    ${
      books
        .map(
          (
            b,
          ) => `<div class="proof-row"><strong>${esc(states[b.state] || b.state)} · ${stamp(b.created)}</strong><p>Livro ${b.id} · ${b.pageCount}/12 páginas</p>
      ${b.payment ? `<p>${b.demo ? "Exemplo · " : ""}${b.payment.mode === "local" ? "Simulação" : "Asaas Sandbox"} · ${{ paid: "Confirmado", declined: "Recusado", cancelled: "Cancelado", expired: "Vencido", pending: "Aguardando", checking: "Em conferência", creating: "Iniciando" }[b.payment.status]} · ${{ pdf: "PDF", hard: "Capa dura", soft: "Capa comum" }[b.payment.format]} × ${b.payment.copies} · ${{ credit: "Cartão", pix: "Pix", boleto: "Boleto" }[b.payment.method]} · ${money(b.payment.total)}</p>` : ""}
      ${
        admin && b.notifications
          ? Object.entries(b.notifications)
              .filter(([k]) => /^(reminder|confirmation)-/.test(k))
              .map(
                ([k, v]) =>
                  `<small>${k.startsWith("confirmation") ? "Confirmação" : "Lembrete"} por ${k.endsWith("email") ? "e-mail" : "WhatsApp"} · ${v.simulation ? "simulado" : v.done ? "aceito pelo canal" : "pendente"} </small>`,
              )
              .join("")
          : ""
      }
      ${b.scores ? `<p>Conferência da família · meta de 11/12 por pessoa</p><p>${b.scores.map((s, i) => "P" + (i + 1) + " · " + (s.cover ? "capa conferida" : "conferir capa") + " · " + s.pages + "/12").join("<br>")}</p>` : ""}
      <p>${b.calls} chamadas · ${b.attempts} etapas e tentativas · ${Math.round(b.duration / 1000)} s ${admin ? " · " + money(b.cents) : ""}</p>
      ${b.purged ? "Originais apagados" : b.delivered ? "Entrega registrada em " + stamp(b.delivered) : ""}
      <div class="proof-actions">${admin ? `<button class="btn small secondary" data-action="report" data-id="${b.id}">Uso e consentimento</button><button class="btn small secondary" data-action="cost" data-id="${b.id}">Conferir custo</button>` : ""}
      ${
        admin && ["pending", "creating", "checking"].includes(b.payment?.status)
          ? (b.payment.mode === "local"
              ? [
                  ["paid", "Confirmar teste"],
                  ["declined", "Recusar teste"],
                  ["expired", "Vencer teste"],
                ]
              : [["sync", "Consultar Asaas"]]
            )
              .map(
                ([action, label]) =>
                  `<button class="btn small secondary" data-id="${b.id}" data-ref="${b.payment.ref}" data-action="${action}">${label}</button>`,
              )
              .join("")
          : ""
      }
      ${admin && !b.delivered && b.eligible && ["done", "fullPaused"].includes(b.state) ? `<button class="btn small" data-action="full" data-id="${b.id}">${b.full ? "Retomar livro" : "Gerar 12 páginas em teste"}</button>` : ""}
      ${role !== "support" && !b.demo && !b.delivered && b.state === "complete" ? `<button class="btn small secondary" data-action="delivery" data-id="${b.id}">Registrar entrega comprovada</button>` : ""}</div></div>`,
        )
        .join("") || "<p>Nenhum livro na fila.</p>"
    }`;
    const refresh = () => {
      panel.remove();
      return mountQueue(host, role, esc);
    };
    const fail = (e) => {
      panel.querySelector("[role=alert]").textContent = e.message;
    };
    panel.querySelector("[data-update]").onclick = refresh;
    panel
      .querySelector("[data-generation-limit]")
      ?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await post("preview-limit", {
            limit: Number(e.currentTarget.elements.limit.value),
          });
          refresh();
        } catch (err) {
          fail(err);
        }
      });
    panel.querySelector("form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (
        !confirm(
          "O novo prazo vale também para entregas anteriores e pode apagar fotos imediatamente. Confirmar?",
        )
      )
        return;
      try {
        await post("retention", {
          days: Number(panel.querySelector("input").value),
        });
        refresh();
      } catch (error) {
        fail(error);
      }
    });
    panel.addEventListener("click", async (e) => {
      const { action, id } = e.target.dataset;
      if (!action) return;
      const body = { id, action };
      if (e.target.dataset.ref) {
        if (
          action === "paid" &&
          !confirm(
            "Confirmar o teste? Livros personalizados consomem créditos de IA para as páginas restantes.",
          )
        )
          return;
        e.target.disabled = true;
        try {
          await post("shop", { ...body, ref: e.target.dataset.ref });
          return refresh();
        } catch (err) {
          e.target.disabled = false;
          return fail(err);
        }
      }
      if (
        action === "full" &&
        !confirm(
          "Liberar este livro de teste? As ilustrações restantes consomem créditos de IA. A família não será cobrada.",
        )
      )
        return;
      if (action === "cost") {
        const value = prompt(
          "Valor total da fatura para este livro, em reais, incluindo novas tentativas",
        );
        if (!value) return;
        body.cents = Math.round(Number(value.replace(",", ".")) * 100);
      }
      if (action === "delivery") {
        body.reference = prompt(
          "Somente após a entrega efetiva. Informe a referência interna do comprovante, sem dados pessoais. Isso inicia a contagem para exclusão das fotos.",
        );
        if (!body.reference) return;
      }
      try {
        const result = await post("queue", body);
        if (action !== "report") return refresh();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(result, null, 2)], {
            type: "application/json",
          }),
        );
        a.download = "uso-" + id + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      } catch (error) {
        fail(error);
      }
    });
  } catch (error) {
    panel.textContent = error.message;
  }
}

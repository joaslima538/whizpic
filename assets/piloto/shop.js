import { platformAPI } from "./studio.js";
const reais = (n) => (n / 100).toFixed(2);
const stamp = (at) => new Date(at).toLocaleString("pt-BR");
export async function mountShop(host, esc) {
  const card = document.createElement("section");
  card.className = "admin-card shopSettings";
  host.append(card);
  try {
    const cfg = await platformAPI("admin/shop");
    card.innerHTML = `<h2>Checkout de teste</h2><p>${cfg.ready ? (cfg.mode === "local" ? "Pagamentos simulados" : "Asaas Sandbox") : "Configuração incompleta"} · Frete simulado · ${cfg.relay ? "Canal de teste configurado" : "Avisos simulados"}</p>
 <form><h3>Preços em reais</h3><p>Se uma obra tem preço próprio, ele prevalece na capa dura.</p>
 <div class="shopFields">${[
   ["hard", "Capa dura"],
   ["soft", "Capa comum"],
   ["pdf", "PDF digital"],
 ]
   .map(
     ([id, name]) =>
       `<label>${name}<input name="${id}" type="number" min="5" step="0.01" max="9999.99" value="${reais(cfg.prices[id])}" required></label>`,
   )
   .join("")}
 <label>Máximo de parcelas<input name="max" type="number" min="1" max="12" value="${cfg.maxInstallments}" required></label>
 <label>Horas até o lembrete<input name="hours" type="number" min="1" max="168" value="${cfg.reminderHours}" required></label></div>
 <h3>Cupons</h3><p>Os pedidos pendentes reservam uma utilização até a baixa, recusa ou vencimento.</p><div data-coupons></div>
 <button type="button" class="btn small secondary" data-add>Adicionar cupom</button>
 <h3>Mensagens</h3>
 <label>Pagamento confirmado<textarea name="confirmation" required maxlength="320">${esc(cfg.confirmation)}</textarea></label>
 <label>Lembrete autorizado<textarea name="reminder" required maxlength="320">${esc(cfg.reminder)}</textarea></label>
 <button class="btn">Salvar checkout</button><p role="alert"></p>
 </form><details><summary>Histórico das configurações</summary>${cfg.history.map((h) => `<details><summary>${stamp(h.at)} · ${esc(h.actor)}</summary><pre>${esc(JSON.stringify(h.previous, null, 2))}</pre></details>`).join("") || "Nenhuma alteração."}</details>`;
    const form = card.querySelector("form"),
      notice = form.querySelector("[role=alert]");
    function add(c = {}) {
      const line = document.createElement("div");
      line.className = "shopFields";
      line.innerHTML = `<label>Código<input required maxlength="24" value="${esc(c.code || "")}"></label><label>Desconto (%)<input required type="number" min="1" max="95" value="${c.percent || 10}"></label><label>Validade<input required type="date" value="${c.until || ""}"></label><label>Usos<input type="number" required min="1" max="10000" value="${c.limit || 100}"></label><button type="button" class="text-link">Remover cupom</button>`;
      line.querySelector("button").onclick = () => line.remove();
      form.querySelector("[data-coupons]").append(line);
    }
    cfg.coupons.forEach(add);
    form.querySelector("[data-add]").onclick = () => add();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = form.elements;
      const coupons = [
        ...form.querySelectorAll("[data-coupons] .shopFields"),
      ].map((line) => {
        const [code, percent, until, limit] = line.querySelectorAll("input");
        return {
          code: code.value,
          percent: Number(percent.value),
          until: until.value,
          limit: Number(limit.value),
        };
      });
      const prices = Object.fromEntries(
        ["pdf", "hard", "soft"].map((id) => [
          id,
          Math.round(Number(f[id].value) * 100),
        ]),
      );
      try {
        await platformAPI("admin/shop", {
          method: "POST",
          body: JSON.stringify({
            action: "settings",
            revision: cfg.revision,
            prices,
            coupons,
            reminder: f.reminder.value,
            confirmation: f.confirmation.value,
            maxInstallments: Number(f.max.value),
            reminderHours: Number(f.hours.value),
          }),
        });
        card.remove();
        await mountShop(host, esc);
        host.querySelector(".shopSettings [role=alert]").textContent =
          "Checkout salvo.";
      } catch (e) {
        notice.textContent = e.message;
      }
    };
  } catch (e) {
    card.textContent = e.message;
  }
}

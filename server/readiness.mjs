import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { PilotError } from "./engine.mjs";
import { guideVersion } from "./art-guide.mjs";

const fields = {
  payment: "Pagamento inicial",
  inputs: "Recebimento dos insumos da cláusula 4.3",
  catalog: "Inventário e direitos da coleção conferidos",
  copy: "Redação pública, voz e mensagens aprovadas",
  brand: "Identidade visual e textos aprovados",
  owner: "Titularidade de domínio, repositório, hospedagem e serviços",
  security: "Contas individuais, cofre, permissões e segundo fator",
  data: "Papéis, base legal, transferência e operadores autorizados",
  incident: "Procedimento de incidente em 24 horas e exclusão",
  consents: "Autorizações das três famílias e acompanhantes",
  disk: "Persistência após reinício e restauração verificadas",
  sea: "Guia visual aprovado na Coleção",
  custom: "Guia visual aprovado em outro tema no Crie do Zero",
  style: "Parecer sobre a ilustração digital e o estilo de lançamento",
  target: "Meta de custo por produto acordada por escrito",
  decision: "Parecer expresso da contratante sobre o Marco 2",
};
export function createReadiness(directory) {
  const file = join(directory, "readiness.json");
  let queue = Promise.resolve();
  async function read() {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch (e) {
      if (e.code === "ENOENT") return { revision: 0, records: {} };
      throw e;
    }
  }
  return async (input) => {
    const result = queue.then(async () => {
      let state = await read();
      if (input !== undefined) {
        if (input?.revision !== state.revision)
          throw new PilotError("Atualize a conferência antes de salvar.", 409);
        const records = {};
        for (const key of Object.keys(fields)) {
          const value = input.records?.[key];
          if (value == null || value === "") continue;
          if (
            typeof value !== "string" ||
            !/^[\p{L}\d _./-]{3,80}$/u.test(value.trim()) ||
            /https?:|sk-|@/i.test(value)
          )
            throw new PilotError(
              "Use apenas códigos de referência, sem links nem credenciais.",
            );
          if (
            ["payment", "inputs"].includes(key) &&
            (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
              !Number.isFinite(Date.parse(value)) ||
              new Date(value).toISOString().slice(0, 10) !== value)
          )
            throw new PilotError("Confira as datas de início.");
          records[key] = value.trim();
        }
        state = {
          revision: state.revision + 1,
          updated: Date.now(),
          records,
          guide: guideVersion,
        };
        await mkdir(directory, { recursive: true, mode: 0o700 });
        await writeFile(file + ".tmp", JSON.stringify(state), { mode: 0o600 });
        await rename(file + ".tmp", file);
      }
      const { payment, inputs } = state.records;
      const start =
        payment && inputs
          ? Math.max(Date.parse(payment), Date.parse(inputs))
          : null;
      const dates =
        start === null
          ? []
          : [0, 7, 21, 30].map((d) =>
              new Date(start + d * 86400000).toISOString().slice(0, 10),
            );
      return { ...state, fields, dates };
    });
    queue = result.catch(() => {});
    return result;
  };
}

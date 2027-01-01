import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PilotError } from "./engine.mjs";

import { approvedEdition, pilotEdition, editionPlan } from "./editions.mjs";
import { fillNames } from "../src/volumes.js";
import { volumePDF } from "./volume-pdf.mjs";
const seed = [
  {
    id: "farol",
    intro:
      "O farol da ilha apagou. Nina e Theo precisam juntar seus talentos para mostrar o caminho aos pássaros antes de anoitecer.",
    title: "Nina, Theo e o Farol das Nuvens",
    active: true,
    seed: "farol/WhizPic-Livro-Farol-das-Nuvens.pdf",
    cover: "/assets/farol/cover.webp",
  },
  {
    id: "natal",
    intro:
      "Nina e Theo fizeram uma estrela de papel para a praça. Na véspera de Natal, descobrem que o presente mais bonito é aquele que se divide.",
    title: "O Natal da Estrela de Papel",
    active: true,
    seed: "natal/WhizPic-Livro-Natal-da-Estrela-de-Papel.pdf",
    cover: "/assets/natal/cover.webp",
  },
];

export function createCatalog(directory, root) {
  const index = join(directory, "catalog.json");
  let queue = Promise.resolve();
  async function list() {
    try {
      return JSON.parse(await readFile(index, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return structuredClone(seed);
      throw error;
    }
  }
  function mutate(change) {
    const result = queue.then(async () => {
      const entries = await list();
      await mkdir(directory, { recursive: true });
      const item = await change(entries);
      const temporary = join(directory, randomUUID() + ".tmp");
      await writeFile(temporary, JSON.stringify(entries));
      await rename(temporary, index);
      return item;
    });
    queue = result.catch(() => {});
    return result;
  }
  async function get(id, admin = false) {
    const item = (await list()).find(
      (entry) => entry.id === id && (admin || entry.active),
    );
    if (!item) throw new PilotError("Livro da coleção indisponível.", 404);
    return item;
  }
  async function edition(item) {
    if (!item.version)
      return pilotEdition({
        ...item,
        intro: item.intro || seed.find((b) => b.id === item.id)?.intro,
      });
    return JSON.parse(
      await readFile(
        join(directory, "edition-" + item.version + ".json"),
        "utf8",
      ),
    );
  }
  async function publish(input) {
    const next = await approvedEdition(input);
    return mutate(async (entries) => {
      const old = input.id ? entries.find((b) => b.id === input.id) : null;
      if (
        input.id &&
        (!old ||
          (old.version || (old.seed ? "piloto-1" : undefined)) !==
            input.version)
      )
        throw new PilotError(
          "Edição alterada. Abra novamente antes de publicar.",
          409,
        );
      const version = randomUUID(),
        id = old?.id || randomUUID();
      const fill = (s) => fillNames(s, next.names);
      const item = {
        ...old,
        id,
        version,
        title: fill(next.title),
        intro: fill(next.intro),
        cover: next.art[0],
        active: true,
        story: next.pages.map((p) => p.body),
        age: next.age,
        price: next.price,
        names: next.names,
        hasPDF: old ? old.hasPDF !== false : false,
      };
      await writeFile(
        join(directory, "edition-" + version + ".json"),
        JSON.stringify({ ...next, version, id }),
        { flag: "wx" },
      );
      if (old) Object.assign(old, item);
      else entries.unshift(item);
      return { id, version };
    });
  }
  async function pdf(item, current = false) {
    if (item.hasPDF === false || (current && item.version)) {
      const e = await edition(item);
      const plan = editionPlan(
        e,
        e.names.map((name, i) => ({ name, id: "P" + (i + 1) })),
      );
      return volumePDF({
        names: e.names,
        title: plan.title,
        cover: e.art[0],
        pages: plan.pages.map((p, i) => ({ ...p, image: e.art[i + 1] })),
      });
    }
    return readFile(
      item.seed
        ? join(root, "assets", item.seed)
        : join(directory, item.id + ".pdf"),
    );
  }

  return {
    edition,
    publish,
    async list(admin = false) {
      return Promise.all(
        (await list())
          .filter((item) => admin || item.active)
          .map(async (item) => {
            const {
              id,
              title,
              active,
              cover,
              intro,
              version,
              seed: sample,
              age,
              price,
              names,
            } = item;
            return {
              story: admin
                ? undefined
                : item.story ||
                  (sample
                    ? (await pilotEdition(item, false)).pages.map((p) => p.body)
                    : undefined),
              ...(sample || version
                ? {
                    version: version || "piloto-1",
                    age: age || "4 a 8 anos",
                    price: price || 11900,
                    names: names || ["Nina", "Theo"],
                    style: "Realismo",
                  }
                : {}),
              intro: intro || seed.find((b) => b.id === id)?.intro,
              id,
              title,
              active,
              cover,
              pdf: "/api/collections/" + id + "/pdf",
              currentPDF:
                version && item.hasPDF
                  ? "/api/collections/" + id + "/edition"
                  : undefined,
            };
          }),
      );
    },
    get,
    pdf,
    add(input) {
      const title = typeof input?.title === "string" ? input.title.trim() : "";
      if (!title || title.length > 90)
        throw new PilotError("Informe um título com até 90 caracteres.");
      if (
        typeof input.pdf !== "string" ||
        input.pdf.length > 7_000_000 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(input.pdf)
      )
        throw new PilotError("Use um PDF de até 5 MB.");
      const bytes = Buffer.from(input.pdf, "base64");
      if (
        bytes.length > 5 * 1024 * 1024 ||
        bytes.subarray(0, 5).toString() !== "%PDF-" ||
        !bytes.subarray(-1024).includes("%%EOF")
      )
        throw new PilotError("Anexe um PDF válido de até 5 MB.");
      const intro = typeof input.intro === "string" ? input.intro.trim() : "";
      const cover = input.cover || undefined;
      if (intro.length > 260)
        throw new PilotError("Resuma a história em até 260 caracteres.");
      if (
        cover &&
        (typeof cover !== "string" ||
          cover.length > 350000 ||
          !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(cover))
      )
        throw new PilotError("Confira a capa do livro.");
      return mutate(async (entries) => {
        const id = randomUUID();
        await writeFile(join(directory, id + ".pdf"), bytes);
        const item = { id, title, intro, cover, active: input.active === true };
        entries.unshift(item);
        return item;
      });
    },
    toggle(id, active) {
      if (typeof active !== "boolean")
        throw new PilotError("Selecione se o livro deve aparecer na coleção.");
      return mutate((entries) => {
        const item = entries.find((entry) => entry.id === id);
        if (!item) throw new PilotError("Livro da coleção indisponível.", 404);
        item.active = active;
        return item;
      });
    },
  };
}

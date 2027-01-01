import { test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPilotServer } from "../server/index.mjs";

test("Whiz • conversa salva com autorização, quatro fotos e troca na mesma prévia", async ({
  page,
}, info) => {
  const directory = await mkdtemp(join(tmpdir(), "whiz-e3-"));
  const calls = [];
  const engine = {
    profile: async (p) => {
      calls.push(p.name);
      return { appearance: "Teste", signature: p.name };
    },
    portrait: async (p) => p.photos[0],
    plan: async (brief) => ({
      plan: {
        title: "O mapa",
        cover: {},
        pages: Array.from({ length: 12 }, () => ({
          heading: "O mapa",
          body:
            brief.characters.map((p) => p.name).join(", ") +
            " encontram o tesouro.",
        })),
      },
    }),
    illustration: async ({ brief }) => ({
      image: brief.characters[0].photos[0],
      critical: false,
      visualReview: [],
    }),
  };
  const server = createPilotServer({
    dataDirectory: directory,
    engine,
    studioSessions: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const drafts = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/family/draft")) drafts.push(r.method());
  });
  try {
    await server.storageReady;
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + server.address().port + "/";
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(url + "#criar");
    const form = page.locator("#criar");
    await form.getByText("Ler a história completa").click();
    await expect(form.locator(".readFirst p")).toHaveCount(12);
    await form.getByText("Crie do Zero", { exact: true }).click();
    await form.getByText("Conversar com a Whiz").click();
    const chat = form.locator(".whizChat");
    await chat.getByText("No fundo do mar").click();
    await chat.getByText("Continuar").click();
    await chat.getByText("Achar um tesouro").click();
    await chat.getByText("Continuar").click();
    await page.screenshot({ path: info.outputPath("whiz-desktop.png") });
    await page.setViewportSize({ width: 360, height: 800 });
    await chat.getByText("O mapa desaparece").click();
    await chat.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("whiz-mobile.png") });
    const names = ["Lia", "Theo", "Clara", "Davi"];
    for (let i = 0; i < 4; i++) {
      if (i) await form.getByText(/Incluir outro/).click();
      const item = form.locator(".makerPerson").nth(i);
      await item.getByLabel(/Nome/).fill(names[i]);
      await item
        .getByLabel(/Gênero/)
        .selectOption(i % 2 ? "masculino" : "feminino");
      await item
        .locator("input[type=file]")
        .first()
        .setInputFiles("public/cast/" + i + "-0-0.webp");
      await expect(item.locator(".makerUpload img")).toBeVisible();
    }
    await expect(form.getByText(/Incluir outro/)).toHaveCount(0);
    await form.getByLabel("Seu nome", { exact: true }).fill("Teste");
    await form.getByLabel("Seu e-mail").fill("e3@example.org");
    await form.getByLabel("WhatsApp com DDD").fill("11900000000");
    expect(drafts.length).toBe(0);
    await form.getByRole("checkbox").check();
    await expect(form.getByText(/Rascunho salvo/)).toBeVisible({
      timeout: 12000,
    });
    expect(calls.length).toBe(0);
    await page.goto(url);
    await page.reload();
    await page
      .getByRole("button", { name: "Meus livros", exact: true })
      .first()
      .click();
    await page.locator(".cloudOpen").filter({ hasText: "Rascunho" }).click();
    await expect(chat.locator("input")).toHaveValue("O mapa desaparece");
    await expect(form.locator(".makerUpload img")).toHaveCount(4);
    await expect(form.getByLabel("Gênero da criança")).toHaveValue("feminino");
    await chat.getByText("Continuar").click();
    await chat.getByText("Uma cantiga da vovó").click();
    await chat.getByText("Montar meu relato").click();
    await expect(form.locator("textarea")).toHaveValue(
      /O mapa desaparece.*cantiga/,
    );
    await form.getByRole("checkbox").check();
    await form.getByText("Criar personagem").click();
    await expect(form.locator(".portraitPair")).toHaveCount(4, {
      timeout: 15000,
    });
    expect(calls).toEqual(names);
    const cover = form.getByText("Gerar minha capa");
    for (const name of names) {
      await expect(cover).toBeDisabled();
      await form.getByLabel("Reconheço " + name, { exact: false }).check();
    }
    await cover.click();
    await form.getByText("Aprovar capa e gerar 2 páginas").click();
    await expect(form.locator(".makerSpread")).toContainText("Davi encontram", {
      timeout: 12000,
    });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(360);
    await form.getByText("Trocar foto desta prévia").click();
    const first = form.locator(".makerPerson").first();
    await first
      .locator("input[type=file]")
      .first()
      .setInputFiles("public/art/portrait-0.webp");
    await expect(first.locator(".makerUpload img")).toBeVisible();
    await form.getByRole("checkbox").check();
    await form.getByText("Gerar novamente", { exact: true }).click();
    await expect(form.locator(".portraitPair")).toHaveCount(4, {
      timeout: 15000,
    });
    await expect(form.getByText(/1 de 3 gerações/)).toBeVisible();
    await expect(cover).toBeDisabled();
    expect(
      (await (await page.request.get(url + "api/family/books")).json()).books,
    ).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("E3 • painel publica a capa e a sinopse e ajusta o limite de gerações", async ({
  page,
}) => {
  const directory = await mkdtemp(join(tmpdir(), "whiz-e3-panel-"));
  const server = createPilotServer({
    dataDirectory: directory,
    adminCode: "e3-local-only-panel",
    studioSessions: true,
  });
  try {
    await server.storageReady;
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + server.address().port + "/";
    await page.goto(url + "#/admin/production");
    await page.getByLabel("Código administrativo").fill("e3-local-only-panel");
    await page.getByText("Entrar no painel").click();
    await page.getByLabel(/Gerações por prévia/).selectOption("4");
    const saved = page.waitForResponse((res) =>
      res.url().endsWith("/api/admin/preview-limit"),
    );
    await page.getByText("Salvar limite").click();
    expect((await saved).status()).toBe(200);
    await page.reload();
    await expect(page.getByLabel(/Gerações por prévia/)).toHaveValue("4", {
      timeout: 10000,
    });
    await page.locator('[data-admin-section="collections"]').click();
    const form = page.locator("[data-upload]");
    await form.locator('[name="title"]').fill("A luz do farol");
    await form
      .locator('[name="intro"]')
      .fill("Duas crianças e um mistério na ilha.");
    await form
      .locator('[name="cover"]')
      .setInputFiles("public/cast/0-0-0.webp");
    await form
      .locator('[name="file"]')
      .setInputFiles("assets/farol/WhizPic-Livro-Farol-das-Nuvens.pdf");
    await form.getByText("Importar livro", { exact: true }).click();
    await expect(page.getByText("Livro importado.")).toBeVisible({
      timeout: 12000,
    });
    await page.goto(url);
    const card = page
      .locator("#estudio article")
      .filter({ hasText: "A luz do farol" });
    await expect(card).toContainText("Duas crianças e um mistério na ilha.", {
      timeout: 10000,
    });
    await expect(card.locator("img")).toHaveAttribute(
      "src",
      /^data:image\/jpeg/,
    );
    await expect(card.getByText("Ver PDF")).toHaveAttribute("href", /\/pdf$/);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("E4 • publicar uma edição de dois personagens e ler a versão personalizada", async ({
  page,
}) => {
  const directory = await mkdtemp(join(tmpdir(), "wp-e4-admin-"));
  const { default: sharp } = await import("sharp");
  const art =
    "data:image/jpeg;base64," +
    (
      await sharp("public/cast/0-0-0.webp").resize(120).jpeg().toBuffer()
    ).toString("base64");
  const server = createPilotServer({
    dataDirectory: directory,
    adminCode: "local-e4-admin",
    studioSessions: true,
    engine: {
      plan: async () => ({
        plan: {
          title: "O quintal de Nina",
          synopsis: "Nina e Tom aprendem a voar.",
          pages: Array.from({ length: 12 }, (_, i) => ({
            body: "Nina e Tom saltam " + (i + 1) + " vezes.",
            setting: "Jardim",
            wardrobe: "Botas",
            action: "Pular",
          })),
        },
      }),
      illustration: async () => ({ image: art, critical: false }),
    },
  });
  try {
    await server.storageReady;
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + server.address().port + "/";
    await page.goto(url + "#/admin/collections");
    await page.getByLabel("Código administrativo").fill("local-e4-admin");
    await page.getByText("Entrar no painel").click();
    const editor = page.locator(".editionDesk");
    await editor.locator("summary").click();
    await editor.locator("[name=roles]").fill("Nina, Tom");
    await editor
      .locator("[name=idea]")
      .fill("Dois amigos querem voar ao redor do jardim.");
    page.on("dialog", (d) => d.accept());
    await editor.locator("[data-plan]").click();
    await expect(editor.locator("[name=body]")).toHaveValue(
      "{1} e {2} saltam 1 vezes.",
    );
    await editor.locator("[name=body]").fill("{2} e {1} dão o primeiro salto.");
    for (let i = 0; i <= 12; i++) {
      await editor.locator("[name=scene]").selectOption(String(i));
      await editor.locator("[data-generate]").click();
      await expect(editor.locator("[data-count]")).toContainText(
        i + 1 + "/13 artes",
      );
    }
    await editor.getByRole("checkbox").check();
    await editor.getByText("Publicar edição", { exact: true }).click();
    await expect(editor.getByRole("status")).toContainText("Edição publicada");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url);
    await page
      .locator("#estudio article")
      .filter({ hasText: "O quintal de Nina" })
      .getByText("Personalizar")
      .click();
    const form = page.locator("#criar");
    await form
      .locator(".makerPerson input:not([type=file])")
      .first()
      .fill("Clara");
    await form
      .locator(".extraCast input:not([type=file])")
      .first()
      .fill("Davi");
    await form.locator(".readFirst summary").click();
    await expect(form.locator(".readFirst p").first()).toHaveText(
      "Davi e Clara dão o primeiro salto.",
    );
    await expect(form.locator(".readFirst p").last()).toHaveText(
      "Clara e Davi saltam 12 vezes.",
    );
    await expect(form.getByText("Remover", { exact: true })).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThan(2);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
});

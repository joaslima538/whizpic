import { test, expect } from "@playwright/test";
import { createPilotServer } from "../server/index.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Marco 2 · capa bloqueia o miolo, revisão e relatório privados", async ({
  page,
}) => {
  const dataDirectory = await mkdtemp(join(tmpdir(), "whiz-m2-e2e-"));
  // A synthetic canvas exercises the real file picker, JPEG upload and layout.
  const engine = {
    portrait: async (p) => p.photos[0],
    profile: async () => ({
      appearance: "Ficha de teste",
      signature: "Amostra sintética",
    }),
    illustration: async ({ brief }) => ({
      image: brief.characters[0].photos[0],
      visualReview: [],
      critical: false,
    }),
  };
  const server = createPilotServer({
    adminCode: "admin-local-proof",
    dataDirectory,
    engine,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    await page.goto(
      "http://127.0.0.1:" + server.address().port + "/#/admin/proofs",
    );
    await page.getByLabel("Código administrativo").fill("admin-local-proof");
    await page.getByRole("button", { name: "Entrar no painel" }).click();
    await expect(page.locator("[data-new]")).toBeVisible();
    const checkWidth = async () => {
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 920 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width + 1);
      }
    };
    await checkWidth();
    await page.locator("[data-setup] summary").click();
    await page.locator("[name=payment]").fill("2026-12-10");
    await page.locator("[name=inputs]").fill("2026-12-11");
    await page.getByText("Salvar conferência").click();
    await expect(page.locator("[data-setup]")).toContainText("M2 · 18/12/2026");
    await checkWidth();
    await page.locator("[data-setup] summary").click();
    await page.locator("[name=product]").selectOption("custom");
    await expect(page.getByText("Segundo personagem")).toBeVisible();
    await page.locator("[name=product]").selectOption("collection");
    await page.locator("[name=name0]").fill("João");
    const file = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = c.height = 500;
      return c.toDataURL("image/jpeg").split(",")[1];
    });
    await page.locator("[name=photos0]").setInputFiles({
      name: "teste.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from(file, "base64"),
    });
    await page.locator("[name=consent]").check();
    await page.getByText("Salvar amostra").click();
    await page.getByText("Verificar fotos e preparar roteiro").click();
    await expect(page.getByText("Gerar capa")).toHaveCount(0);
    await page.getByText("Gerar retrato de João").click();
    await page.locator("[data-portraits] input").check();
    await page.getByText("Aprovar retratos").click();
    await page.getByText("Gerar capa").click();
    const review = page.locator("[data-review]");
    await expect(review).toBeVisible();
    await checkWidth();
    const first = page.locator('[data-proof="page:0"]');
    await expect(first).toBeDisabled();
    for (const input of await review.locator("input").all())
      await input.check();
    await review.getByText("Salvar avaliação").click();
    await expect(first).toBeEnabled();
    await first.click();
    await page.getByText("Gerar página", { exact: true }).click();
    await expect(review).toBeVisible();
    await expect(page.getByText(/Na praia, João ouviu/).last()).toBeVisible();
    await page.reload();
    await expect(page.locator(".proof-matrix button")).toHaveText("2/13");
    await checkWidth();
    await page.locator(".proof-matrix button").click();
    await expect(page.getByText(/Capa fixada/)).toBeVisible();
    await expect(page.locator("[data-proof=generate]")).toHaveCount(0);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByText("Gerar páginas restantes").click();
    await expect(page.getByText("Baixar livro PDF")).toBeVisible({
      timeout: 35000,
    });
    await expect(page.locator(".proof-scene h2")).toContainText("Página 12");
    await page.getByText("Comparar todas as cenas").click();
    await expect(page.locator(".proof-tile img")).toHaveCount(13);
    await page.locator(".proof-tile").last().click();
    await expect(page.locator(".proof-scene h2")).toContainText("Página 12");
    const pdf = page.waitForEvent("download");
    await page.getByText("Baixar livro PDF").click();
    const bytes = await readFile(await (await pdf).path());
    expect(bytes.toString("latin1")).toContain("/Count 13");
    const download = page.waitForEvent("download");
    await page.getByText("Relatório de uso e avaliação").click();
    expect((await download).suggestedFilename()).toMatch(/marco-2-.*json/);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByText("Excluir prova").click();
    await expect(page.getByText(/Nenhuma prova salva/)).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(dataDirectory, { recursive: true, force: true });
  }
});

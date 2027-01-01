import { test, expect } from "@playwright/test";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPilotServer } from "../server/index.mjs";

test("Minha estante continua após fechar a aba e em outro aparelho, com PDF privado", async ({
  page,
  browser,
}, testInfo) => {
  const directory = await mkdtemp(join(tmpdir(), "whizpic-shelf-"));
  let resume;
  const pause = new Promise((r) => {
    resume = r;
  });
  const generated = [];
  const engine = {
    profile: async () => ({ appearance: "Cachos", signature: "Teste" }),
    portrait: async (person) => person.photos[0],
    illustration: async ({ brief, index }) => {
      generated.push(index);
      if (index === 0) await pause;
      return {
        image: brief.characters[0].photos[0],
        critical: false,
        visualReview: [],
      };
    },
  };
  const server = createPilotServer({
    dataDirectory: directory,
    studioSessions: true,
    engine,
    adminCode: "local-admin-e2",
  });
  const other = await browser.newContext({
    viewport: { width: 360, height: 850 },
  });
  try {
    await server.storageReady;
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + server.address().port;
    const shelf = async (p) => {
      await p.goto(url);
      await p
        .getByRole("button", { name: "Meus livros", exact: true })
        .first()
        .click();
    };
    await page.goto(url + "/#criar");
    const form = page.locator("#criar");
    await form.getByLabel("Nome da criança").fill("Lia");
    await form
      .getByLabel("Foto da criança", { exact: true })
      .setInputFiles("public/art/portrait-0.webp");
    await form.getByLabel("Seu nome", { exact: true }).fill("Teste");
    await form.getByLabel("Seu e-mail").fill("teste@example.org");
    await form.getByLabel("WhatsApp com DDD").fill("11900000000");
    await form.getByRole("checkbox").check();
    await form.getByText("Criar personagem").click();
    await form.getByLabel(/Reconheço Lia/).check();
    await form.getByText("Gerar minha capa").click();
    await form.getByText("Aprovar capa e gerar 2 páginas").click();
    await expect.poll(() => generated).toEqual([-1, 0]);
    const same = await page.context().newPage();
    await page.close();
    await shelf(same);
    await expect(same.locator(".cloudOpen")).toContainText("Em criação");
    await same.getByText("Acessar em outro aparelho").click();
    await same.getByText("Gerar chave privada").click();
    const code = await same.locator(".cloudShelf output").innerText();
    resume();
    await expect.poll(() => generated).toEqual([-1, 0, 1]);
    const p = await other.newPage();
    await shelf(p);
    await p.getByText("Já tenho uma chave de acesso").click();
    await p.getByLabel("Chave privada", { exact: true }).fill(code);
    await p.getByText("Abrir minha estante").click();
    await expect(p.locator(".cloudOpen")).toContainText("Prévia pronta");
    await expect(p.locator("dialog")).toBeInViewport();
    expect(
      await p.locator("dialog").evaluate((d) => d.scrollWidth - d.clientWidth),
    ).toBeLessThan(2);
    await p
      .locator("dialog")
      .screenshot({ path: testInfo.outputPath("shelf.png") });
    const file = p.waitForEvent("download");
    await p.getByText("Baixar PDF da prévia").click();
    const bytes = await readFile(await (await file).path());
    expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
    await p.locator(".cloudOpen").click();
    await expect(p.locator(".makerSpread")).toBeVisible();
    await expect(p.getByText("Página 2", { exact: true })).toBeEnabled();
    expect(generated).toEqual([-1, 0, 1]);
    await same.goto(url + "/#/admin/production");
    await same.getByLabel("Código administrativo").fill("local-admin-e2");
    await same.getByText("Entrar no painel").click();
    await expect(same.locator(".familyQueue")).toContainText("Prévia pronta");
    await same.locator(".familyQueue input").fill("60");
    same.once("dialog", (d) => d.accept());
    await same.getByText("Salvar prazo").click();
    await expect(same.locator(".familyQueue input")).toHaveValue("60");
    same.once("dialog", (d) => d.accept());
    await same.getByText("Gerar 12 páginas em teste").click();
    await expect.poll(() => generated.length, { timeout: 30000 }).toBe(13);
    await shelf(p);
    await expect(p.getByText("PDF digital")).toBeVisible({ timeout: 20000 });
    await p.locator(".cloudOpen").click();
    await expect(p.getByLabel("Folhear livro")).toHaveValue("12", {
      timeout: 15000,
    });
    await p.getByLabel("Reconheço o rosto").check();
    await expect(p.locator(".volumeCheck fieldset")).toBeEnabled();
    await expect(p.getByLabel("Reconheço o rosto")).toBeChecked();
    await p.getByText("Voltar à capa").click();
    await expect(p.getByLabel("Folhear livro")).toHaveValue("0");
    await p.getByText("Comparar com a arte da coleção").click();
    await expect(p.getByAltText("Arte da coleção")).toBeVisible();
    await shelf(p);
    p.once("dialog", (d) => d.accept());
    await p.getByText("Apagar e revogar").click();
    await expect(p.locator(".cloudOpen")).toHaveCount(0);
  } finally {
    resume();
    await other.close();
    await new Promise((r) => server.close(r));
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
});

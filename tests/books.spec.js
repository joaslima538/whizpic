import { test, expect } from "@playwright/test";
import { books, paths } from "../src/books.js";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});
for (const width of [390, 1280]) {
  test(
    "Criar, salvar, editar e apagar em " + width,
    async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 840 });
      const dialog = page.getByRole("dialog");
      const click = (name) =>
        dialog.getByRole("button", { name, exact: true }).click();
      await page
        .getByRole("button", { name: "Criar prévia grátis" })
        .first()
        .click();
      await dialog.getByAltText("Missão Espacial").click();
      await click("Continuar");
      await expect(dialog.getByRole("textbox")).toBeVisible();
      await dialog.getByRole("textbox").fill("Maria Luísa");
      await dialog.getByRole("combobox").selectOption("7");
      await click("Continuar");
      await dialog.getByRole("textbox").fill("Para minha estrela!");
      await dialog
        .locator("[type=file]")
        .setInputFiles("public/art/scene-1.webp");
      await expect(dialog.getByAltText("Retrato")).toBeVisible();
      await click("Gerar prévia grátis");
      await expect(dialog.getByText("Para minha estrela!")).toBeVisible();
      await click("Próxima página");
      await expect(dialog.locator(".current")).toContainText(
        "Maria Luísa já tinha 7 anos",
      );
      await click("Próxima página");
      await expect(dialog.getByText("Fim ✦")).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("read.png") });
      await page.pdf({
        path: testInfo.outputPath("book.pdf"),
        preferCSSPageSize: true,
      });
      await click("Salvar livro");
      await expect(
        dialog.getByRole("button", { name: "Meus livros" }),
      ).toBeVisible();
      await page.reload();
      await page.getByRole("button", { name: "Meus livros" }).first().click();
      await dialog.getByText("Para Maria Luísa").click();
      await expect(dialog.getByAltText("Retrato")).toBeVisible();
      await click("Editar");
      await dialog.getByRole("textbox").fill("Pedro");
      await click("Continuar");
      await click("Remover foto");
      await click("Gerar prévia grátis");
      await expect(dialog.getByAltText("Retrato")).toHaveCount(0);
      await click("Salvar livro");
      await click("Meus livros");
      await click("Excluir livro de Pedro");
      await click("Apagar");
      await expect(dialog.getByText(/Sua primeira aventura/)).toBeVisible();
    },
  );
}
test("Ler exemplo e filtrar coleções", async ({ page }) => {
  await page.getByText("Ver exemplo").click();
  await expect(page.getByText("Para Miguel")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Coleções" }).click();
  await page.getByRole("link", { name: "Fantasia" }).click();
  await expect(page.locator(".book")).toHaveCount(2);
  await page.getByText("Ver todas").click();
  await expect(page.locator(".book")).toHaveCount(8);
});
test("Todas as histórias e imagens", async ({ page }) => {
  await page.getByText("Ver todas").click();
  for (const book of books) {
    await page.locator(".book").nth(book.id).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("Lia");
    await dialog.getByText("Continuar").click();
    await dialog.getByText("Gerar prévia grátis").click();
    await expect(dialog.locator("h2")).toHaveText(book.title);
    await expect
      .poll(() =>
        dialog
          .locator("img")
          .evaluateAll((imgs) => imgs.filter((i) => i.naturalWidth > 0).length),
      )
      .toBe(3);
    for (let i = 1; i <= 2; i++) {
      await page.keyboard.press("ArrowRight");
      await expect(dialog.locator(".current")).toContainText("Lia");
      await expect(dialog.locator(".current")).not.toContainText(/[@#]/);
    }
    await page.keyboard.press("ArrowLeft");
    await dialog.getByText(paths[book.id].choices[1], { exact: true }).click();
    await expect(dialog.locator(".current")).toContainText(
      paths[book.id].ending[0].replaceAll("@", "Lia"),
    );
    await page.keyboard.press("Escape");
  }
});
test("Layout responsivo", async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  for (const width of [
    320, 375, 390, 600, 768, 960, 970, 1024, 1081, 1152, 1261, 1440, 1920,
  ]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width),
    ).toBe(width);
    const button = await page.locator(".example").boundingBox();
    const world = await page.locator(".world").boundingBox();
    if (width > 760)
      expect(button.x + button.width, String(width)).toBeLessThan(
        world.x + world.width * 0.1,
      );
  }
});

import { test, expect } from "@playwright/test";
import { books } from "../src/books.js";

const names = ["Lia", "Theo", "Clara", "Davi"];

for (const width of [320, 1366]) {
  test(
    "Quatro rostos, quatro livros e troca durante a leitura em " + width,
    async ({ page }) => {
      test.setTimeout(90000);
      const writes = [];
      page.on("request", (req) => {
        if (req.method() !== "GET") writes.push(req.url());
      });
      await page.setViewportSize({ width, height: width === 320 ? 620 : 850 });
      await page.goto("/#aventuras");
      const gallery = page.locator("#aventuras");
      const reader = page.locator("dialog.adventureReader");
      const shelf = gallery.locator(".storyChoice");
      await expect(gallery.locator("h2")).toBeInViewport();
      await expect(shelf).toHaveCount(4);
      await expect(gallery.locator(".facePicker button")).toHaveText(names);
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
      for (const [id, name] of names.entries()) {
        const button = gallery.getByRole("button", { name, exact: true });
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        for (let book = 0; book < 4; book++) {
          await expect(shelf.nth(book)).toContainText(name + " em");
          await expect(shelf.nth(book).locator("img")).toHaveAttribute(
            "src",
            `/cast/${id}-${book}-0.webp`,
          );
        }
        await shelf.nth(id).click();
        await expect(reader.locator("h2")).toHaveText(books[id].title);
        for (let part = 0; part < 3; part++) {
          if (part) await reader.getByLabel("Próxima página").click();
          await expect(
            reader.locator(".current .spread > img"),
          ).toHaveAttribute("src", `/cast/${id}-${id}-${part}.webp`);
          await expect(reader.locator(".current")).toContainText(name);
        }
        const next = (id + 1) % names.length;
        await reader
          .getByRole("button", { name: names[next], exact: true })
          .click();
        await expect(reader.locator(".current .spread > img")).toHaveAttribute(
          "src",
          `/cast/${next}-${id}-2.webp`,
        );
        await expect(reader.locator(".current")).toContainText(names[next]);
        if (id === 3) {
          await reader.getByText("Simular pedido").click();
          const checkout = page.locator("dialog.checkout");
          await expect(checkout.getByLabel("Nome da criança")).toHaveValue(
            names[next],
          );
          await expect(checkout.locator(".jacket img")).toHaveAttribute(
            "src",
            "/cast/0-3-0.webp",
          );
          await checkout.getByText("Ir para o checkout").click();
          await expect(
            checkout.getByAltText("Foto da dedicatória"),
          ).toHaveAttribute("src", "/cast/face-0.webp");
          await page.keyboard.press("Escape");
          await expect(reader.locator(".pagination")).toContainText("Parte 2");
        }
        await reader.getByText("Livros", { exact: true }).click();
        await expect(gallery.locator('[aria-pressed="true"]')).toHaveText(
          names[next],
        );
      }
      expect(writes).toEqual([]);
    },
  );
}

test("Os quatro retratos e as 48 imagens das aventuras carregam offline", async ({
  page,
  context,
}) => {
  await page.goto("/#aventuras");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.evaluate(async () => {
    const files = [];
    for (let child = 0; child < 4; child++) {
      files.push("face-" + child);
      for (let book = 0; book < 4; book++)
        for (let part = 0; part < 3; part++)
          files.push([child, book, part].join("-"));
    }
    await Promise.all(
      files.map(async (file) => {
        const img = new Image();
        img.src = "/cast/" + file + ".webp";
        await img.decode();
      }),
    );
  });
});

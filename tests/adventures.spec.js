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
      const reader = gallery.locator(".adventureReader");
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
        await expect(page.locator("dialog[open]")).toHaveCount(0);
        await expect(reader).toHaveAttribute("data-world", String(id));
        await expect(reader.locator(".movingSheet")).toHaveCount(0);
        await expect(reader.locator("h2")).toHaveText(books[id].title);
        for (let part = 0; part < 3; part++) {
          if (part) await reader.getByLabel("Próxima página").click();
          await expect(reader.locator(".pageArt:visible")).toHaveAttribute(
            "src",
            `/cast/${id}-${id}-${part}.webp`,
          );
          await expect(reader.locator(".current")).toContainText(name);
        }
        const next = (id + 1) % names.length;
        await reader
          .getByRole("button", { name: names[next], exact: true })
          .click();
        await expect(reader.locator(".pageArt:visible")).toHaveAttribute(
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

test("Os rostos, cenários e ilustrações das duas estantes carregam offline", async ({
  page,
  context,
}) => {
  await page.goto("/#aventuras");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  const files = [];
  for (let child = 0; child < 4; child++) {
    files.push("face-" + child);
    for (let book = 0; book < 4; book++)
      for (let part = 0; part < 3; part++)
        files.push([child, book, part].join("-"));
  }
  for (const book of books) {
    files.push("world-" + book.id);
    for (let part = book.id < 4 ? 3 : 0; part < 4; part++)
      files.push([book.hero.id, book.id, part].join("-"));
  }
  await page.evaluate(async (files) => {
    await Promise.all(
      files.map(async (file) => {
        const img = new Image();
        img.src = "/cast/" + file + ".webp";
        await img.decode();
      }),
    );
  }, files);
});

test("A capa sai da estante, abre na lombada e retorna ao livro escolhido", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#aventuras");
  const choice = page.locator(".storyChoice").nth(2);
  const reader = page.locator("#aventuras .adventureReader");
  await choice.click();
  await expect(reader.locator(".movingSheet .storyJacket img")).toHaveAttribute(
    "src",
    "/cast/0-2-0.webp",
  );
  await expect(reader).toHaveAttribute("data-phase", "read");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(reader.locator(".paperBack .pageArt")).toHaveAttribute(
    "src",
    "/cast/0-2-1.webp",
  );
  await expect(reader).toHaveAttribute("data-phase", "read");
  await expect(reader.locator(".leftPage img")).toHaveAttribute(
    "src",
    "/cast/0-2-1.webp",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(reader).toHaveAttribute("data-phase", "read");
  await expect(reader.locator(".current")).toContainText("Para Lia");
  await page.keyboard.press("Escape");
  await expect(reader).toHaveCount(0);
  await expect(choice).toBeFocused();
});

test.describe("Leitura tátil na estante", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 610 },
  });
  test("Deslizar em ambas as direções mantém a história na página inicial", async ({
    page,
  }) => {
    await page.goto("/#aventuras");
    await page.locator(".storyChoice").last().tap();
    const reader = page.locator(".adventureReader");
    await expect(reader.locator(".shelfReturn")).toBeInViewport({ ratio: 1 });
    const client = await page.context().newCDPSession(page);
    const box = await reader.locator(".binding").boundingBox();
    for (const forward of [true, false]) {
      for (const progress of [0.2, 0.4, 0.6, 0.8]) {
        await client.send("Input.dispatchTouchEvent", {
          type: progress === 0.2 ? "touchStart" : "touchMove",
          touchPoints: [
            {
              x: box.x + (forward ? 1 - progress : progress) * box.width,
              y: box.y + 70,
            },
          ],
        });
      }
      await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await expect(reader.locator(".pagination")).toContainText(
        forward ? "Parte 1" : "Dedicatória",
      );
    }
    await reader.locator(".shelfReturn").tap();
    await expect(page.locator(".storyChoice").last()).toBeInViewport();
  });
});

test("A capa da coleção abre no celular e volta à mesma posição do carrossel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#colecoes");
  const collection = page.locator("#colecoes");
  const shelf = collection.locator(".shelf");
  const cover = collection.locator('.collectionChoice[data-world="3"]');
  await shelf.evaluate((node) =>
    node.scrollTo({ left: node.scrollWidth, behavior: "instant" }),
  );
  await expect(cover).toBeInViewport();
  await page.evaluate(() => document.fonts.ready);
  const before = await shelf.evaluate((node) => node.scrollLeft);
  await cover.click();
  const reader = collection.locator(".adventureReader");
  await expect(reader.locator(".movingSheet .storyJacket img")).toHaveAttribute(
    "src",
    "/cast/3-3-0.webp",
  );
  await expect(reader).toHaveAttribute("data-phase", "read");
  await expect(reader.getByRole("heading", { level: 2 })).toHaveText(
    "No Fundo do Mar",
  );
  await expect(reader.getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(reader.locator(".bookByline")).toContainText("Davi");
  await reader.locator(".shelfReturn").click();
  await expect(reader).toHaveCount(0);
  await expect(cover).toBeFocused();
  await expect(cover).toBeInViewport();
  expect(await shelf.evaluate((node) => node.scrollLeft)).toBeCloseTo(
    before,
    0,
  );
});

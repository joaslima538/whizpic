import { test, expect } from "@playwright/test";

test("O painel controla os livros do Estúdio na nova página", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const farol = page
    .locator("#estudio article")
    .filter({ hasText: "Farol das Nuvens" });
  await expect(farol).toBeVisible();
  await page.getByRole("link", { name: "Administração" }).click();
  await page.getByLabel("Código administrativo").fill("local-e2e-admin");
  await page.getByRole("button", { name: "Entrar no painel" }).click();
  await expect(page.locator(".admin-heading h1")).toHaveText("Visão geral");
  await page.locator('[data-admin-section="collections"]').click();
  const toggle = page.locator('[data-toggle="farol"]');
  await toggle.click();
  await expect(toggle).toHaveText("Publicar");
  await page.goto("/");
  await expect(page.locator("#estudio article")).toHaveCount(1);
  await expect(farol).toHaveCount(0);
  await page.goto("/#/admin/collections");
  await toggle.click();
  await expect(toggle).toHaveText("Ocultar");
  await page.goto("/");
  await farol.getByText("Personalizar").click();
  await expect(page.locator("#pilot-slot #editor")).not.toBeEmpty();
  await expect(page).toHaveURL(/#\/create\/farol$/);
  await page.locator(".back-site").click();
  await expect(page.locator(".hero")).toBeVisible();
  await page.getByRole("link", { name: "Criar do zero" }).click();
  await expect(page.locator("#pilot-slot #editor")).not.toBeEmpty();
  expect(errors).toEqual([]);
});
test("O estilo selecionado acompanha as páginas e o novo projeto", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".artPicker [aria-pressed=true]")).toHaveText(
    "Realista",
  );
  await expect(page.locator(".artPicker button")).toHaveText([
    "Realista",
    "3D",
  ]);
  for (const [label, id] of [
    ["Realista", "realista"],
    ["3D", "3d"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator(".scene .selected")).toHaveAttribute(
      "src",
      "/art/hero-" + id + ".webp",
    );
    await page.getByText("Ver exemplo").click();
    await expect(page.getByRole("dialog")).toContainText("Miguel e o dragão");
    for (const n of [1, 2]) {
      await page.keyboard.press("ArrowRight");
      const scene = page.locator(".current .spread img");
      await expect(scene).toHaveAttribute(
        "src",
        "/art/sample-" + id + "-" + n + ".webp",
      );
      await scene.evaluate((img) => img.decode());
    }
    await page.keyboard.press("Escape");
  }
  await page.getByRole("link", { name: "Criar meu livro" }).click();
  const active = page.locator(".style-picker [aria-pressed=true]");
  await expect(active).toContainText("3D");
  await page.locator("[data-choice-field=style][data-value=cartoon]").click();
  await expect(active).toContainText("Cartoon");
  await page.locator("[data-choice-field=style][data-value=realista]").click();
  await expect(active).toContainText("Realista");
  await expect(page.locator("#summary")).toContainText("Realista");
});

test("Comparador acessível e logo inteira no rodapé", async ({ page }) => {
  await page.goto("/");
  const slider = page.getByRole("slider");
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    const logo = page.locator("footer .logo");
    await expect(logo.locator("span")).toBeVisible();
    expect(
      await logo.evaluate(
        (el) => el.offsetHeight / parseFloat(getComputedStyle(el).fontSize),
      ),
    ).toBeLessThan(1.4);
  }
});

test("A abertura usa Realista quando a aba tinha Cartoon selecionado", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() =>
    sessionStorage.setItem("whizpic-art-style", "cartoon"),
  );
  await page.goto("/");
  await expect(page.locator(".artPicker button")).toHaveText([
    "Realista",
    "3D",
  ]);
  await expect(page.locator(".artPicker [aria-pressed=true]")).toHaveText(
    "Realista",
  );
  await page.getByText("Ver exemplo").click();
  await expect(page.locator(".current .spread img")).toHaveAttribute(
    "src",
    "/art/hero-realista.webp",
  );
});

test("A galeria de cinema apresenta as quatro cenas e abre o Estúdio em 3D", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#cinema");
  const gallery = page.locator("#cinema");
  await expect(gallery).toBeInViewport();
  const scenes = gallery.getByRole("button");
  await expect(scenes).toHaveCount(4);
  for (const button of await scenes.all()) {
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    const mainImage = gallery.locator(".cinemaFrame img");
    await expect(mainImage).toHaveAttribute(
      "src",
      await button.locator("img").getAttribute("src"),
    );
    await mainImage.evaluate((img) => img.decode());
    await expect(gallery.locator(".cinemaFrame span")).toHaveText(
      await button.getAttribute("aria-label"),
    );
  }
  await gallery.getByRole("link", { name: "Criar livro em 3D" }).click();
  await expect(page.locator(".style-picker [aria-pressed=true]")).toContainText(
    "3D",
  );
});

test("O estilo do comparador acompanha a abertura e a leitura", async ({
  page,
}) => {
  await page.goto("/#realismo");
  const portrait = page.locator(".compare img").first();
  await expect(portrait).toHaveAttribute("src", "/art/portrait-1.webp");
  const slider = page.getByRole("slider");
  await slider.press("End");
  await page.getByRole("button", { name: "Comparar com 3D" }).click();
  await expect(portrait).toHaveAttribute("src", "/art/portrait-3d.webp");
  await portrait.evaluate((img) => img.decode());
  await expect(slider).toHaveValue("37");
  await expect(page.locator(".artPicker [aria-pressed=true]")).toHaveText("3D");
  await page.getByText("Ver exemplo").click();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".current .spread img")).toHaveAttribute(
    "src",
    "/art/sample-3d-1.webp",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Realista", exact: true }).click();
  await expect(portrait).toHaveAttribute("src", "/art/portrait-1.webp");
});

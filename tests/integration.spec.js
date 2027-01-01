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
  await expect(page.locator("#criar select").first()).toHaveValue(
    "catalog-farol",
  );
  await expect(page).toHaveURL(/#criar$/);
  await page
    .getByRole("button", { name: "Criar do zero", exact: true })
    .last()
    .click();
  await expect(page.locator("#criar textarea")).toBeVisible();
  await page.goto("/#/create/farol");
  await expect(page.locator("#pilot-slot #editor")).not.toBeEmpty();
  await page.locator(".back-site").click();
  await expect(page.locator(".hero")).toBeVisible();
  expect(errors).toEqual([]);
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

for (const retired of ["cartoon", "digital", "3d"])
  test("A abertura usa Realismo após retirar " + retired, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(
      (previous) => sessionStorage.setItem("whizpic-art-style", previous),
      retired,
    );
    await page.goto("/");
    await expect(page.locator(".artPicker")).toHaveCount(0);
    await expect(page.locator(".scene img")).toHaveAttribute(
      "src",
      "/art/hero-realista.webp",
    );
    await page.getByText("Ver exemplo").click();
    await expect(page.locator(".current .spread img")).toHaveAttribute(
      "src",
      "/art/hero-realista.webp",
    );
  });

for (const width of [320, 1440]) {
  test(
    "Realismo na vitrine, no comparador e no leitor em " + width,
    async ({ page }) => {
      const art = [];
      page.on("request", (r) => {
        if (/-3d[.-]/.test(r.url())) art.push(r.url());
      });
      await page.setViewportSize({ width, height: 830 });
      await page.goto("/#rosto-3d");
      const frame = page.locator("#realismo .compare");
      await expect(frame).toBeInViewport();
      await frame.getByRole("button", { name: "Ver de perto" }).click();
      await expect(frame).toHaveAttribute("data-zoomed", "true");
      await expect(frame.locator("img").first()).toHaveAttribute(
        "src",
        "/art/portrait-1.webp",
      );
      await expect(page.locator("body")).not.toContainText(
        /3D|dois estilos|duas prévias|guache|cartoon/i,
      );
      const gallery = page.locator("#cinema");
      for (const [index, file] of [
        "hero-realista",
        "sample-realista-1",
        "sample-realista-2",
      ].entries()) {
        await gallery.locator(".filmstrip button").nth(index).click();
        await expect(gallery.locator(".cinemaFrame img")).toHaveAttribute(
          "src",
          "/art/" + file + ".webp",
        );
      }
      await gallery.getByText("Ler com Pingo").click();
      await page.keyboard.press("ArrowRight");
      await expect(page.locator(".current .spread img")).toHaveAttribute(
        "src",
        "/art/sample-realista-1.webp",
      );
      await page
        .getByText("Simular pedido", { exact: true })
        .filter({ visible: true })
        .last()
        .click();
      await expect(page.locator(".orderPreview")).toContainText("Realismo");
      expect(art).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBe(0);
    },
  );
}
test("Rascunho do estilo retirado conserva o título e oferece apenas Realismo", async ({
  page,
}) => {
  await page.goto("/#/create");
  await page
    .locator('[data-choice-field=style][data-value="realista"]')
    .click();
  await page.getByText("Título e linguagem", { exact: true }).click();
  await page.locator('[data-brief="title"]').fill("O voo de Luna");
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open("whizpic-pilot");
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        return new Promise((resolve, reject) => {
          const tx = db.transaction("project", "readwrite");
          const store = tx.objectStore("project");
          const req = store.get("current");
          let changed = false;
          req.onsuccess = () => {
            const draft = req.result;
            if (draft?.brief.title !== "O voo de Luna") return;
            draft.brief.style = "3d";
            store.put(draft, "current");
            changed = true;
          };
          tx.oncomplete = () => {
            db.close();
            resolve(changed);
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error);
          };
        });
      }),
    )
    .toBe(true);
  await page.reload();
  await expect(page.locator('[data-brief="title"]')).toHaveValue(
    "O voo de Luna",
  );
  await expect(page.locator("[data-choice-field=style]")).toHaveCount(1);
  await expect(page.locator(".style-picker [aria-pressed=true]")).toContainText(
    "Realismo",
  );
});

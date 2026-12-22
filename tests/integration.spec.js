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
    "Realismo",
  );
  await expect(page.locator(".artPicker button")).toHaveText([
    "Realismo",
    "3D",
  ]);
  for (const [label, id] of [
    ["Realismo", "realista"],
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
  await page
    .getByRole("link", { name: "Criar meu livro", exact: true })
    .click();
  const active = page.locator(".style-picker [aria-pressed=true]");
  await expect(page.locator("[data-choice-field=style]")).toHaveCount(2);
  await expect(active).toContainText("3D");
  await page.locator("[data-choice-field=style][data-value=realista]").click();
  await expect(active).toContainText("Realismo");
  await expect(page.locator("#summary")).toContainText("Realismo");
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

for (const retired of ["cartoon", "digital"])
  test("A abertura usa Realismo após retirar " + retired, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(
      (previous) => sessionStorage.setItem("whizpic-art-style", previous),
      retired,
    );
    await page.goto("/");
    await expect(page.locator(".artPicker button")).toHaveText([
      "Realismo",
      "3D",
    ]);
    await expect(page.locator(".artPicker [aria-pressed=true]")).toHaveText(
      "Realismo",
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
  await gallery.getByRole("link", { name: "Criar meu livro em 3D" }).click();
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
  const compare = page.locator(".compare");
  await compare.getByRole("button", { name: "Ver de perto" }).click();
  await expect(slider).toHaveValue("0");
  await expect(portrait).toHaveCSS("transform", "matrix(2, 0, 0, 2, 0, 0)");
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await compare.getByRole("button", { name: "Ver tudo" }).click();
  await expect(slider).toHaveValue("37");
  await expect(portrait).toHaveCSS("transform", "none");
  await expect(page.locator(".artPicker [aria-pressed=true]")).toHaveText("3D");
  await page.getByText("Ver exemplo").click();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".current .spread img")).toHaveAttribute(
    "src",
    "/art/sample-3d-1.webp",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Realismo", exact: true }).click();
  await expect(portrait).toHaveAttribute("src", "/art/portrait-1.webp");
});

test("A apresentação alterna os dois estilos e respeita a pausa", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const current = page.locator(".artPicker [aria-pressed=true]");
  await expect(current).toHaveText("Realismo");
  await expect(current).toHaveText("3D", { timeout: 7000 });
  await page.getByRole("button", { name: "Pausar apresentação" }).click();
  await expect(
    page.getByRole("button", { name: "Reproduzir apresentação" }),
  ).toBeVisible();
  await page.reload();
  await expect(current).toHaveText("3D");
  await expect(page.locator(".world")).toHaveAttribute("data-playing", "false");
});

for (const width of [320, 1440])
  test(
    "Comparação de cenas e leitura até o checkout em " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.goto("/#estilos");
      const gallery = page.locator("#estilos");
      await expect(gallery).toBeInViewport();
      await expect(gallery.locator(".edition")).toHaveCount(2);
      await expect(page.locator("#inicio")).not.toContainText(
        /guache|Ilustração digital|três estilos/i,
      );
      await expect(page.locator(".world")).toHaveAttribute(
        "data-playing",
        "false",
      );
      for (const [scene, prefix] of [
        ["No espaço", "portrait-"],
        ["Nas nuvens", "hero-"],
        ["À luz das estrelas", "sample-"],
      ]) {
        await gallery.getByRole("button", { name: scene }).click();
        for (const [label, id] of [
          ["Realismo", "realista"],
          ["3D", "3d"],
        ]) {
          const button = gallery.getByRole("button", {
            name: "Escolher " + label,
          });
          const picture = button.locator("img");
          await expect(picture).toHaveAttribute(
            "src",
            "/art/" +
              prefix +
              (prefix === "portrait-" && id === "realista" ? "1" : id) +
              (prefix === "sample-" ? "-1" : "") +
              ".webp",
          );
          await picture.evaluate((el) => el.decode());
          await button.click();
          await expect(button).toHaveAttribute("aria-pressed", "true");
          await expect(gallery.locator(".plain")).toContainText(
            "Folhear em " + label,
          );
        }
      }
      await gallery.getByRole("button", { name: "Folhear em 3D" }).click();
      await expect(page.locator(".current .spread img")).toHaveAttribute(
        "src",
        "/art/hero-3d.webp",
      );
      await page.locator(".readerActions .simulate").click();
      await expect(page.locator(".orderPreview")).toContainText("3D");
    },
  );

test("O link do rosto em 3D abre a comparação ampliada no celular", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#rosto-3d");
  const frame = page.locator("#rosto-3d");
  await expect(frame).toBeInViewport({ ratio: 0.95 });
  await expect(frame).toHaveAttribute("data-zoomed", "true");
  await expect(frame.getByRole("slider")).toHaveValue("0");
  await expect(frame.locator("img").first()).toHaveAttribute(
    "src",
    "/art/portrait-3d.webp",
  );
  await page.getByRole("button", { name: "Comparar com Realismo" }).click();
  await expect(frame.locator("img").first()).toHaveAttribute(
    "src",
    "/art/portrait-1.webp",
  );
  await expect(frame).toHaveAttribute("data-zoomed", "true");
});

test("Rascunho do estilo retirado conserva o título e oferece apenas os dois estilos", async ({
  page,
}) => {
  await page.goto("/#/create");
  await page.locator('[data-choice-field=style][data-value="3d"]').click();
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
            draft.brief.style = "digital";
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
  await expect(page.locator("[data-choice-field=style]")).toHaveCount(2);
  await expect(page.locator(".style-picker [aria-pressed=true]")).toContainText(
    "3D",
  );
});

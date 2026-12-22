import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { paths, books } from "../src/books.js";

for (const width of [320, 390, 768, 1366]) {
  test(
    "Do nome ao checkout sem cadastro ou envio de dados em " + width,
    async ({ page }) => {
      const errors = [],
        writes = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => {
        if (req.method() !== "GET") writes.push(req.url());
      });
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      await page.goto("/");
      await page.locator(".giftLink").click();
      const gift = page.locator("#presente");
      await expect(gift).toBeInViewport();
      await gift.getByLabel("Nome na capa").fill("  Ana Luísa  ");
      await expect(gift.locator(".jacketTitle span")).toHaveText("Ana Luísa");
      await gift.getByText("Ler com esse nome").click();
      const reader = page.locator("dialog.read");
      await expect(reader.locator("h2")).toHaveText(
        "Ana Luísa e o dragão das nuvens",
      );
      await expect(reader).not.toContainText("Miguel");
      await page.keyboard.press("ArrowRight");
      await expect(reader.locator(".current")).toContainText(
        "Ana Luísa abria seu livro",
      );
      await reader.getByText("Simular pedido").click();
      const checkout = page.locator("main.checkout");
      await expect(checkout.getByLabel("Nome da criança")).toHaveValue(
        "Ana Luísa",
      );
      await expect(checkout.getByLabel("Diminuir quantidade")).toBeDisabled();
      await checkout
        .getByLabel("Dedicatória")
        .fill("Que você sempre possa voar! ♥");
      await checkout.getByLabel("Aumentar quantidade").click();
      await checkout.getByLabel("Aumentar quantidade").click();
      await expect(checkout.getByLabel("Aumentar quantidade")).toBeDisabled();
      await checkout.getByLabel("Diminuir quantidade").click();
      await checkout.getByLabel(/Entrega expressa/).check();
      await expect(checkout.locator(".orderTotal strong")).toHaveText(
        "R$ 257,90",
      );
      await checkout.getByText("Ir para o checkout").click();
      await expect(checkout.locator(".letter")).toContainText(
        "Que você sempre possa voar! ♥",
      );
      await checkout.getByLabel("Cartão de crédito").check();
      await checkout.getByText("Editar").click();
      await expect(checkout.getByLabel(/Entrega expressa/)).toBeChecked();
      await expect(checkout.locator("output")).toHaveText("2");
      await checkout.getByLabel(/Entrega padrão/).check();
      await checkout.getByText("Ir para o checkout").click();
      await expect(checkout.getByLabel("Cartão de crédito")).toBeChecked();
      await checkout.getByText("Confirmar simulação").click();
      await expect(checkout.locator("h1")).toHaveText("Simulação concluída!");
      await expect(checkout.locator(".orderTotal strong")).toHaveText(
        "R$ 238,00",
      );
      await expect(checkout).toContainText("Nenhuma cobrança");
      expect(
        await checkout.evaluate((d) => d.scrollWidth - d.clientWidth),
      ).toBe(0);
      await checkout.getByText("Voltar à prévia").click();
      await expect(reader.locator(".current")).toContainText(
        "Ana Luísa abria seu livro",
      );
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog")).toHaveCount(0);
      expect(
        await page.evaluate(() => [
          localStorage.length,
          document.body.style.overflow,
        ]),
      ).toEqual([0, ""]);
      expect(writes).toEqual([]);
      expect(errors).toEqual([]);
    },
  );
}

test("A escolha de final, foto, idade e mensagem da coleção acompanham a encomenda", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "Personalizar " + books[0].title,
      exact: true,
    })
    .click();
  const reader = page.locator("dialog.studio");
  await reader.getByLabel("Nome da criança").fill("Lia");
  await reader.getByRole("combobox", { name: "Idade" }).selectOption("8");
  await reader.getByText("Continuar").click();
  await reader.getByRole("textbox").fill("Da sua tia!");
  await reader.locator("[type=file]").setInputFiles("public/art/scene-1.webp");
  await expect(reader.getByAltText("Retrato")).toBeVisible();
  await reader.getByText("Gerar prévia grátis").click();
  await page.keyboard.press("ArrowRight");
  await reader.getByText(paths[0].choices[1], { exact: true }).click();
  await reader.getByText("Simular pedido").click();
  const box = page.locator(".checkout");
  await expect(box.locator(".orderPreview")).toContainText("8 anos");
  await expect(box.locator(".orderPreview")).toContainText(paths[0].choices[1]);
  await expect(box.locator(".jacket img")).toHaveAttribute(
    "src",
    books[0].cover,
  );
  await box.getByText("Ir para o checkout").click();
  await expect(box.getByAltText("Foto da dedicatória")).toBeVisible();
  await expect(box.locator(".letter")).toContainText("Da sua tia!");
  await page.keyboard.press("Escape");
  await expect(reader.locator(".current")).toContainText("Fim");
});

test("Link direto, validação, teclado e limites de texto no menor celular", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 540 });
  await page.goto("/#presente");
  await expect(page.locator("#presente")).toBeInViewport();
  const trigger = page.getByText("Simular pedido", { exact: true });
  await trigger.press("Enter");
  const d = page.locator("main.checkout");
  await expect(d.locator("h1")).toBeFocused();
  const name = d.getByLabel("Nome da criança");
  await name.fill("  ");
  await d.getByText("Ir para o checkout").click();
  await expect(name).toBeFocused();
  await name.fill("W".repeat(38));
  await expect(name).toHaveValue("W".repeat(28));
  await d.getByLabel("Dedicatória").fill("<b>Olá!</b>" + "x".repeat(180));
  await d.getByText("Ir para o checkout").click();
  await expect(d.locator(".letter p b")).toHaveCount(0);
  expect((await d.locator(".letter p").textContent()).length).toBe(180);
  expect(await d.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("Acessibilidade da página e de cada etapa do checkout", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto("/");
  for (const action of [
    null,
    "Simular pedido",
    "Ir para o checkout",
    "Confirmar simulação",
  ]) {
    if (action) await page.getByText(action, { exact: true }).click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
      [],
    );
  }
});

test("Prévia e simulação continuam disponíveis offline após o primeiro carregamento", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.getByText("Simular pedido", { exact: true }).click();
  await page.locator(".checkout .jacket img").evaluate((img) => img.decode());
  await page.getByText("Ir para o checkout").click();
  await page.getByText("Confirmar simulação").click();
  await expect(page.locator(".checkout h1")).toHaveText("Simulação concluída!");
});

test("O vídeo inicia com resposta parcial e permite avançar", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const url = await page.locator(".watchDemo").getAttribute("href");
  const meta = await request.head(url);
  expect(meta.headers()["content-type"]).toBe("video/mp4");
  const size = Number(meta.headers()["content-length"]);
  expect(size).toBeGreaterThan(10000);
  for (const [range, status, length] of [
    ["0-1", 206, 2],
    [size - 10 + "-", 206, 10],
    [size + "-", 416, 0],
  ]) {
    const res = await request.get(url, {
      headers: { Range: "bytes=" + range },
    });
    expect(res.status()).toBe(status);
    expect((await res.body()).length).toBe(length);
  }
});

test("Animações ativas na leitura e desativadas com preferência por movimento reduzido", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Ver exemplo").click();
  const motion = () =>
    page
      .locator(".current .page")
      .evaluate((el) => getComputedStyle(el).animationName);
  expect(await motion()).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await motion()).toContain("turnPage");
});

test("Em erro 502, a página volta do cache e o catálogo informa indisponibilidade", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  let failedDocument = false;
  await context.route("**/*", async (route) => {
    const req = route.request();
    if (req.serviceWorker() || req.url().includes("/api/collections")) {
      if (new URL(req.url()).pathname === "/") failedDocument = true;
      return route.fulfill({ status: 502, body: "Bad Gateway" });
    }
    await route.continue();
  });
  await page.reload();
  await expect(page.locator("#estudio")).toContainText(
    "Não conseguimos carregar a coleção",
  );
  expect(failedDocument).toBe(true);
  await page.locator(".giftActions .plain").click();
  await expect(page.locator(".checkout h1")).toHaveText("Prepare o presente");
});

test.describe("Celular com toque", () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 375, height: 812 },
  });
  test("Deslizar para ler, abrir checkout e voltar à mesma página", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByText("Ver exemplo").tap();
    const client = await page.context().newCDPSession(page);
    const rect = await page.locator(".current .spread").boundingBox();
    for (const fraction of [0.8, 0.6, 0.4, 0.2]) {
      await client.send("Input.dispatchTouchEvent", {
        type: fraction === 0.8 ? "touchStart" : "touchMove",
        touchPoints: [{ x: rect.x + fraction * rect.width, y: rect.y + 60 }],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.locator(".pagination")).toContainText("Parte 1");
    await page.locator(".read .simulate").tap();
    await page.getByText("Ir para o checkout").tap();
    await page.getByText("Confirmar simulação").tap();
    await expect(page.locator(".checkout h1")).toHaveText(
      "Simulação concluída!",
    );
    await page.getByText("Voltar à prévia").tap();
    await expect(page.locator(".pagination")).toContainText("Parte 1");
  });
});

test("Checkout usa a página inteira, mantém a prévia e não grava dados no histórico", async ({
  page,
}) => {
  await page.goto("/#presente");
  const gift = page.locator("#presente");
  await gift.getByLabel("Nome na capa").fill("Clarice");
  await gift.getByText("Simular pedido").click();
  await expect(page).toHaveURL(/#checkout$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#inicio")).toBeHidden();
  await expect(page.locator("main.checkout")).toBeVisible();
  expect(await page.evaluate(() => history.state)).toBeNull();
  await page.getByText("Ir para o checkout").click();
  await expect(page.locator(".orderOptions .methodIcon svg")).toHaveCount(3);
  await expect(page.getByLabel(/Pix/)).toBeChecked();
  await page.getByLabel(/Boleto bancário/).check();
  await page.getByText("Confirmar simulação").click();
  await expect(page.locator(".chosenMethod")).toContainText("Boleto bancário");
  await page.goBack();
  await expect(page).toHaveURL(/#presente$/);
  await expect(gift.getByLabel("Nome na capa")).toHaveValue("Clarice");
});

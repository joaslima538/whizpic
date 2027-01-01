import { test, expect } from "@playwright/test";

for (const [label, action, width] of [
  ["Pix", "Simular aprovação", 390],
  ["Boleto bancário", "Simular vencimento", 320],
  ["Cartão de crédito", "Simular recusa", 1366],
]) {
  test("E5 • " + label + " em " + width, async ({ page }, info) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#teste-checkout");
    await page.getByText("Testar checkout com Lia").click();
    const shop = page.locator(".shop");
    await expect(shop.locator(".orderTotal")).toContainText("132,90", {
      timeout: 10000,
    });
    await shop.getByRole("button", { name: /Capa comum/ }).click();
    await shop.getByLabel("Aumentar quantidade").click();
    await shop.getByRole("radio", { name: /^Expressa/ }).click();
    await expect(shop.locator(".orderTotal")).toContainText("208,70");
    await shop.getByLabel("Cupom", { exact: true }).fill("magia10");
    await shop.getByText("Aplicar", { exact: true }).click();
    await expect(shop.locator(".orderTotal")).toContainText("190,72");
    if (width === 320) {
      await shop.getByRole("button", { name: /PDF digital/ }).click();
      await expect(shop.locator(".orderTotal")).toContainText("35,10");
      await expect(shop.getByLabel("CEP de entrega")).toHaveCount(0);
    }
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(await overflow()).toBeLessThan(2);
    await shop.getByText("Continuar para pagamento").click();
    await shop.getByRole("radio", { name: new RegExp("^" + label) }).click();
    if (width === 1366) await shop.getByLabel(/Parcelamento/).selectOption("3");
    await shop.getByText("Gerar pedido de teste").click();
    await expect(shop.getByText("Como quer pagar?")).toBeVisible();
    for (const c of await shop.getByRole("checkbox").all()) await c.check();
    await shop.screenshot({ path: info.outputPath("payment.png") });
    expect(await overflow()).toBeLessThan(2);
    await shop.getByText("Gerar pedido de teste").click();
    await expect(shop.getByText("Aguardando pagamento")).toBeVisible({
      timeout: 10000,
    });
    if (label === "Pix")
      await expect(shop.getByAltText("QR Code Pix de teste")).toBeVisible();
    if (width !== 1366)
      await expect(shop.locator("textarea")).toHaveValue(/^WHIZPIC-TESTE/);
    await shop.screenshot({ path: info.outputPath("pending.png") });
    expect(await overflow()).toBeLessThan(2);
    await shop.getByText(action).click();
    const finalTitle =
      label === "Pix"
        ? "Pagamento confirmado!"
        : width === 320
          ? "Pagamento expirado"
          : "Pagamento recusado";
    await expect(shop.getByRole("heading", { name: finalTitle })).toBeVisible();
    await shop.screenshot({ path: info.outputPath("outcome.png") });
    if (label === "Pix") {
      await shop.getByText("Abrir Meus livros").click();
      await expect(page.locator(".cloudOpen")).toContainText("Livro completo");
      await page.locator(".cloudOpen").click();
      await expect(page.getByLabel("Folhear livro")).toHaveValue("12");
    } else {
      await shop.getByText("Tentar novamente").click();
      await expect(shop.getByText("Escolha seu livro")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
test("E5 • administrador altera preços, cupons e textos no painel", async ({
  page,
}) => {
  await page.goto("/#/admin/settings");
  await page.getByLabel("Código administrativo").fill("local-e2e-admin");
  await page.getByText("Entrar no painel").click();
  const shop = page.locator(".shopSettings");
  await shop.getByLabel("Máximo de parcelas").fill("5");
  await shop.getByLabel("Capa comum").fill("93.40");
  await shop.getByText("Adicionar cupom").click();
  await shop.getByLabel("Código").last().fill("FESTA");
  await shop.getByLabel("Validade").last().fill("2098-03-01");
  await shop
    .getByLabel("Lembrete autorizado")
    .fill("Ficou uma história esperando por você.");
  await shop.getByText("Salvar checkout").click();
  await expect(shop.getByText("Checkout salvo.")).toBeVisible();
  await page.reload();
  await expect(shop.getByLabel("Capa comum")).toHaveValue("93.40");
  await expect(shop.getByLabel("Código").last()).toHaveValue("FESTA");
});

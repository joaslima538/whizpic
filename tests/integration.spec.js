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

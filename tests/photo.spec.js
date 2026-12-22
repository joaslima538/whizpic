import { test, expect } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPilotServer } from "../server/index.mjs";
import { createEngine } from "../server/engine.mjs";

async function visit(page, request) {
  const dataDirectory = await mkdtemp(join(tmpdir(), "photo-test-"));
  const engine = createEngine("test-only", request);
  const server = createPilotServer({
    studioSessions: true,
    engine,
    dataDirectory,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  return async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(dataDirectory, { recursive: true, force: true, maxRetries: 3 });
  };
}

async function choose(page, label, file) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: label, exact: true }).click();
  await (await chooser).setFiles(file);
}

test("Foto na página inicial, apenas Realismo, comparar e baixar", async ({
  page,
}, testInfo) => {
  const edits = [];
  const stop = await visit(page, async (url, { body }) => {
    const prompt = body.get("prompt");
    const style = prompt.includes("guia de animação 3D") ? "3d" : "realista";
    edits.push({
      style,
      url,
      prompt,
      source: body.get("image[]"),
      references: body.getAll("image[]"),
      quality: body.get("quality"),
      fidelity: body.get("input_fidelity"),
    });
    const jpg = await readFile(
      "public/art/sample-" + style + "-1.webp",
      "base64",
    );
    return Response.json({ data: [{ b64_json: jpg }] });
  });
  try {
    const uploads = [];
    page.on("request", (req) => {
      if (req.method() === "POST") uploads.push(req.postDataJSON());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath("inicio.png") });
    await expect(
      page.getByRole("button", { name: "3D", exact: true }),
    ).toHaveCount(0);
    await choose(page, "Enviar foto", "public/art/portrait-0.webp");
    const button = page.getByRole("button", {
      name: "Gerar prévia em Realismo",
    });
    await expect(button).toBeDisabled();
    await page.getByRole("checkbox").check();
    await choose(page, "Trocar foto", "public/art/portrait-0.webp");
    await expect(button).toBeDisabled();
    await expect(page.getByAltText("Foto selecionada")).toBeVisible();
    await page.getByRole("button", { name: "Enquadrar rosto" }).click();
    await page.getByRole("dialog").getByRole("slider").press("End");
    await page.locator("canvas").press("ArrowLeft");
    await page.getByText("Usar recorte").click();
    await expect(page.getByAltText("Foto selecionada")).toBeVisible();
    expect(uploads).toHaveLength(0);
    await page.getByRole("checkbox").check();
    await page.screenshot({ path: testInfo.outputPath("consent.png") });
    await button.click();
    await expect(page.getByText(/Prévia pronta!/)).toBeVisible({
      timeout: 12000,
    });
    expect(uploads).toHaveLength(1);
    expect(uploads[0].consent).toBe(true);
    expect(edits).toHaveLength(1);
    for (const edit of edits) {
      expect(edit.url).toBe("https://api.openai.com/v1/images/edits");
      expect(edit.source.type).toBe("image/jpeg");
      expect(
        Buffer.from(await edit.source.arrayBuffer()).toString("base64"),
      ).toBe(uploads[0].photo.split(",")[1]);
      expect(edit.fidelity).toBe("high");
    }
    expect(uploads[0].styles).toEqual(["realista"]);
    expect(edits[0].style).toBe("realista");
    expect(edits[0].quality).toBe("high");
    expect(edits[0].prompt).toContain("distância entre os olhos");
    expect(edits[0].references).toHaveLength(1);
    await expect(page.locator(".photoStyles button")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("resultado.png") });
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Ver de perto" }).click();
    await expect(dialog.locator(".photoResult")).toHaveAttribute(
      "data-zoomed",
      "true",
    );
    await dialog.getByRole("button", { name: "Ver tudo" }).click();
    const download = page.waitForEvent("download");
    await dialog.getByRole("link", { name: "Baixar Realismo" }).click();
    expect((await download).suggestedFilename()).toBe("whizpic-realista.jpg");
    const selectedImage = await dialog
      .getByAltText("Prévia Realismo")
      .getAttribute("src");
    await dialog.getByText("Simular pedido").click();
    const checkout = page.locator(".checkout");
    await expect(checkout.locator(".jacket img")).toHaveAttribute(
      "src",
      selectedImage,
    );
    await expect(checkout.locator(".orderPreview")).toContainText("Realismo");
    await checkout.getByLabel("Nome da criança").fill("Tomás");
    await checkout.getByText("Ir para o checkout").click();
    await expect(checkout.locator(".letter")).toContainText("Para Tomás");
    await checkout.getByText("Confirmar simulação").click();
    await expect(checkout.locator(".jacketTitle")).toContainText("Tomás");
    await checkout.getByText("Voltar à prévia").click();
    await expect(dialog.getByAltText("Prévia Realismo")).toHaveAttribute(
      "src",
      selectedImage,
    );
    expect(uploads).toHaveLength(1);
    await dialog.getByText("Ver foto").click();
    await expect(dialog.getByAltText("Foto original")).toBeVisible();
    await dialog.getByText("Apagar e fechar").click();
    await expect(dialog).toHaveCount(0);

    expect(new URL(page.url()).hash).toBe("");
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  } finally {
    await stop();
  }
});

test("Falha permite repetir a prévia em Realismo", async ({ page }) => {
  let attempts = 0;
  const stop = await visit(page, async (url, { body }) => {
    if (attempts++ === 0) return Response.json({ error: {} }, { status: 500 });
    return Response.json({
      data: [
        {
          b64_json: await readFile(
            "public/art/sample-realista-1.webp",
            "base64",
          ),
        },
      ],
    });
  });
  try {
    const batches = [];
    page.on("request", (req) => {
      if (req.method() === "POST") batches.push(req.postDataJSON().styles);
    });
    await choose(page, "Testar com minha foto", "public/art/portrait-0.webp");
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Gerar prévia em Realismo" })
      .click();

    await page.getByText("Tentar Realismo de novo").click();
    await expect(page.getByText(/Prévia pronta!/)).toBeVisible({
      timeout: 12000,
    });
    expect(batches).toEqual([["realista"], ["realista"]]);
  } finally {
    await stop();
  }
});

test("Bloqueia fotos inválidas e informa quando o serviço não está disponível", async ({
  page,
}) => {
  await page.goto("/");
  await choose(page, "Enviar foto", "assets/piloto/face-realista.webp");
  await expect(page.getByRole("alert")).toContainText("pequena demais");
  await choose(page, "Escolher outra foto", "public/art/portrait-0.webp");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Gerar prévia em Realismo" }).click();
  await expect(page.getByRole("alert")).toContainText("indisponível");
  await expect(page.getByText("Baixar Realismo")).toHaveCount(0);
});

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
    adminCode: "photo-local-admin",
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
    await choose(page, "Testar com minha foto", "public/art/portrait-0.webp");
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
  await choose(
    page,
    "Testar com minha foto",
    "assets/piloto/face-realista.webp",
  );
  await expect(page.getByRole("alert")).toContainText("pequena demais");
  await choose(page, "Escolher outra foto", "public/art/portrait-0.webp");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Gerar prévia em Realismo" }).click();
  await expect(page.getByRole("alert")).toContainText("indisponível");
  await expect(page.getByText("Baixar Realismo")).toHaveCount(0);
});

test("Livro na landing · foto, aprovação, duas cenas, checkout e estante privada", async ({
  page,
}, testInfo) => {
  const edits = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stop = await visit(page, async (url, { body }) => {
    if (url.endsWith("/images/edits")) {
      edits.push(body);
      const file = body.get("image[]");
      return Response.json({
        data: [
          {
            b64_json: Buffer.from(await file.arrayBuffer()).toString("base64"),
          },
        ],
      });
    }
    const operation = JSON.parse(body).text.format.name;
    const value =
      operation === "whizpic_reference"
        ? {
            usable: true,
            issue: "",
            appearance: "Cabelo castanho",
            signature: "Sardas",
          }
        : {
            issues: [],
            critical: false,
            composition: true,
            faces: [
              {
                id: "P1",
                visible: true,
                eyes: true,
                hair: true,
                skin: true,
                features: true,
              },
            ],
          };
    return Response.json({
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(value) }] },
      ],
    });
  });
  try {
    const form = page.locator("#criar");
    await choose(page, "Enviar foto", "public/art/portrait-0.webp");
    await expect(page).toHaveURL(/#criar$/);
    await expect(form.getByAltText("Foto selecionada")).toBeVisible();
    await form.getByLabel("Nome da criança").fill("Luísa");
    await form.getByLabel("Escolha a história").selectOption("shelf-1");
    await expect(form.getByText("Criar personagem")).toBeDisabled();
    await form.getByLabel("Seu nome", { exact: true }).fill("Teste");
    await form.getByLabel("Seu e-mail").fill("teste@example.org");
    await form.getByLabel("WhatsApp com DDD").fill("11900000000");
    await form.getByRole("checkbox").check();
    for (const width of [320, 390, 1366]) {
      await page.setViewportSize({ width, height: 860 });
      await expect(form).toBeInViewport();
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await form.screenshot({
        path: testInfo.outputPath("form-" + width + ".png"),
      });
    }
    await form.getByText("Criar personagem").click();
    await expect(form.getByText("Gerar minha capa")).toBeDisabled();
    await form.getByRole("checkbox").check();
    await page.setViewportSize({ width: 390, height: 850 });
    await form.screenshot({ path: testInfo.outputPath("portrait.png") });
    await form.getByText("Gerar minha capa").click();
    const approve = form.getByText("Aprovar capa e gerar 2 páginas");
    await expect(approve).toBeVisible({ timeout: 15000 });
    expect(edits).toHaveLength(2);
    const cover = await form.locator(".makerSpread img").getAttribute("src");
    await expect(form.locator("h3")).toContainText(
      "Luísa em O Vale dos Dinossauros",
    );
    await approve.click();
    await expect(form.getByText("Abrir Meus livros")).toBeVisible({
      timeout: 15000,
    });
    expect(edits).toHaveLength(4);
    for (const edit of edits.slice(2)) {
      expect(edit.getAll("image[]")).toHaveLength(edit === edits[2] ? 4 : 3);
      expect(edit.get("quality")).toBe("high");
      expect(edit.get("input_fidelity")).toBe("high");
    }
    await form.getByText("Página 1", { exact: true }).click();
    await expect(form.locator(".makerSpread")).toContainText(
      "Luísa achou uma pedra",
    );
    await form.getByText("Página 2", { exact: true }).click();
    await expect(form.locator(".makerSpread")).toContainText(
      "Até aquele dia, Luísa",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await form.screenshot({ path: testInfo.outputPath("pages.png") });

    await expect(form.getByText("Abrir Meus livros")).toBeVisible();
    await form.getByText("Escolher formato e comprar").click();
    await expect(page.locator(".checkout .jacket img")).toHaveAttribute(
      "src",
      cover,
    );
    await page.getByText("PDF digital", { exact: true }).click();
    await page.getByText("Continuar para pagamento").click();
    await page.getByText("Preencher comprador de teste").click();
    await expect(page.getByLabel("CPF", { exact: true })).toHaveValue(
      "529.982.247-25",
    );
    await page.keyboard.press("Escape");
    await expect(form.locator(".makerSpread")).toContainText(
      "Até aquele dia, Luísa",
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Meus livros", exact: true })
      .first()
      .click();
    await page.getByText("Para Luísa").click();
    await form.getByText("Página 1", { exact: true }).click();
    await expect(form.locator(".makerSpread")).toContainText("Luísa achou");
    expect(edits).toHaveLength(4);
    await form.getByText("Escolher formato e comprar").click();
    const checkout = page.locator(".shop");
    await checkout.getByText("PDF digital", { exact: true }).click();
    await checkout.getByText("Continuar para pagamento").click();
    await checkout.getByText("Preencher comprador de teste").click();
    for (const c of await checkout.getByRole("checkbox").all()) await c.check();
    await checkout.getByText("Gerar pedido de teste").click();
    await expect(checkout.getByText("Aguardando pagamento")).toBeVisible();
    await expect(checkout.getByText("Simular aprovação")).toHaveCount(0);
    const manager = await page.context().newPage();
    await manager.goto(new URL("/#/admin/production", page.url()).href);
    await manager.getByLabel("Código administrativo").fill("photo-local-admin");
    await manager.getByText("Entrar no painel").click();
    manager.on("dialog", (d) => d.accept());
    await manager.getByText("Confirmar teste", { exact: true }).click();
    await expect(manager.locator(".familyQueue")).toContainText(
      "Simulação · Confirmado",
    );
    await manager.close();
    await page.bringToFront();
    await expect(checkout.getByText("Pagamento confirmado!")).toBeVisible({
      timeout: 16000,
    });
    await expect.poll(() => edits.length, { timeout: 30000 }).toBe(14);
    await checkout.getByText("Abrir Meus livros").click();
    await expect(page.locator(".cloudOpen")).toContainText(
      "Pagamento de teste confirmado",
    );
    expect(errors).toEqual([]);
  } finally {
    await stop();
  }
});

test("Dois personagens · ângulo extra, aprovação independente e troca de um retrato", async ({
  page,
}) => {
  const totals = [];
  const stop = await visit(page, async (url, { body }) => {
    if (url.endsWith("/images/edits")) {
      totals.push(body.getAll("image[]").length);
      const data = await body.get("image[]").arrayBuffer();
      return Response.json({
        data: [{ b64_json: Buffer.from(data).toString("base64") }],
      });
    }
    const profile = {
      usable: true,
      issue: "",
      appearance: "Olhos castanhos",
      signature: "Cachos",
    };
    return Response.json({
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(profile) }] },
      ],
    });
  });
  try {
    await page.setViewportSize({ width: 320, height: 760 });
    await choose(page, "Enviar foto", "public/art/portrait-0.webp");
    const form = page.locator("#criar");
    await form.getByText("Crie do Zero", { exact: true }).click();
    await form
      .locator("textarea")
      .fill("Uma aventura na praia em busca de uma concha.");
    await form.getByLabel("Nome da criança").fill("Lia");
    await form
      .getByLabel("Outro ângulo da criança")
      .setInputFiles("public/art/hero-realista.webp");
    await form.getByText(/Incluir outro/).click();
    await form.getByLabel("Nome do acompanhante").fill("Theo");
    await form
      .getByLabel("Foto do acompanhante")
      .setInputFiles("public/art/portrait-1.webp");
    await expect(form.getByAltText("Foto do acompanhante")).toBeVisible();
    await form.getByLabel("Seu nome", { exact: true }).fill("Teste");
    await form.getByLabel("Seu e-mail").fill("teste@example.org");
    await form.getByLabel("WhatsApp com DDD").fill("11900000000");
    await form.getByRole("checkbox").check();
    await form.getByText("Criar personagem").click();
    const approve = form.getByText("Gerar minha capa");
    await form.getByLabel(/Reconheço Lia/).check();
    await expect(approve).toBeDisabled();
    await form.getByLabel(/Reconheço Theo/).check();
    await expect(approve).toBeEnabled();
    await form.getByText("Refazer retrato de Theo").click();
    await expect(form.getByLabel(/Reconheço Theo/)).not.toBeChecked();
    await expect(form.getByLabel(/Reconheço Lia/)).toBeChecked();
    await expect(approve).toBeDisabled();
    expect(totals).toEqual([2, 1, 1]);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(320);
  } finally {
    await stop();
  }
});

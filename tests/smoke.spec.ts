import { test, expect, type Page } from "@playwright/test";

/** Gera um roteiro longo (~800 palavras) para testar a rolagem. */
function longScriptText(): string {
  const sentence =
    "Olá, seja muito bem-vindo a mais um vídeo da Performance IDM. Hoje vamos falar sobre tráfego pago, métricas de vaidade e como transformar cliques em receita de verdade para o seu negócio. ";
  const paragraph = sentence.repeat(12);
  return Array.from({ length: 6 }, (_, i) => `Parágrafo ${i + 1}.\n\n${paragraph}`).join("\n\n");
}

async function createScriptViaUI(page: Page, title: string, content: string) {
  await page.goto("/");
  await page.getByTestId("btn-new-script").click();
  await expect(page.getByTestId("script-title")).toBeVisible();
  await page.getByTestId("script-title").fill(title);
  await page.getByTestId("script-content").fill(content);
  // Aguarda o autosave (debounce de 800 ms).
  await expect(page.getByTestId("save-status")).toContainText("Salvo", { timeout: 8000 });
}

test.describe("Performance Teleprompter — smoke", () => {
  test("home carrega e não tem overflow horizontal", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Meus roteiros" })).toBeVisible();
    await expect(page.getByTestId("btn-new-script")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("criar roteiro, editar com autosave e ver na home", async ({ page }) => {
    await createScriptViaUI(page, "Roteiro de teste", "Olá mundo, este é um roteiro de teste.");
    await page.goto("/");
    await expect(page.getByTestId("script-list")).toContainText("Roteiro de teste");
    // Pesquisa
    await page.getByTestId("search-scripts").fill("teste");
    await expect(page.getByTestId("script-list")).toContainText("Roteiro de teste");
    await page.getByTestId("search-scripts").fill("zzz-nada");
    await expect(page.getByTestId("script-list")).toHaveCount(0);
  });

  test("teleprompter: rolagem avança de fato ao iniciar", async ({ page }) => {
    await createScriptViaUI(page, "Roteiro longo", longScriptText());
    await page.getByTestId("btn-start-prompter").click();
    await expect(page.getByTestId("teleprompter")).toBeVisible();
    await expect(page.getByTestId("prompter-scroll")).toBeVisible();

    const scrollEl = page.getByTestId("prompter-scroll");
    const before = await scrollEl.evaluate((el) => el.scrollTop);
    expect(before).toBe(0);

    // Acelera para a rolagem ser visível no teste.
    await page.getByTestId("wpm-slider").fill("300");
    await page.getByTestId("btn-play-pause").click();
    await page.waitForTimeout(3000);
    const after = await scrollEl.evaluate((el) => el.scrollTop);
    expect(after).toBeGreaterThan(50);

    // Progresso e tempo decorrido avançam.
    await expect(page.getByTestId("progress-label")).not.toContainText("0%");
    await expect(page.getByTestId("elapsed-label")).not.toContainText("00:00");

    // Pausar congela a rolagem.
    await page.getByTestId("btn-play-pause").click();
    const paused1 = await scrollEl.evaluate((el) => el.scrollTop);
    await page.waitForTimeout(1200);
    const paused2 = await scrollEl.evaluate((el) => el.scrollTop);
    expect(paused2).toBe(paused1);

    // Atalho Espaço retoma; R reinicia.
    await page.keyboard.press("Space");
    await page.waitForTimeout(1200);
    const resumed = await scrollEl.evaluate((el) => el.scrollTop);
    expect(resumed).toBeGreaterThan(paused2);
    await page.keyboard.press("r");
    await page.waitForTimeout(500);
    const restarted = await scrollEl.evaluate((el) => el.scrollTop);
    expect(restarted).toBeLessThan(resumed);

    // Ajustes abrem e mudam o tamanho da fonte.
    await page.getByTestId("btn-toggle-settings").click();
    await expect(page.getByTestId("settings-panel")).toBeVisible();
    await page.getByTestId("setting-font-size").fill("60");
    await page.waitForTimeout(300);
  });

  test("página de gravação carrega e trata câmera ausente com mensagem", async ({ page }) => {
    await createScriptViaUI(page, "Roteiro gravação", longScriptText());
    await page.goto("/");
    await page.getByTestId("script-list").getByText("● Gravar").first().click();
    await expect(page.getByTestId("recorder")).toBeVisible({ timeout: 10000 });
    // No Chromium headless sem câmera, deve aparecer a mensagem de erro
    // OU o preview — o importante é não quebrar a página.
    await expect(page.getByTestId("btn-record-play-pause")).toBeVisible();
    // A câmera (mesmo sem stream) ocupa a tela inteira — não pode ser um
    // traço horizontal: o preview cobre praticamente toda a viewport.
    const vp = page.viewportSize()!;
    const box = await page.getByTestId("camera-preview").boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(vp.width - 2);
    expect(box!.height).toBeGreaterThanOrEqual(vp.height - 2);
    // O fundo do teleprompter é transparente no modo gravação: o texto
    // flutua sobre a câmera em vez de cobri-la com um bloco preto.
    const teleBg = await page
      .getByTestId("teleprompter")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(["rgba(0, 0, 0, 0)", "transparent"]).toContain(teleBg);
    // Ocultar o dock deixa a tela limpa; mostrar traz os controles de volta.
    await page.getByTestId("btn-hide-dock").click();
    await expect(page.getByTestId("btn-show-dock")).toBeVisible();
    await expect(page.getByTestId("btn-record-play-pause")).toBeHidden();
    await page.getByTestId("btn-show-dock").click();
    await expect(page.getByTestId("btn-record-play-pause")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("PWA: manifest válido e service worker presente", async ({ page }) => {
    const res = await page.request.get("/manifest.webmanifest");
    expect(res.ok()).toBeTruthy();
    const manifest = await res.json();
    expect(manifest.name).toContain("Teleprompter");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    const icon = await page.request.get("/icons/icon-192.png");
    expect(icon.ok()).toBeTruthy();
    const sw = await page.request.get("/sw.js");
    expect(sw.ok()).toBeTruthy();
  });

  test("login mostra formulário e permite continuar sem conta", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/login/);
    // Com o Supabase configurado, a tela mostra o formulário de login
    // e o link para usar sem conta (modo local).
    await expect(page.getByTestId("login-email")).toBeVisible();
    await expect(page.getByText("Continuar sem entrar (modo local)")).toBeVisible();
    await page.getByText("Continuar sem entrar (modo local)").click();
    await expect(page).toHaveURL(/\/$/);
  });
});

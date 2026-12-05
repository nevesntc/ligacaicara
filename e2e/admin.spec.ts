import { expect, test, type Page } from "@playwright/test";
import { ADMIN, expectSaved, login } from "./helpers";

/**
 * Fluxo completo do organizador em uma categoria nova:
 * duplas → grupo → jogos → placares → mata-mata → campeã no site público.
 * Usa os atletas pagos criados por `npm run db:seed-demo`.
 */
test.describe.configure({ mode: "serial" });

async function saveFirstOpenMatch(page: Page, url: string, scores: [string, string]) {
  await page.goto(url);
  const forms = page.locator("form").filter({ has: page.getByRole("button", { name: "Salvar jogo" }) });
  const count = await forms.count();
  for (let i = 0; i < count; i++) {
    const form = forms.nth(i);
    const status = await form.locator("select[name=status]").inputValue();
    const a = await form.locator("select[name=pairAId]").inputValue();
    const b = await form.locator("select[name=pairBId]").inputValue();
    if (status === "finished" || !a || !b) continue;
    await form.getByLabel("Placar A").fill(scores[0]);
    await form.getByLabel("Placar B").fill(scores[1]);
    await form.locator("select[name=status]").selectOption("finished");
    await form.getByRole("button", { name: "Salvar jogo" }).click();
    await expect(form.locator("p[role=status]")).toHaveText("Salvo!");
    return true;
  }
  return false;
}

test("admin monta a categoria do zero até a campeã", async ({ page }) => {
  test.setTimeout(180_000);
  page.on("dialog", (d) => d.accept());
  await login(page, ADMIN.email, ADMIN.password);
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await page.waitForURL(/\/admin\/categorias\//);
  const base = page.url().split("?")[0];

  // 1. Duplas (4) a partir dos atletas pagos
  for (let i = 0; i < 4; i++) {
    await page.locator("select[name=player1RegistrationId]").selectOption({ index: 1 });
    await page.locator("select[name=player2RegistrationId]").selectOption({ index: 2 });
    await page.getByRole("button", { name: "Criar dupla" }).click();
    // Cada dupla tem 2 formulários com pairId (editar e remover).
    await expect(page.locator("input[name=pairId]")).toHaveCount((i + 1) * 2);
  }

  // 2. Grupo único e jogos
  await page.goto(`${base}?aba=grupos`);
  await page.getByPlaceholder("A", { exact: true }).fill("A");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await expectSaved(page);
  await page.getByRole("button", { name: "Distribuir" }).click();
  await expectSaved(page, "Duplas distribuídas nos grupos.");
  await page.getByRole("button", { name: /Gerar jogos/ }).click();
  await expectSaved(page, "Jogos da fase de grupos gerados.");

  // 3. Placar dos 6 jogos do grupo
  for (let i = 0; i < 6; i++) {
    expect(await saveFirstOpenMatch(page, `${base}?aba=jogos&fase=grupos`, ["18", String(5 + i)])).toBe(true);
  }

  // 4. Semifinal + 3º lugar + final
  await page.goto(`${base}?aba=chave`);
  await page.locator("select[name=size]").selectOption("4");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await expectSaved(page, "Chaveamento criado.");
  await page.getByRole("button", { name: "Preencher" }).click();
  await expectSaved(page, "Classificados colocados no mata-mata.");
  for (let i = 0; i < 4; i++) {
    expect(await saveFirstOpenMatch(page, `${base}?aba=jogos&fase=mata-mata`, ["18", "11"])).toBe(true);
  }

  // 5. Site público mostra a campeã e a classificação completa
  await page.goto("/categoria/misto-iniciante?aba=classificacao");
  await expect(page.getByText("Campeões · Misto Iniciante")).toBeVisible();
  await expect(page.getByText("Campeã", { exact: true })).toBeVisible();
  await expect(page.getByText("Vice-campeã", { exact: true })).toBeVisible();
  await expect(page.getByText("3º lugar", { exact: true })).toBeVisible();
});

import { expect, test } from "@playwright/test";
import { ADMIN, expectSaved, login } from "./helpers";

/**
 * Simulação interna do admin e cadastro de atletas pelo painel.
 * Roda depois de admin.spec.ts e eventos.spec.ts (usa Misto Iniciante e os atletas demo).
 */
test.describe.configure({ mode: "serial" });

const NEW_ATHLETE = { name: "Convidada Simulação", email: "convidada.sim@teste.local", password: "Convidada123" };
let simUrl = "";

test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await login(page, ADMIN.email, ADMIN.password);
});

test("admin cadastra um atleta com login próprio", async ({ page }) => {
  await page.goto("/admin/atletas");
  await page.getByText("+ Cadastrar atleta").click();
  const form = page.locator("form", { has: page.getByRole("button", { name: "Cadastrar atleta" }) });
  await form.locator("input[name=name]").fill(NEW_ATHLETE.name);
  await form.locator("input[name=email]").fill(NEW_ATHLETE.email);
  await form.locator("input[name=password]").fill(NEW_ATHLETE.password);
  await form.locator("input[name=confirmPassword]").fill(NEW_ATHLETE.password);
  await form.getByRole("button", { name: "Cadastrar atleta" }).click();
  await expectSaved(page, /Conta de Convidada Simulação criada/);

  // E-mail repetido é recusado.
  await form.locator("input[name=name]").fill(NEW_ATHLETE.name);
  await form.locator("input[name=email]").fill(NEW_ATHLETE.email);
  await form.locator("input[name=password]").fill(NEW_ATHLETE.password);
  await form.locator("input[name=confirmPassword]").fill(NEW_ATHLETE.password);
  await form.getByRole("button", { name: "Cadastrar atleta" }).click();
  await expect(page.getByText("Já existe uma conta com este e-mail.")).toBeVisible();
});

test("a conta criada pelo admin entra no site", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, NEW_ATHLETE.email, NEW_ATHLETE.password);
  await expect(page).toHaveURL(/\/minha-conta/);
  await context.close();
});

test("admin monta a simulação com qualquer atleta, sorteia grupos e mata-mata", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/admin");
  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await page.waitForURL(/\/admin\/categorias\//);
  await page.getByRole("button", { name: /(Criar|Abrir) simulação/ }).click();
  await expect(page.getByText("Só o admin vê esta tela.")).toBeVisible();
  simUrl = page.url().split("?")[0];

  // Atleta que não pagou e nem se inscreveu pode entrar na simulação.
  const create = page.locator("form", { has: page.getByRole("button", { name: "Criar dupla" }) });
  const p1 = create.locator("select[name=player1UserId]");
  await expect(p1.locator("option", { hasText: NEW_ATHLETE.name })).toHaveCount(1);
  const newId = await p1.locator("option", { hasText: NEW_ATHLETE.name }).getAttribute("value");
  await p1.selectOption(newId!);
  await create.locator("select[name=player2UserId]").selectOption({ index: 1 });
  await create.getByRole("button", { name: "Criar dupla" }).click();
  await expectSaved(page, "Dupla criada na simulação.");
  // Quem já está numa dupla sai da lista.
  await expect(p1.locator("option", { hasText: NEW_ATHLETE.name })).toHaveCount(0);

  for (let i = 0; i < 5; i++) {
    await p1.selectOption({ index: 1 });
    await create.locator("select[name=player2UserId]").selectOption({ index: 2 });
    await create.getByRole("button", { name: "Criar dupla" }).click();
    await expect(page.locator("input[name=pairId]")).toHaveCount((i + 2) * 2);
  }

  // Sorteio da fase de grupos: 6 duplas em 2 grupos de 3, 6 jogos.
  await page.goto(`${simUrl}?aba=grupos`);
  await page.locator("input[name=groupCount]").fill("2");
  await page.getByRole("button", { name: /Sortear grupos/ }).click();
  await expectSaved(page, "Sorteio feito: 2 grupo(s) A (3), B (3) e 6 jogos gerados.");
  await expect(page.getByRole("heading", { name: "Grupo A" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Grupo B" })).toBeVisible();

  // Mata-mata pelos grupos: 2 de cada grupo = semifinal.
  await page.goto(`${simUrl}?aba=chave`);
  await page.locator("input[name=perGroup]").fill("2");
  await page.getByRole("button", { name: "Gerar mata-mata" }).click();
  await expectSaved(page, /Mata-mata de 4 criado com 4 classificados/);
  await expect(page.getByText("1º A").first()).toBeVisible();

  // Chave direta com 6 duplas: chave de 8 com 2 BYEs, que avançam sozinhos.
  await page.getByRole("button", { name: "Sortear chave" }).click();
  await expectSaved(page, "Chave de 8 sorteada com 6 duplas (2 BYE).");
  await expect(page.getByText("BYE").first()).toBeVisible();
});

test("nada da simulação aparece no site nem no painel oficial", async ({ page }) => {
  // Página pública da categoria real não tem a atleta da simulação.
  await page.goto("/categoria/misto-iniciante?aba=duplas");
  await expect(page.getByRole("heading", { name: "Misto Iniciante" })).toBeVisible();
  await expect(page.getByText("Convidada", { exact: false })).toHaveCount(0);

  // A categoria aparece uma vez só no evento e no resumo do painel.
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: /Misto Iniciante/ })).toHaveCount(1);

  // O endereço interno da simulação não existe no site.
  const simId = simUrl.split("/").pop();
  const res = await page.goto(`/categoria/simulacao-${simId}`);
  expect(res?.status()).toBe(404);
});

test("admin inscreve atleta como pago por fora e ele pode formar dupla oficial", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await page.waitForURL(/\/admin\/categorias\//);
  const enroll = page.locator("form", { has: page.getByRole("button", { name: "Inscrever", exact: true }) });
  const option = enroll.locator("option", { hasText: NEW_ATHLETE.email });
  await enroll.locator("select[name=userId]").selectOption((await option.getAttribute("value"))!);
  await enroll.getByRole("button", { name: "Inscrever", exact: true }).click();
  await expectSaved(page, `${NEW_ATHLETE.name} inscrito(a) como pago(a) por fora.`);
  const create = page.locator("form", { has: page.getByRole("button", { name: "Criar dupla" }) });
  await expect(create.locator("select[name=player1RegistrationId] option", { hasText: NEW_ATHLETE.name })).toHaveCount(1);
});

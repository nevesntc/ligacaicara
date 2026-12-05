import { expect, test } from "@playwright/test";
import { ADMIN, expectSaved, formMessage, login } from "./helpers";

/**
 * Vários eventos (criar, renomear, arquivar, excluir) e remoção de atletas pelo
 * painel. Roda depois de admin.spec.ts, que monta as duplas de Misto Iniciante.
 */
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await login(page, ADMIN.email, ADMIN.password);
});

test("admin cria, renomeia, arquiva e exclui um evento", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/admin/eventos");
  await page.getByText("+ Novo evento").click();
  await page.locator("input[name=name]").fill("Etapa Teste 2028");
  await page.locator("input[name=location]").fill("Praia Grande");
  await page.locator("input[name=city]").fill("Ubatuba - SP");
  await page.locator("input[name=startsOn]").fill("2028-03-10");
  await page.locator("input[name=endsOn]").fill("2028-03-11");
  await page.getByRole("button", { name: "Criar evento" }).click();
  await page.waitForURL(/\/admin\/eventos\/[0-9a-f-]{36}$/);
  const eventUrl = page.url();

  // Categoria com o mesmo nome de uma do outro evento: ganha endereço próprio.
  await page.getByText("+ Nova categoria").click();
  const newCategory = page.locator("details", { hasText: "+ Nova categoria" });
  await newCategory.locator("input[name=name]").fill("Misto Iniciante");
  await newCategory.locator("input[name=day]").fill("2028-03-10");
  await newCategory.locator("input[name=price]").fill("50,00");
  await newCategory.getByRole("button", { name: "Criar categoria" }).click();
  await expect(newCategory.locator("p[role=status]")).toHaveText("Salvo!");

  // Renomear o evento muda o endereço público.
  const eventForm = page.locator("form", { has: page.getByRole("button", { name: "Salvar evento" }) });
  await eventForm.locator("input[name=name]").fill("Etapa Verão 2028");
  await eventForm.getByRole("button", { name: "Salvar evento" }).click();
  // Mensagem do próprio formulário do evento (a da categoria ainda está na tela).
  await expect(eventForm.locator("p[role=status]")).toHaveText("Salvo!");

  // Site público: o evento principal continua em destaque e o novo aparece em "Outros eventos".
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Liga Caiçara FTV" })).toBeVisible();
  await page.getByRole("link", { name: /Etapa Verão 2028/ }).click();
  await expect(page).toHaveURL(/\/evento\/etapa-verao-2028$/);
  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await expect(page).toHaveURL(/\/categoria\/misto-iniciante-etapa-teste-2028/);
  await expect(page.getByText("Etapa Verão 2028")).toBeVisible();

  // Arquivar tira do site; reativar traz de volta.
  await page.goto(eventUrl);
  await page.getByRole("button", { name: "Arquivar evento" }).click();
  await expectSaved(page, /Evento arquivado/);
  expect((await page.request.get("/evento/etapa-verao-2028")).status()).toBe(404);
  await page.getByRole("button", { name: "Reativar evento" }).click();
  await expectSaved(page, "Evento reativado.");
  expect((await page.request.get("/evento/etapa-verao-2028")).status()).toBe(200);

  // Excluir exige digitar o nome.
  await page.locator("input[name=confirmName]").fill("outro nome");
  await page.getByRole("button", { name: "Excluir evento" }).click();
  await expect(formMessage(page).filter({ hasText: "digite o nome do evento" })).toBeVisible();
  await page.locator("input[name=confirmName]").fill("Etapa Verão 2028");
  await page.getByRole("button", { name: "Excluir evento" }).click();
  await page.waitForURL(/\/admin\/eventos$/);
  await expect(page.getByText("Etapa Verão 2028")).toHaveCount(0);
  expect((await page.request.get("/evento/etapa-verao-2028")).status()).toBe(404);
});

test("evento com inscrição paga não pode ser excluído", async ({ page }) => {
  await page.goto("/admin/eventos");
  await page.getByRole("link", { name: /Liga Caiçara FTV/ }).click();
  await page.locator("input[name=confirmName]").fill("Liga Caiçara FTV");
  await page.getByRole("button", { name: "Excluir evento" }).click();
  await expect(formMessage(page).filter({ hasText: /inscrição\(ões\) paga\(s\)/ })).toBeVisible();
});

test("cancelar inscrição tira o atleta da dupla; depois dá para excluir", async ({ page }) => {
  // Pega um atleta que está na primeira dupla de Misto Iniciante.
  await page.goto("/admin");
  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await page.waitForURL(/\/admin\/categorias\//);
  const pairName = await page.locator("input[aria-label='Nome da dupla']").first().inputValue();
  const athlete = `${pairName.split(" e ")[0]} Teste`;

  // Sem filtro de situação: o cartão continua na lista depois de cancelar.
  await page.goto("/admin/inscricoes");
  const card = page.locator("li", { hasText: athlete });
  await card.getByRole("button", { name: "Cancelar" }).click();
  await expectSaved(page, `retirado da dupla "${pairName}"`);
  // Excluir: o cartão some da lista.
  await card.getByRole("button", { name: "Excluir" }).click();
  await expect(page.locator("li", { hasText: athlete })).toHaveCount(0);

  // A dupla continua (com o nome e os jogos), esperando o substituto.
  await page.goto("/admin");
  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await expect(page.locator("input[aria-label='Nome da dupla']").first()).toHaveValue(pairName);
});

test("admin remove um atleta", async ({ page }) => {
  await page.goto("/admin/atletas?busca=Tiago");
  await expect(page.getByText("Tiago Teste")).toBeVisible();
  await page.getByRole("button", { name: "Remover atleta" }).click();
  // O cartão some da lista assim que a remoção termina.
  await expect(page.getByText("Tiago Teste")).toHaveCount(0);
  await page.goto("/admin/atletas?busca=Tiago");
  await expect(page.getByText("Tiago Teste")).toHaveCount(0);
  await expect(page.getByText("0 atleta(s)")).toBeVisible();
});

test("admin não faz inscrição: é só organizador", async ({ page }) => {
  await page.goto("/minha-conta/inscricao");
  await expect(page.getByRole("heading", { name: "Conta de organizador" })).toBeVisible();
});

test("atleta ainda não pago pode entrar em dupla, marcado como não pago", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("link", { name: /Misto Iniciante/ }).click();
  await page.waitForURL(/\/admin\/categorias\//);
  const create = page.locator("form", { has: page.getByRole("button", { name: "Criar dupla" }) });
  const p1 = create.locator("select[name=player1RegistrationId]");
  const unpaid = await p1.locator("option", { hasText: "NÃO PAGO" }).first().getAttribute("value");
  expect(unpaid).toBeTruthy();
  await p1.selectOption(unpaid!);
  const paidOption = await create.locator("select[name=player2RegistrationId] option").filter({ hasNotText: "NÃO PAGO" }).nth(1).getAttribute("value");
  await create.locator("select[name=player2RegistrationId]").selectOption(paidOption!);
  await create.getByRole("button", { name: "Criar dupla" }).click();
  await expectSaved(page, "Dupla criada.");
  await expect(page.getByText("não pago", { exact: true }).first()).toBeVisible();
});

import { expect, test } from "@playwright/test";
import { formMessage, login } from "./helpers";

const unique = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@teste.local`;

test("cadastro exige aceite da LGPD e leva para a inscrição", async ({ page }) => {
  const email = unique();
  await page.goto("/cadastro");
  await page.locator("input[name=name]").fill("Teste Automatizado");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill("senha12345");
  await page.locator("input[name=confirmPassword]").fill("senha12345");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/cadastro/); // checkbox obrigatório bloqueia o envio

  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/minha-conta\/inscricao/);

  const cookie = (await page.context().cookies()).find((c) => c.name === "lc_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
});

test("senha errada mostra mensagem genérica", async ({ page }) => {
  await page.goto("/entrar");
  await page.locator("input[name=email]").fill("ninguem@teste.local");
  await page.locator("input[name=password]").fill("senhaerrada1");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(formMessage(page)).toHaveText("E-mail ou senha incorretos.");
});

test("páginas protegidas exigem login", async ({ page }) => {
  await page.goto("/minha-conta");
  await expect(page).toHaveURL(/\/entrar\?next=(%2F|\/)minha-conta/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/entrar\?next=(%2F|\/)admin/);
});

test("atleta não acessa o painel do admin", async ({ page }) => {
  await login(page, "atleta2@teste.local", "Atleta1234");
  await expect(page).toHaveURL(/\/minha-conta/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/$/);
});

test("busca de parceiro encontra atleta cadastrado", async ({ page }) => {
  // atleta19 tem inscrição pendente, então ainda pode escolher a categoria
  await login(page, "atleta19@teste.local", "Atleta1234");
  await page.goto("/minha-conta/inscricao");
  await page.getByPlaceholder("Digite o nome do seu parceiro(a)").fill("Tiag");
  await page.getByRole("option").getByRole("button", { name: /Tiago Teste/ }).click();
  await expect(page.getByText("Atleta cadastrado ✓")).toBeVisible();
});

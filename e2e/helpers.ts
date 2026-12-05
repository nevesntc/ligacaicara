import { expect, type Page } from "@playwright/test";

export const ADMIN = {
  email: process.env.ADMIN_EMAIL ?? "admin@ligacaicara.test",
  password: process.env.ADMIN_PASSWORD ?? "SenhaForte123!",
};

export async function login(page: Page, email: string, password: string) {
  await page.goto("/entrar");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/entrar"));
}

/** Mensagem de sucesso/erro dos formulários. */
export const formMessage = (page: Page) => page.locator("p[role=status], p[role=alert]");

export async function expectSaved(page: Page, text: string | RegExp = "Salvo!") {
  await expect(page.locator("p[role=status]").filter({ hasText: text }).first()).toBeVisible();
}

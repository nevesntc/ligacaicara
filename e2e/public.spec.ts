import { expect, test } from "@playwright/test";

test("página inicial mostra o evento e as categorias", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Liga Caiçara/i);
  await expect(page.getByText("Praia do Arrastão").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Misto Iniciante/ })).toBeVisible();
});

test("categoria abre todas as abas sem erro", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/categoria/misto-iniciante");
  for (const tab of ["Grupos", "Chave", "Jogos", "Duplas", "Classificação"]) {
    await page.getByRole("link", { name: tab, exact: true }).click();
    await expect(page.getByRole("link", { name: tab, exact: true })).toHaveAttribute("aria-current", "page");
  }
  expect(errors).toEqual([]);
});

test("categoria inexistente dá 404", async ({ page }) => {
  const response = await page.goto("/categoria/nao-existe");
  expect(response?.status()).toBe(404);
});

test("cabeçalhos de segurança estão presentes", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

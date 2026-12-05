import { expect, test } from "@playwright/test";

test("página inicial mostra o evento e as categorias", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    /Liga Caiçara/i,
  );
  await expect(page.getByText("Praia do Arrastão").first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Misto Iniciante/ }),
  ).toBeVisible();
});

test("categoria troca abas e filtros na hora, sem nova requisição", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/categoria/misto-iniciante");
  await expect(
    page.getByRole("tablist", { name: "Seções da categoria" }),
  ).toBeVisible();

  // Depois que a página carrega, nada mais vai ao servidor ao trocar abas/filtros.
  const requests: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/categoria/"))
      requests.push(r.url());
  });

  for (const tab of ["Chave", "Jogos", "Duplas", "Classificação", "Grupos"]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await expect(
      page.getByRole("tab", { name: tab, exact: true }),
    ).toHaveAttribute("aria-selected", "true");
  }
  await expect(page).toHaveURL(/aba=grupos/);

  await page.getByRole("tab", { name: "Jogos", exact: true }).click();
  const finished = page.getByRole("button", {
    name: "Finalizados",
    exact: true,
  });
  await finished.click();
  await expect(finished).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/status=finalizados/);

  expect(requests).toEqual([]);
  expect(errors).toEqual([]);

  // O link com filtros abre direto no estado certo.
  await page.reload();
  await expect(
    page.getByRole("tab", { name: "Jogos", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("button", { name: "Finalizados", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("categoria inexistente dá 404", async ({ page }) => {
  const response = await page.goto("/categoria/nao-existe");
  expect(response?.status()).toBe(404);
});

test("cabeçalhos de segurança estão presentes", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
});

# Deploy (Cloudflare Workers) e CI/CD (GitHub Actions)

## Como funciona

```
PR aberto/atualizado ──► CI (lint, tipos, migrações num Postgres descartável, testes,
                         build, e2e no runtime da Cloudflare)
                          └─► migração no banco de TESTE ─► deploy no Worker "ligacaicara-preview"

push/merge na main ────► CI
                          └─► migração no banco de PRODUÇÃO ─► deploy no Worker "ligacaicara"
```

- Arquivos: `.github/workflows/deploy.yml` (orquestra), `.github/workflows/ci.yml`
  (checagens), `wrangler.jsonc` (configuração do Worker) e `open-next.config.ts`.
- O Next.js é empacotado para o Workers pelo [OpenNext](https://opennext.js.org/cloudflare)
  (`npm run cf:build`). O Worker fica com ~1,3 MB comprimido (limite do plano grátis: 3 MB).
- Os testes ponta a ponta do CI rodam no **mesmo runtime da produção** (workerd, via
  `wrangler dev`), sem precisar de conta na Cloudflare.
- Quem faz o deploy é o GitHub Actions. Não ligue o "deploy pelo Git" da Cloudflare,
  para o site só subir depois que o CI passou e o banco foi migrado.
- Até a variável `DEPLOY_ENABLED` existir, o CI roda normalmente e o deploy é pulado.

## Plano da Cloudflare: Free ou Paid?

| | Workers Free | Workers Paid (US$ 5/mês) |
| --- | --- | --- |
| CPU por acesso | **10 ms** | 30 s (padrão) |
| Acessos por dia | 100 mil | 10 milhões/mês inclusos |
| Uso comercial | permitido | permitido |

Medido no runtime da Cloudflare: uma página do torneio gasta cerca de 30 a 50 ms e
login/cadastro cerca de 75 ms (o hash de senha é lento de propósito, para proteger
as senhas). Tudo isso passa dos 10 ms do plano grátis, e a Cloudflare recusa o acesso
com o erro 1102 quando passa. **Para produção use o Workers Paid.** Dá para começar
no Free para testar e mudar depois sem mexer no código
(dash.cloudflare.com › Workers & Pages › Plans).

## Onde fica cada segredo

Regra: **o segredo fica onde ele é usado**, e nunca no código.

| Segredo | Onde | Por quê |
| --- | --- | --- |
| `DATABASE_URL` (Neon **pooled**, host com `-pooler`) | **Cloudflare** › Worker › Settings › Variables and Secrets, tipo *Secret* | o site usa em tempo de execução |
| `MERCADOPAGO_ACCESS_TOKEN` / `MERCADOPAGO_WEBHOOK_SECRET` | **Cloudflare**, tipo *Secret*. Worker `ligacaicara` = credenciais de **produção**; `ligacaicara-preview` = credenciais de **teste** | o site usa em tempo de execução |
| `APP_URL` | **Cloudflare**, tipo *Text* (ex.: `https://ligacaicara.SEU-SUBDOMINIO.workers.dev`, ou o seu domínio) | links de retorno e webhook |
| `SESSION_TTL_HOURS` | já vem `8` no `wrangler.jsonc` | configuração |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | **GitHub** › Environments `production` e `preview` | o Actions precisa para deployar |
| `DATABASE_URL` (produção) | **GitHub** › Environment `production` | o Actions roda as migrações antes do deploy |
| `DATABASE_URL` (teste) | **GitHub** › Environment `preview` | idem, no banco de teste |
| `DATABASE_URL_UNPOOLED` (opcional) | **GitHub**, nos dois environments | migração pela conexão direta do Neon (host sem `-pooler`), mais indicada |

Sobre repositório público:

- **Segredos do GitHub e da Cloudflare não ficam visíveis**, nem com o repositório
  público: são criptografados, ninguém consegue ler de volta (nem você), e o GitHub
  esconde o valor nos logs. PRs vindos de forks de estranhos não recebem segredos.
- O que fica visível num repositório público é o **código**. Para um site comercial,
  deixe o repositório **privado** (Settings › General › Danger Zone › Change visibility).
  O deploy é pelo Actions, então funciona igual; o GitHub dá 2.000 minutos/mês grátis
  de Actions em repositórios privados.

## Passo a passo (uma vez só)

### 1. Neon (banco)
1. A branch `production` do Neon é o banco de produção (já criada, com migrações,
   evento, categorias e o admin).
2. Para o ambiente de teste, crie uma branch `preview` (Branches › New branch, a partir
   da `production`). Copie as connection strings **pooled** (host com `-pooler`) e
   **direta** de cada branch.

### 2. Cloudflare
1. Crie a conta em <https://dash.cloudflare.com> (se ainda não tiver) e anote o
   **Account ID** (aparece na barra lateral de *Workers & Pages*, ou na URL do painel).
2. Crie o token da API em **My Profile › API Tokens › Create Token › modelo
   "Edit Cloudflare Workers"**. Em *Account Resources* escolha só a sua conta e em
   *Zone Resources* "All zones" (ou só o seu domínio). Esse é o `CLOUDFLARE_API_TOKEN`.
3. Os Workers `ligacaicara` e `ligacaicara-preview` são criados no primeiro deploy.
   Depois dele, em **Workers & Pages › ligacaicara › Settings › Variables and Secrets**,
   cadastre `DATABASE_URL`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`
   (tipo *Secret*) e `APP_URL` (tipo *Text*). Faça o mesmo no `ligacaicara-preview`
   com banco e Mercado Pago de **teste**.
   - Alternativa pelo terminal: `npx wrangler secret put DATABASE_URL` (e
     `--env preview` para o de teste).
   - O deploy usa `--keep-vars`, então o que você cadastra no painel não é apagado.
4. Domínio próprio (opcional): Worker › Settings › Domains & Routes › Add › Custom domain.
   Depois troque o `APP_URL` e a URL do webhook no Mercado Pago.

### 3. GitHub (segredos do Actions)
Em **github.com/nevesntc/ligacaicara › Settings › Environments**:

1. Crie o environment **`production`**. Em *Deployment branches*, escolha *Selected
   branches* e coloque só `main`. Adicione os secrets:
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL` (Neon production) e,
   opcional, `DATABASE_URL_UNPOOLED`.
   Opcional: *Required reviewers* = você, para aprovar cada deploy de produção.
2. Crie o environment **`preview`** com os mesmos secrets, mas com o banco de teste.
3. Em **Settings › Secrets and variables › Actions › Variables**, crie a variável
   `DEPLOY_ENABLED` = `true`. A partir daí os deploys começam.
4. Em **Settings › General › Default branch**, deixe `main` como padrão.

### 4. Primeiro deploy
1. Rode *Actions › CI/CD › Run workflow* na `main` (ou faça um push na `main`).
2. Cadastre as variáveis do Worker (passo 2.3) e rode de novo, ou só acesse o site:
   variáveis e secrets valem na hora, sem novo deploy.
3. No Mercado Pago, cadastre o webhook `https://SEU-DOMINIO/api/webhooks/mercadopago`
   (evento *Pagamentos*) e use a assinatura secreta em `MERCADOPAGO_WEBHOOK_SECRET`.
4. Entre em `/entrar` com o e-mail do admin e defina valores e horários das categorias.

## Testes

- `npm test` roda tudo. Testes de unidade ficam em `src/**/__tests__/*.test.ts`.
- Testes de integração (`*.int.test.ts`) usam um Postgres real em `TEST_DATABASE_URL`
  e são pulados se ela não existir. No CI é um Postgres descartável; localmente pode
  ser o Docker. **Nunca** aponte `TEST_DATABASE_URL` para produção.
- Testes ponta a ponta (Playwright, em `e2e/`), num banco vazio:
  - no runtime da Cloudflare (igual ao CI): `npm run ci:prepare-db`, crie o
    `.dev.vars` a partir do `.dev.vars.example`, `npm run cf:build` e
    `E2E_RUNTIME=workers npm run test:e2e`;
  - no Node (mais rápido para desenvolver): `npm run build` e `npm run test:e2e`.
  Se falharem no CI, o relatório fica em *Actions › execução › Artifacts › playwright-report*.
- Teste real com o Mercado Pago (sandbox): opcional. Cadastre o secret de repositório
  `MERCADOPAGO_TEST_ACCESS_TOKEN` (Settings › Secrets and variables › Actions) com a
  credencial de **teste** (`TEST-...`). Sem ele, esse teste é pulado.

## Rodar o Worker na sua máquina

```bash
cp .dev.vars.example .dev.vars   # ajuste os valores (banco local ou de teste)
npm run cf:preview               # build + wrangler dev em http://localhost:8787
```

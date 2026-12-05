# Deploy (Vercel) e CI/CD (GitHub Actions)

## Como funciona

```
PR aberto/atualizado ──► CI (lint, tipos, migrações num Postgres descartável, testes, build)
                          └─► migração no banco de PREVIEW ─► deploy de preview na Vercel (URL no PR)

push/merge na main ────► CI
                          └─► migração no banco de PRODUÇÃO ─► deploy de produção na Vercel
```

- Arquivos: `.github/workflows/deploy.yml` (orquestra) e `.github/workflows/ci.yml` (checagens).
- Quem faz o deploy é o GitHub Actions, usando a CLI da Vercel. O deploy automático
  da Vercel pelo Git fica desligado em `vercel.json`, para o site só subir depois que
  o CI passou e o banco foi migrado.
- Funções na região `gru1` (São Paulo), perto do Neon `sa-east-1`.
- Até a variável `DEPLOY_ENABLED` existir, o CI roda normalmente e o deploy é pulado.

## Onde fica cada segredo

Regra: **o segredo fica onde ele é usado**, e nunca no código.

| Segredo | Onde | Por quê |
| --- | --- | --- |
| `DATABASE_URL` (produção) | **Vercel** › Environment Variables › *Production* | o site usa em tempo de execução |
| `DATABASE_URL` (preview/teste) | **Vercel** › *Preview* | previews nunca tocam o banco de produção |
| `MERCADOPAGO_ACCESS_TOKEN` / `MERCADOPAGO_WEBHOOK_SECRET` | **Vercel** › Production = credenciais de **produção**; Preview = credenciais de **teste** | o site usa em tempo de execução |
| `APP_URL`, `SESSION_TTL_HOURS` | **Vercel** (Production e Preview) | configuração |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | **GitHub** › Environments `production` e `preview` | o Actions precisa para deployar |
| `DATABASE_URL` (produção) | **GitHub** › Environment `production` | o Actions roda as migrações antes do deploy |
| `DATABASE_URL` (preview) | **GitHub** › Environment `preview` | idem, no banco de preview |

Sobre repositório público:

- **Segredos do GitHub e da Vercel não ficam visíveis**, nem com o repositório público:
  são criptografados, ninguém consegue ler de volta (nem você), e o GitHub esconde o
  valor nos logs. PRs vindos de forks de estranhos não recebem segredos.
- O que fica visível num repositório público é o **código**. Para um site comercial,
  o recomendado é deixar o repositório **privado**: a Vercel funciona igual com
  repositório privado (aqui o deploy é pela CLI, então nem depende da integração Git),
  e o GitHub Actions dá 2.000 minutos/mês grátis em repositórios privados.
- Atenção: o plano **Hobby** da Vercel é só para uso **não comercial**. Para vender
  inscrições, use o plano **Pro**.

## Passo a passo (uma vez só)

### 1. Neon (banco)
1. No projeto do Neon, a branch `production` é o banco de produção.
2. Crie uma branch `preview` (Branches › New branch, a partir da `production`) para
   previews e testes manuais. Copie a connection string **pooled** (host com `-pooler`)
   de cada uma.

### 2. Vercel (projeto e variáveis)
1. Na sua máquina, dentro da pasta do projeto: `npx vercel@latest login` e depois
   `npx vercel@latest link` (cria o projeto). Isso gera `.vercel/project.json` (já
   ignorado pelo git) com `orgId` e `projectId`.
2. Em **vercel.com › projeto › Settings › Environment Variables**, cadastre:
   - *Production*: `DATABASE_URL` (Neon production), `APP_URL` (ex.: `https://ligacaicara.vercel.app`),
     `SESSION_TTL_HOURS=8`, `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` de **produção**.
   - *Preview*: `DATABASE_URL` (Neon preview), `APP_URL` (pode deixar a URL de produção),
     `SESSION_TTL_HOURS=8`, `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` de **teste**.
   - Marque as variáveis como **Sensitive**.
3. Em **Settings › Account › Tokens** (vercel.com/account/tokens), crie um token com
   escopo só do seu time/conta. Esse é o `VERCEL_TOKEN`.

### 3. GitHub (segredos do Actions)
Em **github.com/nevesntc/ligacaicara › Settings › Environments**:

1. Crie o environment **`production`**. Em *Deployment branches*, escolha *Selected
   branches* e coloque só `main`. Adicione os secrets:
   `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DATABASE_URL` (Neon production).
   Opcional: *Required reviewers* = você, para aprovar cada deploy de produção.
2. Crie o environment **`preview`** com os mesmos secrets, mas `DATABASE_URL` = Neon preview.
3. Em **Settings › Secrets and variables › Actions › Variables**, crie a variável
   `DEPLOY_ENABLED` = `true`. A partir daí os deploys começam.

### 4. Primeiro deploy
1. Faça merge na `main` (ou rode *Actions › CI/CD › Run workflow*).
2. Depois do primeiro deploy, crie o evento e o admin no banco de produção
   (`npm run db:seed` e `npm run admin:create` com `DATABASE_URL` do Neon production).
3. No Mercado Pago, cadastre o webhook `https://SEU-DOMINIO/api/webhooks/mercadopago`.

## Testes

- `npm test` roda tudo. Testes de unidade ficam em `src/**/__tests__/*.test.ts`.
- Testes de integração (`*.int.test.ts`) usam um Postgres real em `TEST_DATABASE_URL`
  e são pulados se ela não existir. No CI é um Postgres descartável; localmente pode
  ser o Docker. **Nunca** aponte `TEST_DATABASE_URL` para produção.
- Testes ponta a ponta (Playwright, em `e2e/`): `npm run ci:prepare-db` num banco
  vazio, `npm run build` e `npm run test:e2e`. No CI rodam num job próprio, com
  Postgres descartável; o deploy só acontece se eles passarem. Se falharem, o
  relatório fica em *Actions › execução › Artifacts › playwright-report*.
- Teste real com o Mercado Pago (sandbox): opcional. Cadastre o secret de repositório
  `MERCADOPAGO_TEST_ACCESS_TOKEN` (Settings › Secrets and variables › Actions) com a
  credencial de **teste** (`TEST-...`). Sem ele, esse teste é pulado.

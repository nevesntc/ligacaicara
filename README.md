# Liga Caiçara FTV — site do torneio

Site do torneio de futevôlei **Liga Caiçara** (27 e 28 de fevereiro · Praia do Arrastão · São Sebastião - SP):

- **Site público** com as categorias por dia e, em cada categoria, as abas **Grupos · Chave · Jogos · Duplas · Classificação**, com filtros (grupo, fase, situação), destaque amarelo de quem venceu e quadro de campeões.
- **Área do participante**: cadastro com e-mail e senha, consentimento LGPD, inscrição individual na categoria e pagamento pelo **Mercado Pago** (Pix, cartão, boleto).
- **Painel do organizador** (`/admin`): inscrições com status *Pendente / Pago / Cancelada*, montagem das duplas com atletas pagos, grupos, geração automática dos jogos, lançamento de placares, mata-mata com avanço automático, ajustes manuais da tabela e da classificação final.

## Stack (custo zero)

| Peça | Escolha | Por quê |
| --- | --- | --- |
| App | **Next.js 16** (App Router, Server Actions) + TypeScript + Tailwind 4 | Front e back no mesmo projeto |
| Hospedagem | **Cloudflare Workers** (via [OpenNext](https://opennext.js.org/cloudflare)) | Uso comercial permitido, HTTPS automático, deploy pelo GitHub Actions |
| Banco | **Neon Postgres** (plano Free) | Postgres gerenciado, criptografado em repouso, conexão só via TLS |
| ORM | **Drizzle** | Tipado, leve e com migrações em SQL versionadas em `drizzle/` |
| Pagamento | **Mercado Pago Checkout Pro** + webhook | Sem mensalidade, cobra só taxa por venda |

> Plano da Cloudflare: o Workers Free limita cada acesso a 10 ms de CPU. Login e cadastro (hash de senha) e as páginas geradas no servidor passam disso, então para produção use o **Workers Paid (US$ 5/mês)**. Detalhes em [`docs/deploy.md`](docs/deploy.md).

## Configuração passo a passo

### 1. Banco (Neon)
1. Crie uma conta em <https://neon.tech> e um projeto (região **São Paulo / sa-east-1**).
2. Em *Connection Details*, copie a string **Pooled connection** (o host tem `-pooler`). Ela é o `DATABASE_URL`.

### 2. Mercado Pago
1. Em <https://www.mercadopago.com.br/developers/panel/app> crie uma aplicação (produto: *Checkout Pro*).
2. Em **Credenciais**, copie o *Access Token* (use o de **teste** primeiro) → `MERCADOPAGO_ACCESS_TOKEN`.
3. Em **Webhooks**, cadastre a URL `https://SEU-DOMINIO/api/webhooks/mercadopago`, marque o evento **Pagamentos** e copie a **assinatura secreta** → `MERCADOPAGO_WEBHOOK_SECRET`.

### 3. Cloudflare + GitHub Actions
O deploy é feito pelo GitHub Actions (CI → migração → deploy no Workers). O passo a
passo da Cloudflare, segredos e ambientes de produção/teste está em [`docs/deploy.md`](docs/deploy.md).

### Variáveis de ambiente

| Variável | Exemplo | Para quê |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://...-pooler...neon.tech/neondb?sslmode=require` | Banco |
| `APP_URL` | `https://ligacaicara.SEU-SUBDOMINIO.workers.dev` | Links de retorno e webhook do Mercado Pago |
| `SESSION_TTL_HOURS` | `8` | Depois desse tempo o usuário precisa entrar de novo |
| `MERCADOPAGO_ACCESS_TOKEN` | `APP_USR-...` | Criar cobranças e consultar pagamentos |
| `MERCADOPAGO_WEBHOOK_SECRET` | `...` | Validar a assinatura das notificações |

Veja `.env.example`. **Nunca** faça commit de `.env*` com valores reais.

### 4. Criar as tabelas, o evento e o administrador
Na sua máquina, com um `.env.local` apontando para o banco do Neon:

```bash
npm install
npm run db:migrate      # cria as tabelas
npm run db:seed         # cria o evento e as 4 categorias
ADMIN_EMAIL=voce@exemplo.com ADMIN_PASSWORD='senha-forte-aqui' ADMIN_NAME='Seu Nome' npm run admin:create
```

Depois entre em `/entrar` com esse e-mail: você cai no painel. No painel, em **Evento e categorias**, defina **valor da inscrição** e **horários** (vêm provisórios: valor R$ 0 bloqueia inscrições até ser definido).

## Desenvolvimento local

```bash
cp .env.example .env.local   # ajuste os valores (pode usar um Postgres local)
npm run db:migrate && npm run db:seed && npm run admin:create
npm run db:seed-demo         # opcional: 20 atletas fictícios em "Misto Iniciante" (só banco local)
npm run dev
```

Scripts úteis: `npm test` (regras de tabela, chave, classificação e assinatura do webhook), `npm run typecheck`, `npm run lint`, `npm run db:generate` (gera migração após mudar `src/lib/db/schema.ts`).

## Fluxo do organizador

1. **Inscrições** — acompanhe quem pagou. O status muda sozinho quando o Mercado Pago confirma. Há botão para *baixa manual* (dinheiro/Pix direto) e para *consultar o Mercado Pago* de novo.
2. **Duplas** — escolha dois atletas pagos (aparece com quem cada um pediu para jogar). Duplas avulsas também são possíveis.
3. **Grupos** — crie os grupos, *Distribuir duplas* (gera seeds A1, A2…) e *Gerar jogos* (todos contra todos, intercalando os grupos).
4. **Jogos** — lance placar e situação. O vencedor sai do placar, ou escolha W.O.
5. **Mata-mata** — crie a chave (oitavas/quartas/semi/final + 3º lugar), *Preencher com os classificados* (A1×B4, B2×A3…). Cada resultado leva o vencedor para o próximo jogo.
6. **Classificação** — calculada automaticamente; dá para fixar posição ou mudar o texto de qualquer dupla. A tabela dos grupos também aceita ajustes (± vitórias/pontos, posição fixa, observação).

## Arquitetura

```
src/
  app/                  rotas (site público, minha-conta, admin, webhook)
  components/           UI (tournament/ = telas públicas, admin/ = painel, ui/ = genéricos)
  lib/
    domain/             regras puras e testadas (tabela, rodízio, chave, classificação)
    services/           casos de uso com acesso ao banco (inscrições, competição, contas, leitura)
    auth/               senha (scrypt), sessão em banco + cookie httpOnly, guardas de rota
    payments/           cliente Mercado Pago e validação da assinatura do webhook
    db/                 schema Drizzle e conexão
drizzle/                migrações SQL versionadas
scripts/                migrate, seed, criação de admin
```

As páginas só montam a tela; Server Actions validam a entrada (zod), checam permissão e chamam um serviço; os serviços usam as regras puras de `domain/`.

## Segurança e LGPD

- Senhas com **scrypt** (sal aleatório, comparação em tempo constante); bloqueio de 15 min após 5 tentativas erradas; mensagem genérica para não revelar e-mails cadastrados.
- Sessão: token aleatório de 256 bits em cookie **httpOnly / Secure / SameSite=Lax**; no banco fica só o hash SHA-256; expira após `SESSION_TTL_HOURS`. Trocar a senha encerra todas as sessões.
- Toda ação do painel exige perfil admin no servidor; Server Actions têm proteção CSRF do Next.js (checagem de Origin).
- Webhook: valida `x-signature` (HMAC-SHA256) e **sempre consulta o pagamento na API** do Mercado Pago antes de mudar o status; confere o valor pago; processamento idempotente.
- Cabeçalhos de segurança (CSP, HSTS, X-Frame-Options, nosniff). Segredos só em variáveis de ambiente.
- LGPD: consentimento registrado com data e versão, política em `/privacidade`, download dos próprios dados e exclusão da conta (com anonimização quando há pagamento registrado).

## Próximos passos sugeridos
- Confirmação de e-mail no cadastro e recuperação de senha (precisa de um serviço de e-mail, ex.: Resend no plano grátis).
- Revisar o texto da política de privacidade com a organização.

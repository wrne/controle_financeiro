# Meu Controle Financeiro: documentação técnica

Guia para quem vai manter o projeto sozinho: arquitetura, dados, regras de negócio, fluxos, convenções, operação e testes.
Estado descrito: Entregas 0, 1, 2 (2a e 2b) e 3 concluídas, em novembro de 2026.

> Fontes de verdade, em ordem: o código; `CLAUDE.md` (decisões e estado do projeto, sempre atualizado); `src/swagger.json` (API, em `/docs`); esta documentação (visão de conjunto). Se algo aqui divergir do código, vale o código, e esta página deve ser corrigida.

---

## 1. Visão geral

Controle financeiro pessoal e familiar, em reais (BRL), sem integrações externas com bancos. O usuário:

1. monta o **orçamento** anual e mensal por categoria (receitas e despesas);
2. registra o **realizado**: importa a fatura do cartão (xlsx do Itaú) e lança à mão o que sai da conta corrente;
3. **classifica** os lançamentos por categoria (à mão, em lote, por histórico e por regras);
4. acompanha **orçado × realizado** do mês e o **Resultado** (receita, despesas de trabalho, investimentos, despesas pessoais e resultado líquido).

Multiusuário só para separar os dados de cada login. Não há orçamento compartilhado entre usuários (ver "Pendências").

### Glossário

| Termo | Significado |
|---|---|
| Mês de caixa | Mês em que um lançamento pesa nos totais. Conta corrente: mês da data. Cartão: mês do **vencimento** da fatura. |
| Fatura (period) | Uma fatura do cartão: conta + mês de caixa, com início, fechamento e vencimento. |
| Pendente | Lançamento sem categoria. Fica fora do realizado até ser classificado. |
| Ignorado | Lançamento visível, mas fora de todos os totais. |
| Realizado | Soma dos lançamentos categorizados e não ignorados, por categoria e mês de caixa. |
| Mês fechado | O Resultado do mês passa a usar o realizado; mês aberto usa o orçado. |
| Descrição normalizada | Descrição em minúsculas, sem acento, sem parcela, cidade e país. Chave de "iguais" e da classificação automática. |
| Automático | Lançamento classificado por regra ou histórico e ainda não confirmado pelo usuário. |

---

## 2. Stack

| Camada | Tecnologia |
|---|---|
| Backend | Node 22 (ESM, `"type": "module"`), Express 4, Drizzle ORM, PostgreSQL (Neon), `zod` v3, JWT HS256 (`jsonwebtoken`), `helmet`, `express-rate-limit`, `exceljs` (leitura de xlsx), `multer` (upload) |
| Front-end | Next.js 16 (App Router, JavaScript, `cacheComponents` ligado), React 19, Tailwind CSS 4, sem biblioteca de componentes |
| Testes | `node --test` (backend e front), scripts de ponta a ponta descartáveis contra portas de teste |
| Documentação da API | Swagger UI em `/docs`, a partir de `src/swagger.json` (mantido à mão); collection do Postman em `docs/postman/` |

Escolhas mantidas de propósito: JavaScript (sem TypeScript), Drizzle no backend, front no mesmo repositório (`web/`) falando com a API **pelo servidor do Next** (sem CORS, token em cookie `httpOnly`).

---

## 3. Como rodar

### Pré-requisitos

- Node 22 e npm.
- Um banco PostgreSQL (hoje um banco de teste no Neon).
- Arquivos `.env` (raiz) e `web/.env.local`, a partir dos `.example`. **Nunca versionar.**

### Variáveis de ambiente

| Arquivo | Variável | Uso |
|---|---|---|
| `.env` | `DATABASE_URL` | Conexão do Postgres (obrigatória; a API não sobe sem ela) |
| `.env` | `SEGREDO_JWT` | Segredo do JWT (obrigatório) |
| `.env` | `PORT` | Porta da API (local: 3001) |
| `.env` | `LOG_PATH` | Pasta dos logs (padrão `./logs`) |
| `.env` | `CORS_ORIGINS` | Opcional. Só se um navegador chamar a API direto (hoje não chama) |
| `.env` | `TRUST_PROXY` | Opcional. Só atrás de proxy reverso confiável (ver Segurança) |
| `web/.env.local` | `API_URL` | URL do backend, usada só pelo servidor do Next (local: `http://localhost:3001`) |

### Comandos

Na raiz (backend):

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências |
| `npm run dev` | API com nodemon (recarrega ao salvar) |
| `npm start` | API sem nodemon |
| `npm test` | Testes do backend (`src/**/*.test.js`) |
| `npm run generate` | Gera migration a partir de `src/infra/db/schemas.js` |
| `npm run migrate` | Aplica as migrations no banco |
| `npm run set-password -- <login>` | Troca a senha de um usuário (entrada oculta; só em terminal interativo) |
| `npm run seed -- <login>` | Carga inicial de grupos, categorias e orçado de 2026 a partir de `dados/` (recusa se o login já tiver grupos) |
| `npm run classify-from-sheet -- <login> [--apply]` | Classifica os importados pendentes pelo histórico da planilha original (sem `--apply`, só mostra) |
| `npm run clear-db` | **Apaga** as tabelas de domínio (cuidado) |

Em `web/` (front):

| Comando | O que faz |
|---|---|
| `npm run dev` | Front em modo dev na porta 3002 |
| `npm run build` / `npm start` | Build de produção e servidor (porta 3002) |
| `npm run lint` | ESLint |
| `npm test` | Testes das regras puras do front |

### Primeiro uso (banco novo)

1. `npm install` na raiz e em `web/`.
2. `.env` e `web/.env.local` preenchidos.
3. `npm run migrate`.
4. Criar o primeiro usuário. A rota `POST /newUser` exige um admin, e nenhuma migration cria um. Num banco vazio, insira o admin direto no banco, com uma senha provisória qualquer, e depois defina a senha de verdade pelo terminal:
   ```sql
   INSERT INTO "Users" (id, name, password, role, login)
   VALUES (gen_random_uuid(), 'Administrador', 'provisoria', 'admin', 'admin');
   ```
   ```bash
   npm run set-password -- admin
   ```
   Os demais usuários se cadastram sozinhos com um convite gerado pelo admin (Configurações → Usuários, ou `POST /invites`). `POST /newUser` continua disponível para o admin.
5. Opcional: `npm run seed -- <login>` (precisa dos arquivos de `dados/`, que ficam fora do git).
6. `npm run dev` na raiz e em `web/`. Acesse `http://localhost:3002`.

---

## 4. Arquitetura

### Visão de conjunto

```mermaid
flowchart LR
  B[Navegador] -- "HTML / RSC, Server Actions<br/>cookie httpOnly fin_session" --> N[Next.js 16<br/>web/ porta 3002]
  B -- "fetch /api/* (Client Components,<br/>upload da fatura)" --> N
  N -- "REST + Bearer JWT<br/>(token lido do cookie)" --> A[API Express<br/>src/ porta 3001]
  A -- "Drizzle / pg" --> D[(PostgreSQL<br/>Neon)]
  A -- "logs por módulo" --> L[(LOG_PATH)]
```

- O **navegador nunca vê o token**: ele fica no cookie `httpOnly` `fin_session`, e só o servidor do Next o lê e o envia à API.
- Server Components e Server Actions chamam a API com `api()` (`web/src/lib/api.js`).
- Client Components chamam `/api/<caminho>` (`apiClient()` em `web/src/lib/api-client.js`). Esse route handler (`web/src/app/api/[...path]/route.js`) repassa ao backend com o token e exige `Origin` do próprio site nas requisições que alteram dados (proteção contra CSRF).
- A mesma API servirá um app mobile no futuro.

### Backend: camadas

Cada módulo fica em `src/modules/<modulo>/`:

```
routes/<modulo>-routes.js        rotas Express + validate({ body, query, params })
controllers/<modulo>-controller.js  traduz req → service → res.success / res.error
services/<modulo>-services.js     regras de negócio, AppError, checagens de dono
repositories/<modulo>-repository.js  acesso a dados (Drizzle), sempre com filtro por usuário
<modulo>-schemas.js              schemas zod de entrada
<regra>.js + <regra>.test.js     funções puras de negócio (cálculos), com testes
```

Pastas transversais:

| Pasta | Conteúdo |
|---|---|
| `src/infra/db/` | `schemas.js` (todas as tabelas Drizzle) e `database-connection.js` (pool `pg`) |
| `src/infra/repositories/` | `_base-repository.js` (`withUser`, `insert`, `applyUserFilter`, `findById`, `updateById`) e `ownership-repository.js` (`assertReferences`) |
| `src/modules/middleware/` | autenticação, autorização por papel, log de requisição, rate limit do login, formatação das respostas |
| `src/utils/` | `app-error.js`, `validate.js` (zod), `context-utils.js` (AsyncLocalStorage), `logger.js`, `upload.js` (multer), `auth-utils.js` (senha e JWT) |
| `src/config/` | scripts de operação (seed, set-password, clear-db, classify-from-sheet) |
| `migrations/` | SQL gerado pelo drizzle-kit (+ `meta/`) |

### Backend: caminho de uma requisição

```mermaid
flowchart TD
  R[Requisição] --> H[helmet] --> F[responseFormatter<br/>res.success / res.error]
  F --> C{CORS_ORIGINS?} --> J[bodyParser.json 100kb]
  J --> X[createExpressLoggerContext<br/>requestId + nome do módulo]
  X --> DOC["/docs (Swagger)"]
  X --> P["Rotas públicas<br/>POST /login (rate limit), GET /health"]
  X --> AU[authMiddleware<br/>Bearer JWT → userId no AsyncLocalStorage]
  AU --> LG[loggerMiddleware<br/>body mascarado]
  LG --> M[Rotas dos módulos<br/>validate → controller → service → repository]
  M --> NF[404 Route not found]
  M --> EH[handler de erro<br/>JSON inválido 400, corpo grande 413, resto 500]
```

### Respostas e erros

Todas as respostas seguem `{ status, message, data, error }`:

- sucesso: `res.success(data, mensagem)` → 200;
- erro: `res.error(statusSugerido, erro, título)`. O status e a mensagem finais vêm do tipo do erro (`resolveError` em `return-messages-middleware.js`):

| Origem do erro | Resposta |
|---|---|
| `AppError(status, mensagem)` | status e mensagem expostos ao cliente |
| Postgres `23505` (único) | 409 "Duplicate record." |
| Postgres `23503` (chave estrangeira) | 409 "Record is in use or has an invalid reference." |
| Postgres `22P02` | 400 "Invalid identifier or value." |
| JWT inválido ou expirado | 401 |
| Qualquer outro | 500 "Internal error." (o detalhe fica só no log) |

As mensagens da API são em inglês (para quem integra). O front as traduz em `web/src/lib/api-errors.js` (`friendlyError`).

### Validação

`validate({ body, query, params })` (`src/utils/validate.js`) troca `req.body`, `req.query` e `req.params` pelos dados validados pelo zod. Campos desconhecidos são descartados. Os PUT recebem só os campos a alterar e exigem ao menos um. Tipos prontos: `uuid`, `isoDate`, `amountCents`, `year`, `month`, `queryBoolean`, `idParams`, `MAX_CENTS`.

### Isolamento por usuário

- O `userId` vem **só do token**: `authMiddleware` → `getUserId(login)` → AsyncLocalStorage (`getStorage()`).
- Todo acesso a tabela de domínio passa por `applyUserFilter(table, condição)`; o `insert` do `_base-repository` grava o `userId`. Nunca se aceita `userId` do cliente.
- Ids de conta, categoria, grupo ou fatura vindos do cliente passam por `assertReferences` (`ownership-repository.js`), que confere se existem e pertencem ao usuário. A mensagem é a mesma para "não existe" e "é de outro usuário".
- Recurso inexistente (ou de outro usuário) retorna 404 em get, update e delete.

### Logs

- `logger.js` grava em `LOG_PATH/<modulo>_<ano><semana>.log` (um arquivo por módulo e semana) e no console.
- O módulo sai do primeiro segmento da URL (`/transactions/...` → `transactions`).
- O `logger-middleware` mascara `password`, `senha`, `token`, `authorization` e `secret` no corpo e corta em 2.000 caracteres. Uploads (multipart) não aparecem no log, porque o multer roda depois.
- Queries que falharam são registradas sem os `params`.

### Módulos do backend

| Módulo | Responsabilidade | Rotas |
|---|---|---|
| users | login, usuário logado, criação de usuário (admin) | `POST /login` (público), `GET /me`, `POST /newUser` |
| invites | convites de cadastro (admin) e cadastro público com convite | `/invites`, `DELETE /invites/:id`, `POST /register` (público) |
| accounts | contas corrente (1) e cartão (2), arquivamento | `/accounts`, `/accounts/:id` |
| category-groups | grupos (RECEITA ou DESPESA com classe do Resultado) | `/category-groups`, `/category-groups/:id` |
| categories | categorias (grupo, ordem, arquivamento) | `/categories`, `/categories/:id` |
| budget | grade do orçamento, valor por mês, comentário, replicar | `/budget/:year`, `PUT /budget/:year/:month/categories/:categoryId[/note]`, `POST /budget/:year/replicate` |
| transactions | lançamentos, categorização em lote | `/transactions`, `/transactions/:id`, `PUT /transactions/categorize` |
| periods | faturas (só leitura; criadas pela importação) | `/periods`, `/periods/:id` |
| imports | importação da fatura (prévia, importar, desfazer) | `POST /imports/preview`, `/imports`, `/imports/:id` |
| categorization | regras explícitas e classificação automática | `/categorization-rules`, `/categorization-rules/:id`, `POST /transactions/auto-categorize` |
| recurring | lançamentos recorrentes (mensais, conta corrente): cadastro, reajuste, ocorrências do mês, lançar, pular e parar (a tela cria pelo lançamento: `recurrence` em `/transactions`) | `/recurring`, `/recurring/:id`, `PUT /recurring/:id/amount`, `GET /recurring/occurrences`, `POST /recurring/:id/launch`, `POST /recurring/launch-all`, `PUT /recurring/:id/skip`, `POST /recurring/:id/stop` |
| summary | orçado × realizado × saldo do mês, mais os recorrentes a lançar | `GET /summary/:year/:month` |
| months | meses fechados, pendentes e automáticos por mês | `GET /months/:year`, `PUT /months/:year/:month` |
| results | Resultado do ano (orçado e realizado) | `GET /results/:year` |

A lista completa, com parâmetros e exemplos, está no Swagger (`/docs`) e na collection do Postman.

---

## 5. Modelo de dados

### Convenções

- **Dinheiro em centavos, inteiro** (`bigint`). Conversão para R$ só na tela. Na API, os campos têm o sufixo `Cents` (ex.: `amountCents`).
- **Sinal relativo à categoria** em `transactions.amount_cents`: positivo aumenta o realizado (gasto numa despesa, entrada numa receita); negativo abate (estorno, crédito, reembolso). Nunca zero.
- **Mês de caixa gravado** (`cash_year`, `cash_month`) em cada lançamento.
- **Arquivar em vez de apagar**: conta, grupo e categoria em uso não se excluem (409); recebem `archived_at`.
- **Identidade por id**, nunca por nome ("Outros" existe em mais de um grupo).
- Toda tabela de domínio tem `user_id`, `created_at` e `updated_at`.

### Diagrama

```mermaid
erDiagram
  Users ||--o{ accounts : tem
  Users ||--o{ category_groups : tem
  category_groups ||--o{ categories : agrupa
  categories ||--o{ budget_items : "orçado por mês"
  categories ||--o{ budget_notes : "comentário por mês"
  accounts ||--o{ periods : "faturas (cartão)"
  periods ||--o{ import_batches : "importações"
  accounts ||--o{ transactions : lança
  periods ||--o{ transactions : "fatura do lançamento"
  import_batches ||--o{ transactions : "criou"
  categories ||--o{ transactions : classifica
  transactions ||--o{ transactions : "reembolsa (reimburses_id)"
  categories ||--o{ categorization_rules : "destino da regra"
  accounts ||--o{ recurring_transactions : "recorrentes (corrente)"
  categories ||--o{ recurring_transactions : classifica
  recurring_transactions ||--o{ recurring_amounts : "valores (reajustes)"
  recurring_transactions ||--o{ recurring_skips : "meses pulados"
  recurring_transactions ||--o{ transactions : "lançou (1 por mês)"
  Users ||--o{ closed_months : fecha
```

### Tabelas

**`Users`**: `id`, `name`, `password` (hash scrypt + salt), `role` (`admin` ou `user`), `login` (único).

**`invites`**: convite de cadastro: `created_by` (admin), `code_hash` (SHA-256 do código, único; o código aparece uma vez), `expires_at` (24 h, calculado no banco), `used_at` e `used_by` (juntos; check). Não tem `user_id`: o filtro é pelo admin que gerou.

**`accounts`**: `name`, `type` (1 corrente, 2 cartão; não muda depois de criada), `closing_day` e `due_day` (só no cartão, entre 1 e 31 e diferentes entre si; em mês curto vale o último dia), `archived_at`.

**`category_groups`**: `name` (único por usuário), `kind` (`RECEITA` ou `DESPESA`), `result_class` (receita: vazio; despesa: `TRABALHO`, `BASICO` ou `INVESTIMENTO`), `sort_order`, `archived_at`.

**`categories`**: `group_id`, `name` (único no grupo), `sort_order`, `archived_at`.

**`budget_items`**: `category_id`, `year`, `month` (mês do calendário), `amount_cents` (≥ 0). Único por usuário + categoria + ano + mês.

**`budget_notes`**: comentário (até 500 caracteres) por categoria + ano + mês. Independe do valor: replicar não copia, e o comentário some com a categoria (`on delete cascade`).

**`periods`** (faturas): `account_id`, `cash_year`, `cash_month` (= mês do vencimento), `start_date`, `closing_date`, `due_date`. Única por conta + mês de caixa. Datas calculadas por `invoiceDates` (`src/modules/periods/period-dates.js`) a partir dos dias da conta e gravadas: mudar a conta não altera faturas existentes.

**`import_batches`**: uma importação de arquivo numa fatura: `file_name`, `due_date` (do arquivo), `partial` (fatura aberta), `header_total_cents`, `lines_total_cents`, `inserted_count`, `duplicate_count`, `removed_count`.

**`transactions`** (realizado):

| Coluna | Regra |
|---|---|
| `account_id`, `period_id` | conta; fatura (só cartão) |
| `date` | data do lançamento (no cartão, a data da compra: só informativa) |
| `description`, `description_norm` | texto original e normalizado |
| `amount_cents` | com sinal relativo à categoria, ≠ 0 |
| `cash_year`, `cash_month` | mês de caixa |
| `category_id` | vazio = pendente |
| `category_source` | `MANUAL`, `RULE` ou `HISTORY`; vazio sem categoria (check) |
| `installment_number`, `installment_total` | parcela (ex.: 2 de 12) |
| `card_last4` | final do cartão (vários cartões virtuais numa conta) |
| `note` | observação (até 500) |
| `ignored_at` | ignorado = fora de todos os totais |
| `reimburses_id` | reembolso daquela despesa (mesma categoria) |
| `source` | `MANUAL` ou `IMPORT` |
| `import_batch_id`, `dedup_hash` | só importados (check `source = IMPORT` ⇔ ambos preenchidos); hash único por conta |
| `recurring_id` | lançado a partir de um recorrente (só `MANUAL`); único por recorrente + mês de caixa |

**`categorization_rules`**: `match_type` (`EXACT` ou `PREFIX`), `pattern` (normalizado leve), `category_id` (`on delete cascade`), `mode` (`AUTO` classifica, `SUGGEST` sugere). Único por usuário + tipo + padrão.

**`recurring_transactions`**: `account_id` (só conta corrente), `category_id`, `description`, `day_of_month` (1 a 31; em mês curto, o último dia), `start_year`/`start_month`, `end_year`/`end_month` (opcionais, juntos; fim ≥ início), `note`. Conta e categoria em uso não se excluem (FK).

**`recurring_amounts`**: histórico de valores: `recurring_id` (`on delete cascade`), `from_year`/`from_month`, `amount_cents` (com sinal, ≠ 0). Único por recorrente + mês. O valor de um mês é o da versão mais recente que já vale nele.

**`recurring_skips`**: mês pulado (`recurring_id`, `year`, `month`), único por recorrente + mês.

**`closed_months`**: `year`, `month`. Único por usuário + ano + mês.

### Migrations

- Fluxo: editar `src/infra/db/schemas.js` → `npm run generate` → revisar o SQL gerado → `npm run migrate`.
- O drizzle-kit pergunta de forma interativa quando uma mudança remove e cria colunas ao mesmo tempo ("é renomeação?"). Para não travar, gere em **dois passos**: primeiro só as remoções, depois só as criações.
- Dados existentes que violariam um check novo são ajustados com um `UPDATE` escrito à mão no SQL, antes do check (ex.: 0011, 0012 e 0013).
- Histórico: 0007/0008 (grupos, categorias, `budget_items`), 0009 (comentários), 0010/0011 (contas, faturas e lançamentos refeitos, meses fechados), 0012 (importação), 0013 (regras e `category_source`), 0014 (recorrentes), 0015 (convites).

---

## 6. Regras de negócio

### Regime de caixa (cartão)

- A despesa do cartão pesa no mês em que a fatura é **paga**, isto é, no mês do vencimento, e não no mês da compra.
- Parcelas vêm com a data da compra original: o mês de caixa é sempre o da fatura importada, e cada parcela pesa pelo seu valor.
- Estorno ou crédito abate a categoria na fatura em que aparece.
- O "pagamento da fatura anterior" que aparece na fatura é ignorado (contar seria duplicar).
- Conta corrente: o lançamento pesa no mês da sua data.
- Todo comparativo (orçado × realizado, Resultado) é feito por mês de caixa.

### Datas da fatura

`invoiceDates({ closingDay, dueDay }, ano, mês)`:
- Se o dia do fechamento é menor que o do vencimento, a fatura fecha no mesmo mês do vencimento; senão, no mês anterior.
- O início é o dia seguinte ao fechamento anterior.
- Dia maior que o último dia do mês vira o último dia (fevereiro, meses de 30 dias).
- O banco adia o vencimento para o dia útil seguinte (no Itaú, dia 15 vira 15 a 18). A conferência da importação aceita até 4 dias depois do calculado.

### Lançamentos

- Manual só em conta corrente. O cartão vem da importação.
- Importado só muda categoria, observação e "ignorar". Não se exclui um a um: desfaz-se a importação.
- Reembolso: lançamento negativo ligado a uma despesa já categorizada, com a categoria dela, até o valor da despesa somando os reembolsos. Abate no mês em que o dinheiro entra (caixa). Trocar a categoria da despesa leva os reembolsos junto; despesa com reembolso não se exclui.
- Realizado = categorizado e não ignorado.

### Orçamento e Resultado

- `budget_items` por categoria, ano e mês do calendário, para receitas e despesas. "Replicar" copia o valor de um mês para os seguintes.
- Resultado: **Receita bruta − Despesas de trabalho = Receita antes de investimentos − Investimentos = Receita líquida − Despesas pessoais = Resultado líquido.** Cada linha soma as categorias conforme o `kind` e a `result_class` do grupo.
- Mês **fechado** usa o realizado; mês **aberto** usa o orçado (cada mês traz `budget` e `actual`). Só fecha sem pendentes (409).
- Cálculos em funções puras: `budget-grid.js`, `results-calc.js`, `summary-calc.js`.

### Importação da fatura do Itaú

```mermaid
flowchart TD
  U[Arquivo .xlsx] --> R[xlsx-rows.js<br/>exceljs → linhas simples]
  R --> P[itau-invoice.js<br/>cabeçalho + tabela pelo texto dos títulos]
  P --> K{Tipo da linha}
  K -- "Pagamento..." --> IG[ignorada<br/>soma no paymentCents]
  K -- "valor < 0" --> CR[CREDIT]
  K -- "mensalidade, anuidade..." --> FE[FEE]
  K -- "demais" --> PU[PURCHASE]
  CR & FE & PU --> H[import-plan.js<br/>descrição normalizada + hash]
  H --> PL[planImport<br/>novas × já importadas × sumidas]
  PL --> T[checkTotals<br/>MATCH / CARRY / MISMATCH]
```

- **Leitura** (`itau-invoice.js`, função pura): acha "Vencimento", "Valor (parcial)" ou "Valor" e a tabela (Data, Lançamento, Parcelamento, Valor, Número do cartão) pelo texto dos títulos, não por célula fixa. **Nome, agência e conta do cabeçalho são descartados.**
- **Mês de caixa** = mês do vencimento lido do arquivo. A fatura é criada por `ensurePeriodRepo` se ainda não existir.
- **Conferência** (`checkTotals`):
  - `MATCH`: o total do cabeçalho é igual à soma das linhas, sem o pagamento anterior.
  - `CARRY`: a diferença é exatamente o saldo da fatura anterior que não foi paga inteira (total anterior − pagamento). Esse saldo não é lançado, porque já pesou no mês anterior. Só dá para reconhecer quando a fatura anterior, fechada, já foi importada.
  - `MISMATCH`: diferença sem explicação (aviso).
- **Idempotência**: hash = data + descrição básica (minúsculas, sem acento, espaços colapsados) + valor + parcela + final do cartão + ocorrência. A ocorrência numera linhas idênticas no mesmo arquivo. O hash **não** usa a normalização completa de propósito: a lista de cidades pode mudar sem duplicar o que já foi importado. Índice único por conta.
- **Fatura aberta**: reimportar traz só as linhas novas. As que sumiram do arquivo (compra cancelada ou alterada) aparecem na prévia e podem ser removidas (`removeMissing`).
- **Desfazer**: apaga os lançamentos criados pela importação. Só a mais recente da fatura pode ser desfeita.
- **Bloqueios**: mês de caixa fechado e reembolso ligado bloqueiam importar e desfazer (409). O upload aceita só .xlsx, até 2 MB.

### Normalização da descrição

`normalizeDescription` (`src/modules/transactions/description-norm.js`):
1. minúsculas e sem acento;
2. sem prefixo de estorno ("cancelamento de compra - "), para o estorno ficar com a chave da compra;
3. sem parcela `NN/NN` e sem espaços em volta de `*`;
4. sem `bra` no fim e sem a cidade antes dele (lista `CITIES`, que também aceita a cidade cortada em 13 caracteres, como o Itaú faz);
5. compra no exterior: sem o país (`usa`, `irl`...), só quando a cidade antes dele é conhecida.

Exemplos: `Dl          *Uberridessao Paulobra` e `Dl*uberridessao Paulobra` → `dl*uberrides`; `Amazon Br              Sao Paulo     Bra` → `amazon br`. A função **não é idempotente**: aplicada de novo, `jambu churrasco na bra` perderia o "bra". Por isso as regras usam uma normalização mais leve.

### Classificação automática (Entrega 3)

```mermaid
flowchart TD
  K[descrição normalizada do pendente] --> E{regra EXACT?}
  E -- "AUTO" --> A1[classifica: RULE]
  E -- "SUGGEST" --> S1[sugere: RULE]
  E -- não --> PA{regra PREFIX AUTO?<br/>o prefixo mais longo vence}
  PA -- sim --> A2[classifica: RULE]
  PA -- não --> HI{histórico MANUAL}
  HI -- "2+ vezes, todas na mesma categoria" --> A3[classifica: HISTORY]
  HI -- "1 vez" --> S2[sugere]
  HI -- "categorias diferentes" --> S3[sugere a mais frequente<br/>empate: nada]
  HI -- "sem histórico" --> PS{regra PREFIX SUGGEST?}
  PS -- sim --> S4[sugere: RULE]
  PS -- não --> N[fica pendente sem sugestão]
```

- Lógica pura em `src/modules/categorization/categorize-calc.js` (`decideCategory`).
- O **histórico é calculado na hora** a partir dos lançamentos classificados à mão (`category_source = MANUAL`). Não há tabela de aprendizado. O que foi classificado automaticamente só ensina depois de confirmado, para um erro não se propagar.
- Toda categoria escolhida pelo usuário grava `MANUAL`: PUT, categorize em lote, criação e `classify-from-sheet`. "Confirmar" um automático é categorizar com a mesma categoria.
- Categoria arquivada nunca é usada.
- A classificação roda na importação (só o lote novo; a prévia mostra a previsão) e em `POST /transactions/auto-categorize` (pendentes do mês). Só as decisões AUTO são gravadas; a sugestão é calculada na listagem (campo `suggestion` nos pendentes).
- Padrão das regras (`normalizeRulePattern`): minúsculas, sem acento, espaços colapsados, sem espaços em volta de `*`; não corta cidade. A regra exata compara com a descrição normalizada como aparece na tela.
- Intermediários de pagamento (`mp*`, `ifd*`, `dl*`, `jim.com*`...) cobrem lojas de categorias diferentes. Por isso prefixo nunca é aprendido sozinho: só regra criada pelo usuário.

### Lançamentos recorrentes

- Só **mensais** e só em **conta corrente** (o que é pago no cartão chega pela fatura e o histórico classifica).
- **Nascem no próprio lançamento**: `recurrence: { dayOfMonth, endYear?, endMonth? }` em `POST /transactions` cria o lançamento e o recorrente juntos (começa no mês do lançamento, com o valor, a descrição, a categoria e a observação dele; categoria obrigatória; reembolso não repete). Em `PUT /transactions/:id`, um objeto liga a repetição num lançamento existente (ou muda dia e prazo) e `null` para de repetir depois do mês dele. Num lançado de recorrente, descrição, categoria e observação novas seguem para os próximos meses. Não há tela separada de recorrentes (a rota `/recurring` continua na API).
- **Parar** (`POST /recurring/:id/stop {year, month}`, botão "Parar" no "A lançar"): encerra no mês anterior; sem lançamento antes desse mês, exclui o recorrente; com lançamento no mês ou depois, 409.
- Em cada mês ativo (início ≤ mês ≤ fim), a ocorrência está **a lançar** (prevista), **lançada** (existe lançamento com `recurring_id` no mês de caixa) ou **pulada**. As ocorrências não são gravadas: são calculadas na hora (`buildOccurrences` em `src/modules/recurring/recurring-calc.js`).
- **Previsto não é realizado**: só entra nos totais depois de lançado. O Resumo do mês mostra à parte os recorrentes a lançar (`recurring` em `GET /summary`).
- **Lançar** cria um lançamento manual (categoria `MANUAL`, ensina o histórico) com a data do dia no mês e o valor do mês; dá para mudar a data (dentro do mês) e o valor. Um valor diferente **reajusta deste mês em diante**, a não ser com `onlyThisMonth` ("só este mês"). Lançar um mês pulado desfaz o pulo.
- **Reajuste** (`PUT /recurring/:id/amount` ou ao lançar): grava a versão a partir do mês e remove as posteriores (os meses seguintes seguem este valor). Os meses anteriores e os já lançados não mudam. Na tela, editar o valor de um lançado de recorrente oferece "Aplicar aos próximos meses" (marcado por padrão).
- O lançado de um recorrente pode mudar a data só dentro do mesmo mês (400). Excluí-lo faz a ocorrência voltar a "a lançar".
- **Mês fechado** bloqueia lançar, lançar todos e pular (409).
- Recorrente com lançamentos não se exclui pela rota (409): para-se a repetição.

---

## 7. Fluxos principais

### Login e sessão

```mermaid
sequenceDiagram
  participant B as Navegador
  participant N as Next (Server Action login)
  participant A as API
  B->>N: login + senha (formulário)
  N->>A: POST /login
  A-->>N: { token } (JWT HS256, 1h)
  N-->>B: Set-Cookie fin_session (httpOnly, vence com o JWT)
  B->>N: navega (cookie vai junto)
  Note over N: proxy.js: sem sessão válida → /login
  N->>A: chamadas com Authorization: Bearer
  A-->>N: 401 (token vencido)
  N-->>B: redireciona para /login?expirou=1
```

Sem refresh token: o usuário entra de novo a cada hora. "Sair" apaga o cookie no Next.

### Cadastro com convite

```mermaid
sequenceDiagram
  participant Ad as Admin
  participant P as Pessoa
  participant N as Next
  participant A as API
  Ad->>N: Configurações → Usuários → Gerar convite
  N->>A: POST /invites
  A-->>N: { code } (32 caracteres; o banco guarda o hash; 24 h)
  Ad->>P: envia o link /cadastro?convite=…
  P->>N: /cadastro (público): nome, login, senha
  N->>A: POST /register
  Note over A: trava o convite (válido, não usado) → cria o usuário (perfil user) → marca usado
  A-->>N: ok (ou 400 convite inválido / 409 login em uso)
  N->>A: POST /login
  N-->>P: Set-Cookie fin_session, entra
```

- Funções puras em `src/modules/invites/invite-code.js` (código aleatório de 24 bytes em base64url, hash, situação).
- O convite é conferido **antes** do login, com `SELECT … FOR UPDATE`: quem não tem convite válido não descobre se um login existe, e dois cadastros simultâneos com o mesmo código não passam.
- Login repetido desfaz a transação: o convite continua valendo.
- Mesma mensagem para convite inexistente, vencido ou usado. Limite de 10 falhas por IP a cada 15 minutos (`registerLimiter`).
- A página `/cadastro` usa `referrer: no-referrer`, para o código do link não vazar no cabeçalho `Referer`.

### Leitura e gravação numa tela

```mermaid
sequenceDiagram
  participant B as Navegador
  participant SC as Server Component (page.js)
  participant SA as Server Action (actions.js)
  participant A as API
  B->>SC: GET /lancamentos?ano=2026&mes=11
  SC->>A: api('/transactions?...'), api('/category-groups')...
  A-->>SC: dados
  SC-->>B: HTML/RSC (Client Component recebe props)
  B->>SA: ação (ex.: categorizeTransactions(ids, categoria))
  SA->>A: PUT /transactions/categorize
  A-->>SA: ok
  SA-->>B: { ok } + refresh() (página recarrega os dados)
```

### Importação da fatura (tela)

1. Configurações → Faturas → "Importar fatura": escolhe o cartão e o arquivo.
2. O Client Component envia `FormData` para `/api/imports/preview` (proxy do Next, com o token), e não por Server Action, por causa do limite de 1 MB das Server Actions.
3. A tela mostra a conferência: mês de caixa, total, tipos de linha, novas e já importadas, linhas que sumiram e previsão da classificação.
4. "Importar" envia o mesmo arquivo para `/api/imports`. A API grava numa transação do banco e classifica o lote pelo histórico.
5. Botões para revisar os automáticos e classificar os pendentes em Lançamentos.

---

## 8. Front-end (`web/`)

### Estrutura

| Caminho | Conteúdo |
|---|---|
| `src/proxy.js` | No Next 16, `middleware` virou `proxy`: redireciona para `/login` sem sessão válida (checagem otimista do cookie) |
| `src/app/login/` | tela e Server Action de login |
| `src/app/(app)/layout.js` | layout autenticado: menu principal, Configurações, usuário, Sair |
| `src/app/(app)/<tela>/page.js` | Server Component da tela (lê a API) |
| `src/app/(app)/<tela>/actions.js` | Server Actions da tela (gravações) |
| `src/app/(app)/<tela>/*-view.js`, `*-manager.js` | Client Components (interação) |
| `src/app/api/[...path]/route.js` | proxy `/api/*` → backend, com o token e checagem de origem |
| `src/components/` | peças reutilizáveis: `ui.js`, `modal.js`, `money-input.js`, `category-select.js`, `period-switcher.js`, `nav-links.js`, `settings-menu.js`, `result-lines.js` |
| `src/lib/` | cliente da API, sessão, datas, dinheiro, regras puras de tela (com testes) |

### Telas

| Rota | Menu | O que faz |
|---|---|---|
| `/` | Início | Resultado do mês atual e atalhos |
| `/resumo` | Resumo por Mês | orçado × realizado × saldo por categoria; "Extrapolou" e "Receita extra" |
| `/orcamento` | Orçamento | grade anual editável (subtotais, replicar, comentários) e visão do mês |
| `/lancamentos` | Lançamentos | lista ou agrupado; filtros Todos, Pendentes, Automáticos e Ignorados; categoria na linha, lote, "Iguais", sugestões, "Classificar pelo histórico", novo, editar, reembolso, ignorar e excluir; opção "Repetir todo mês" no novo lançamento e na edição (dia do mês e "até", opcional); bloco "A lançar" com os recorrentes do mês (lançar com data e valor, "só este mês", pular, parar, lançar todos) |
| `/resultado` | Resultado | Resultado orçado e realizado por mês; fechar e reabrir mês |
| `/contas` | Configurações | contas corrente e cartão |
| `/categorias` | Configurações | grupos e categorias |
| `/faturas` | Configurações | faturas por cartão, importações e desfazer, importar fatura |
| `/regras` | Configurações | regras de classificação |
| `/usuarios` | Configurações (só admin) | gerar convite (link e código, mostrados uma vez), lista com situação, revogar |
| `/cadastro` | público (link no login) | cadastro com convite; depois entra direto |

### Padrões do Next 16 com `cacheComponents`

- **Antes de escrever código do front, leia o guia em `web/node_modules/next/dist/docs/`** (as APIs mudaram; ver `web/AGENTS.md`).
- Componente que lê `cookies()` ou `searchParams` fica dentro de `<Suspense>`.
- Ler o relógio (mês atual) exige `await connection()` antes: use `currentYearMonthAtRequest()` ou `todayAtRequest()` (`src/lib/request-date.js`).
- Gravação: Server Action com `runAction(fn)` (`src/lib/action-result.js`), que devolve `{ ok, data }` ou `{ ok: false, error }` já traduzido e repassa o redirect de sessão vencida; depois, `refresh()` de `next/cache`. Ids que vão na URL da API passam por `assertUuid`.
- `<dialog>`: `showModal()` no efeito, sem `close()` na limpeza (o StrictMode do dev monta duas vezes).

### Período mantido entre as telas

O mês e o ano escolhidos ficam no cookie `fin_periodo` (`YYYY-MM`, não sensível).
- O navegador grava o cookie quando um seletor (`MonthSwitcher` ou `YearSwitcher`) aparece. O proxy não grava, porque o prefetch dos links ‹ › trocaria o período sem navegar.
- As páginas usam `selectedPeriodAtRequest(params)`, com a prioridade URL > cookie > mês atual (regra pura em `src/lib/period.js`).
- O Orçamento só abre a visão do mês com `?mes=` na URL. A página inicial fica sempre no mês atual.

### Regras puras do front (testadas)

| Arquivo | Conteúdo |
|---|---|
| `money.js` | texto pt-BR ↔ centavos (`parseBRL`, `formatBRL`, `formatCents`) |
| `dates.js` | mês atual em `America/Sao_Paulo`, `shiftMonth`, `formatDateBR` |
| `period.js` | resolução do período (URL, cookie, atual) |
| `budget-grid.js` | totais da grade do orçamento na tela |
| `transactions.js` | sinal do valor, opções de categoria, totais da lista, `sameKey`, `groupBySameKey`, `isAuto`, `suggestionLabel` |
| `recurring.js` | dias do mês, rótulo do mês e campo `<input type="month">` da repetição |
| `invites.js` | link do convite, leitura do código (puro ou do link), validação do formulário de cadastro |
| `auth-token.js` | leitura do JWT sem verificar assinatura (checagem otimista), opções do cookie, `safeNextPath` |
| `api-errors.js` | tradução das mensagens da API |

---

## 9. Segurança

- Senha com scrypt + salt. Login com mensagem genérica ("Invalid login or password") e limite de 10 falhas por IP a cada 15 minutos.
- JWT HS256, 1 hora, com payload `{ login }`. O `userId` é sempre buscado no banco.
- **Nunca** gravar senha, token ou `Authorization` em log, nem imprimir `DATABASE_URL`, `SEGREDO_JWT` ou o `.env`.
- Token só em cookie `httpOnly` (nunca em `localStorage`). O navegador não chama a API com o token.
- O proxy `/api/*` do Next exige `Origin` igual ao do site em métodos que alteram dados (CSRF) e bloqueia `login`, `register`, `docs` e `newUser`.
- Código do convite: só o hash no banco; o código não vai para o log (`code`, `inviteCode` e `convite` estão na lista de campos mascarados).
- `helmet` com a política padrão, sem `upgrade-insecure-requests` (com a API em http local, essa diretiva quebrava o Swagger).
- Dados pessoais (faturas, planilha, listas de categorias e orçamento) ficam em `dados/`, **fora do git**.
- Limite de login atrás do Next: o backend vê todas as tentativas vindas do IP do servidor Next. O Next repassa `X-Forwarded-For`, mas o backend só usa esse cabeçalho com `TRUST_PROXY`, e isso só é seguro com um proxy reverso confiável na frente sobrescrevendo o cabeçalho. Decidir na hospedagem.

---

## 10. Testes

| Onde | Como | O que cobre |
|---|---|---|
| Backend (`src/**/*.test.js`) | `npm test` na raiz | funções puras: datas da fatura, sinais e reembolso, normalização, leitor da fatura, hash e plano da importação, conferência do total, histórico da planilha, decisão da classificação, totalizador, Resultado, grade, seed |
| Front (`web/src/lib/*.test.js`) | `npm test` em `web/` | dinheiro, datas, período, tradução de erros, totais e agrupamento de lançamentos, sessão |
| Ponta a ponta | scripts descartáveis (fora do repositório) | API numa porta de teste (`PORT=3005 node src/server.js`) e front com `API_URL=http://localhost:3005 npx next start -p 3003`; um usuário de teste com dados prefixados "E2E", apagados no fim; tokens gerados com o segredo e válidos por 5 minutos |

Regras do projeto:
- Lógica de negócio nova vem com teste, de preferência como função pura.
- Mexeu em dinheiro, datas e fuso (`America/Sao_Paulo`), regime de caixa ou isolamento por usuário: escreva teste.
- Não use as portas de dev (3001 e 3002) nos testes.

---

## 11. API: referência rápida

- **Swagger**: `http://localhost:3001/docs`. Clique em "Authorize" e cole o token do `POST /login`.
- **Postman**: importe `docs/postman/financas-api.postman_collection.json` e, se quiser, o ambiente `docs/postman/financas-local.postman_environment.json`.
  1. Preencha as variáveis `login` e `password` (não versione a senha).
  2. Rode Público → Login: o token vai para `{{token}}` e é usado como Bearer em todas as outras requisições.
  3. As criações gravam os ids em variáveis (`accountId`, `cardAccountId`, `groupId`, `categoryId`, `transactionId`, `periodId`, `importId`, `ruleId`, `recurringId`).
  4. Nas importações, selecione o arquivo .xlsx no campo `file` do body.
- Formato: `{ status, message, data, error }`. Valores em centavos. Datas `YYYY-MM-DD`. Ids UUID.

---

## 12. Como evoluir o projeto

### Checklist de uma funcionalidade nova

1. **Planeje a fatia vertical** (backend + front juntos). Mudança no banco: escreva o plano antes.
2. **Banco**: `schemas.js` → `npm run generate` → revise o SQL (dados existentes e checks) → `npm run migrate`.
3. **Backend**: pasta do módulo com routes, controller, service, repository e schemas; função pura + teste para a regra; `applyUserFilter` em toda consulta; `assertReferences` para ids vindos do cliente; `AppError` para erros esperados; registro da rota em `src/modules/private-routes.js`. Rotas fixas (ex.: `/transactions/categorize`) vêm antes das com `:id`.
4. **Documentação da API**: atualize `src/swagger.json` (à mão) e a collection do Postman. Depois, suba a API e confira.
5. **Front**: leia o guia do Next em `web/node_modules/next/dist/docs/`; page.js (Server Component em Suspense) + actions.js (Server Actions com `runAction` e `refresh`) + Client Component; mensagens novas da API em `api-errors.js`.
6. **Teste**: `npm test` nos dois lados, `npm run lint` e `npm run build` em `web/`, e um teste de ponta a ponta em portas de teste.
7. **Atualize o `CLAUDE.md`** ("Estado atual") e esta documentação.

### Estilo

- Indentação com **tabs** nos arquivos JavaScript (o `schemas.js` usa 2 espaços; mantenha o estilo do arquivo).
- Comentários e textos de tela em português; mensagens da API em inglês.
- Mudanças pequenas, por funcionalidade.

---

## 13. Pendências e próximos passos

O backlog completo e atualizado fica no `CLAUDE.md` ("Próximas melhorias").

Funcionalidades adiadas:
- **Projeção de parcelas futuras** nos meses seguintes.
- **Imposto e Provisão Férias como fórmula** (percentual da receita, como na planilha original).

Novas melhorias:
- **Hospedagem em host externo**: proxy reverso com HTTPS, `TRUST_PROXY` para o limite de login, segredos no host, banco de produção separado, migrations no deploy, logs e backup.
- **Visual, UX e identidade visual**: marca, paleta, tipografia, componentes consistentes, estados vazios e uso no celular.
- **Gráficos e dashboard na página inicial**: orçado × realizado, evolução do Resultado, despesas por grupo e categoria.
- **Tela de análises e insights**: comparativos entre meses, maiores gastos e estabelecimentos, categorias que mais extrapolam, tendências e alertas.

Decisões pendentes:
- **`household`**: decidir se a família vai compartilhar o orçamento. Hoje todo dado pertence a um usuário, e a mudança afeta o modelo de dados.

Ideias: importar o extrato da conta corrente; avisar ao fechar um mês com automáticos não revisados; app mobile usando a mesma API.

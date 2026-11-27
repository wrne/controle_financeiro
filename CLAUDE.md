# Meu Controle Financeiro

Controle financeiro pessoal e familiar, em Reais (BRL), sem integrações externas por ora.
Backend em Node (API REST) e front-end em Next.js. No futuro, também mobile (a mesma API serve web e mobile).
Responder sempre em português do Brasil.

## Objetivo do produto

1. Orçamento anual e mensal por categoria, de despesas e de receitas.
2. Acompanhamento durante o mês: quanto já foi gasto e quanto ainda pode ser gasto por categoria.
3. Cadastro de períodos (faturas) do cartão de crédito.
4. Importação da fatura do cartão (xlsx do Itaú), primeiro com categorização manual e depois semi-automática: transação conhecida é categorizada sozinha; desconhecida fica na fila de revisão até o ajuste manual.
5. Página de Resultado: despesas de trabalho, receita, despesas básicas e lucro/prejuízo.

Multiusuário só para separar os dados de cada login (uso pessoal e familiar). Não é o foco do projeto.

## Regra de negócio: despesas do cartão são regime de caixa, não competência

- As despesas do cartão de crédito seguem o **regime de caixa**. Uma despesa pesa no mês em que a fatura é **paga** (mês do vencimento da fatura), e **não** no mês em que a compra foi feita. Competência (mês da compra) não é usada para o cartão.
- A data da compra na fatura é só informativa. Compras parceladas vêm com a data da compra original; o mês de caixa é sempre o do período (fatura) importado.
- Cada parcela pesa na fatura em que aparece, pelo valor da parcela (nunca o total da compra no mês da compra).
- Estorno ou crédito abate a categoria na fatura em que aparece.
- O "pagamento da fatura anterior" que aparece na fatura é ignorado: contá-lo seria contar a mesma despesa duas vezes.
- Conta corrente: o lançamento pesa no mês da sua data (a data em que o dinheiro entra ou sai).
- Todo comparativo (orçado × realizado, Resultado) é feito por **mês de caixa**.
- Padrão: o mês de caixa de uma fatura é o mês do vencimento (a fatura de exemplo vence em 16/11/2026, logo pesa em novembro/2026). Confirmado na planilha original: a aba "Totais por Categoria" compara a fatura de cada mês com o orçamento do mesmo mês. O campo é editável por período. Confirmar com o usuário se algum caso fugir disso.

## Stack e comandos

- Backend: Node 22 (ESM, `"type": "module"`), Express 4, PostgreSQL (Neon, banco de teste), Drizzle ORM, JWT (Bearer), `zod` v3 para validação.
- `npm run dev` sobe a API com nodemon; `npm start` sobe sem nodemon.
- `npm run generate` gera migration a partir de `src/infra/db/schemas.js`; `npm run migrate` aplica no banco.
- `npm run set-password -- <login>` troca a senha de um usuário pelo terminal (entrada oculta; só funciona em terminal interativo).
- `npm run seed -- <login>` carrega grupos, categorias e o orçado de 2026 de `dados/categorias-iniciais.json` e `dados/orcamento-2026.json` (fora do git); confere os totais da planilha e recusa se o login já tiver grupos.
- `npm run classify-from-sheet -- <login> [--apply]` classifica os importados **pendentes** pelo histórico da aba "Realizado - Credito" da planilha (data da compra + valor exatos; a descrição desempata; tarifa sem categoria vai para Banco; categoria arquivada não é usada). Sem `--apply` só mostra o que faria; nunca troca categoria já dada. Regra pura em `src/modules/imports/sheet-history.js`.
- Migrations: quando uma mudança remove e cria coisas ao mesmo tempo, o `drizzle-kit generate` pergunta (de forma interativa) se é renomeação. Gerar em dois passos (primeiro só remoções, depois só criações) para não travar.
- Variáveis de ambiente (ver `.env.example`): `DATABASE_URL`, `SEGREDO_JWT`, `PORT`, `LOG_PATH`; opcionais `CORS_ORIGINS` e `TRUST_PROXY`. O `server.js` falha na partida se faltar `DATABASE_URL` ou `SEGREDO_JWT`.
- Testes: `npm test` na raiz (`node --test`, arquivos `src/**/*.test.js`) e em `web/`. Ao criar lógica de negócio nova (importador, normalização, relatórios), criar testes junto, de preferência como função pura (ex.: `budget-grid.js`, `results-calc.js`, `seed-plan.js`).
- Documentação da API em `/docs` (Swagger), a partir de `src/swagger.json`, mantido à mão: atualizar sempre que uma rota mudar.
- Documentação técnica em `docs/documentacao-tecnica.md` (para importar no Notion) e collection do Postman em `docs/postman/` (gerada a partir das rotas; login grava `{{token}}`). Atualizar as duas junto com o swagger quando rotas, regras ou arquitetura mudarem.
- O `helmet` roda sem `upgrade-insecure-requests`: com a API em http local, essa diretiva fazia o navegador buscar o CSS/JS do Swagger por https e a página ficava em branco.
- Front-end em `web/`: Next.js 16 (App Router, JavaScript, `cacheComponents` ligado), Tailwind CSS 4 sem biblioteca de componentes. Comandos dentro de `web/`: `npm run dev` (porta 3002), `npm run build`, `npm run lint`, `npm test` (`node --test`). Config em `web/.env.local` (ver `web/.env.example`): `API_URL` (backend, porta 3001 no `.env` local).
- O Next 16 mudou APIs (ex.: `middleware` agora é `proxy.js`). Antes de escrever código do front, ler o guia em `web/node_modules/next/dist/docs/` (ver `web/AGENTS.md`). Com `cacheComponents`, componente que lê `cookies()` ou `searchParams` fica dentro de `<Suspense>`.

## Arquitetura e convenções (backend)

- Estrutura por módulo em `src/modules/<modulo>/`: `routes` → `controllers` → `services` → `repositories`, mais `<modulo>-schemas.js` com os schemas `zod`. Módulos atuais: accounts, budget (grade de `budget_items`), categories, categorization (regras e classificação automática), category-groups, imports (importação da fatura), invites (convites e cadastro), months (meses fechados), periods (faturas), recurring (lançamentos recorrentes), results, summary (acompanhamento do mês e consultas do realizado), transactions, users.
- Indentação com **tabs** nos arquivos existentes; manter o estilo do arquivo que estiver editando.
- Respostas sempre via `res.success(data, msg)` e `res.error(status, error, title)`. O status e a mensagem finais vêm do tipo do erro:
  - `AppError(status, mensagem)` (`src/utils/app-error.js`) expõe a mensagem ao cliente;
  - erros conhecidos do Postgres e de JWT viram 409/400/401 controlados;
  - qualquer outro erro vira 500 "Internal error." (o detalhe fica só no log).
- Validação de entrada com `validate({ body, query, params })` (`src/utils/validate.js`). Campos desconhecidos são descartados. PUT recebe só os campos a alterar e exige ao menos um.
- Isolamento por usuário: o `userId` vem do token e fica no AsyncLocalStorage. Todo acesso a tabela de domínio passa por `applyUserFilter`, e o `insert` do `_base-repository.js` grava o `userId`. Nunca aceitar `userId` vindo do cliente.
- Ao receber ids de conta, categoria ou período, chamar `assertReferences` (`src/infra/repositories/ownership-repository.js`): confirma que existem, pertencem ao usuário e que o período é da conta informada. A mensagem é a mesma para "não existe" e "é de outro usuário".
- Recurso inexistente retorna 404 (get, update e delete).

## Segurança (regras)

- Nunca gravar senha, token ou `Authorization` em log. O `logger-middleware` mascara campos sensíveis do body e o `logger` remove `params` de queries que falharam. Manter assim em qualquer log novo.
- Nunca imprimir `DATABASE_URL`, `SEGREDO_JWT` ou o conteúdo do `.env`.
- Login com mensagem genérica ("Invalid login or password"), com limite de 10 falhas por IP a cada 15 minutos. JWT com HS256 e validade de 1h.
- A fatura do cartão e a planilha de planejamento têm dados pessoais: ficam fora do git.
- No front, nunca guardar token em `localStorage`. O token fica em cookie `httpOnly`, e o navegador não deve chamar a API do backend com o token exposto ao JavaScript da página.

## Estado atual

- Entrega 0 (base segura) aplicada: validação com zod, checagem de dono nas referências, PUT e filtros nas listagens, tratamento de erros sem vazar SQL, rate limit no login, CORS opcional, `/health`, índice único em `Users.login`, swagger reescrito.
- Entrega 1, parte backend, aplicada em 2026-11-07 (migrations 0007 e 0008): `category_groups`, `categories` com grupo, ordem e arquivamento, e `budget_items` em centavos (`bigint`, campo `amountCents` na API). A tabela `budget` antiga foi removida. Rotas: `/category-groups`, `/categories`, `/budget/:year` (grade), `PUT /budget/:year/:month/categories/:categoryId`, `POST /budget/:year/replicate`, `/results/:year` (Resultado orçado). Apagar categoria ou grupo em uso dá 409: arquivar com `PUT {archived: true}`.
- Comentários por célula do orçamento (migration 0009, tabela `budget_notes`, até 500 caracteres): `PUT /budget/:year/:month/categories/:categoryId/note` (vazio remove) e `notes` (12 posições) em cada categoria de `GET /budget/:year`. Independem do valor (pode haver comentário sem orçado; remover o valor não apaga o comentário), "replicar" não os copia, categoria arquivada fica só para leitura, e excluir a categoria apaga os comentários (comentário não impede a exclusão). Os comentários da planilha original (nos nomes das categorias e no realizado) ficaram de fora por decisão do usuário.
- Carga feita para o `wrne`: 6 grupos, 49 categorias e 395 valores de 2026; a grade e o Resultado conferem com os "Total mensal" da planilha. Na planilha, Água de mar/abr estava como texto ("R$80") e ficava fora do SUM; aqui entra como R$ 80,00.
- Entrega 2a aplicada em 2026-11-19 (migrations 0010 e 0011; as tabelas `periods` e `transactions` antigas foram recriadas):
  - `accounts` com `closing_day` e `due_day` (só cartão, fixos no mês, diferentes; em mês curto vale o último dia) e arquivamento. O tipo não muda depois de criada. As 3 contas de cartão de teste ficaram com 9 e 16 provisórios.
  - `periods` (faturas): conta + mês de caixa (= mês do vencimento), com início, fechamento e vencimento calculados por `invoiceDates` (`src/modules/periods/period-dates.js`) e gravados. Fechamento com dia maior que o do vencimento cai no mês anterior. Criadas sozinhas por `ensurePeriodRepo` (usado pela importação, 2b); a API só lista.
  - `transactions`: `amount_cents` com sinal em relação à categoria (positivo aumenta o realizado, negativo abate; nunca zero), `cash_year`/`cash_month` gravados (corrente: mês da data; cartão: mês da fatura), categoria anulável (pendente), `note`, `ignored_at` (fora de todos os totais), `reimburses_id`, parcela, `card_last4`, `source` (MANUAL/IMPORT).
  - Lançamento manual só em conta corrente (cartão vem da importação). Importado só muda categoria, observação e ignorar; não se exclui um a um.
  - Reembolso: lançamento negativo ligado à despesa, com a categoria dela, até o valor da despesa somando os reembolsos; abate no mês em que entra (caixa). Trocar a categoria da despesa leva os reembolsos junto; despesa com reembolso não se exclui.
  - `closed_months`: mês fechado usa o realizado no Resultado; aberto usa o orçado (cada mês traz `budget` e `actual`). Só fecha sem pendentes (409).
  - Rotas novas: `PUT /transactions/categorize` (vários ids), `GET /summary/:year/:month` (orçado × realizado × saldo por categoria, mais pendentes), `GET /months/:year`, `PUT /months/:year/:month`. Realizado = categorizado e não ignorado.
- Telas da 2a (Contas e Categorias ficam no menu "Configurações", ao lado do usuário): `contas`, `lancamentos` (mês de caixa, filtros por conta e pendentes/ignorados, categoria direto na linha, seleção em lote com "Iguais" = mesma descrição, novo/editar/reembolso/ignorar/excluir), `acompanhamento`, hoje `resumo` (totalizador do mês; quando o realizado passa do orçado, os cards mostram "Extrapolou" e "Receita extra") e `resultado` com fechar/reabrir mês e as linhas orçado e realizado. Validadas pelo usuário e commitadas em 2026-11-23.
- Entrega 2b aplicada em 2026-11-24 (migration 0012, só acréscimos; `exceljs` e `multer` no backend):
  - `import_batches` (arquivo, fatura, vencimento, aberta/fechada, total do cabeçalho e das linhas, contagens) e, em `transactions`, `description_norm` (também nos manuais), `import_batch_id` e `dedup_hash` (único por conta; check: `source = IMPORT` ⇔ hash e lote preenchidos).
  - Leitor `src/modules/imports/itau-invoice.js` (puro, acha cabeçalho e tabela pelo texto dos títulos; descarta nome/agência/conta; "Pagamento…" não é gravado; tipos PURCHASE/CREDIT/FEE) sobre `xlsx-rows.js` (exceljs). Normalização em `src/modules/transactions/description-norm.js` (lista `CITIES` pode crescer). Hash e diferença em `import-plan.js`.
  - Hash = data + descrição básica (minúsculas, sem acento, espaços colapsados; **não** a normalizada, para a lista de cidades poder mudar sem duplicar) + valor + parcela + final do cartão + ocorrência (linhas idênticas no mesmo arquivo).
  - Rotas: `POST /imports/preview` (multipart `file` + `accountId`, não grava), `POST /imports` (+ `removeMissing`), `GET /imports`, `GET/DELETE /imports/:id` (desfaz só a mais recente da fatura). Mês de caixa = mês do vencimento do arquivo; aviso se diferir dos dias da conta. Mês fechado bloqueia importar e desfazer (409); reembolso ligado bloqueia desfazer/remover (409). Upload até 2 MB, só .xlsx (`src/utils/upload.js`). `GET /periods` traz `totalCents`, `transactionCount`, `pendingCount` e `importCount`.
  - Telas: `faturas` (faturas por cartão no ano, importações com "Desfazer", diálogo de importação com conferência antes de gravar; o arquivo vai pelo proxy `/api` com `FormData`, não por Server Action) e a fila de pendentes agrupados pela descrição normalizada ("Aplicar aos N", ou um a um), hoje o modo "Agrupado" de Lançamentos. "Iguais" em Lançamentos usa `descriptionNorm`. `CategorySelect` virou componente (`web/src/components/category-select.js`).
  - Ajustes de UX (2026-11-25): menu principal Início, Resumo por Mês (`/resumo`, o antigo Acompanhamento), Orçamento, Lançamentos, Resultado; "Configurações" tem Contas, Categorias e Faturas. A tela Classificar virou o modo "Agrupado" de Lançamentos (`?visao=agrupado`; com `?filtro=pendentes` é a fila de classificação; o filtro Pendentes mostra a contagem do mês). Seletores de mês e de ano em `web/src/components/period-switcher.js`: ‹ › e um popover para ir direto a um mês/ano, com "mês atual".
  - Período mantido entre as telas: cookie `fin_periodo` (YYYY-MM, não sensível), gravado pelo navegador quando um seletor aparece (não pelo proxy: o prefetch dos links ‹ › trocaria o período sem navegar). As páginas usam `selectedPeriodAtRequest(params)` (URL > cookie > mês atual; regra pura em `web/src/lib/period.js`). O Orçamento só abre a visão do mês com `?mes=` na URL. A página inicial continua no mês atual.
  - Dados do `wrne` (2026-11-25): faturas de jan a out/2026 importadas no "Itaú - LatamPass" (jan pelo usuário, fev a out pela API); 701 lançamentos classificados pela planilha (`classify-from-sheet`); ficaram ~213 pendentes (setembro quase inteiro e parte de junho e agosto não estão na planilha; 2 de "Pós Graduação", arquivada). Novembro e dezembro **não** foram importados de propósito: ficam para testar a categorização automática da Entrega 3.
- Entrega 3 aplicada em 2026-11-25 (migration 0013, só acréscimos):
  - `transactions.category_source` (`MANUAL`, `RULE`, `HISTORY`; vazio sem categoria; check). Toda categoria dada pelo usuário (PUT, categorize, criação, `classify-from-sheet`) grava `MANUAL`; confirmar um automático = categorizar com a mesma categoria. Os já classificados viraram `MANUAL` na migration.
  - `categorization_rules` (EXACT ou PREFIX, `pattern` em minúsculas/sem acento/sem espaço em volta de "*", sem cortar cidade; `mode` AUTO ou SUGGEST; único por usuário+tipo+padrão; some com a categoria).
  - Decisão em `src/modules/categorization/categorize-calc.js` (puro, testado), definida pelo usuário: regra exata → prefixo AUTO → histórico (**só `MANUAL`**; 2+ classificações todas iguais classifica sozinho; 1 classificação só sugere; categorias diferentes sugere a mais frequente, empate nada) → prefixo SUGGEST. Categoria arquivada não é usada. O histórico é calculado na hora (sem tabela de aprendizado); a sugestão também (campo `suggestion` em cada pendente de `GET /transactions`).
  - Roda na importação (lote novo; a prévia mostra `categorization`) e em `POST /transactions/auto-categorize {year, month}`. `GET /transactions?auto=true` e `autoCount` em `GET /months/:year`. CRUD em `/categorization-rules` (com `matchCount`).
  - Telas: Lançamentos com filtro "Automáticos" (contagem; "confirmar" na linha), botão "Classificar pelo histórico", "sugestão: X (n de m vezes)" nos pendentes; no agrupado, categoria sugerida já escolhida, "Confirmar" e "sempre" (cria regra exata AUTO). Configurações → Regras. A importação mostra quantas entram classificadas e leva a "Revisar automáticos".
  - Regras do `wrne` (pedido do usuário, só sugerem): `ifd*` → Restaurantes; `mercadolivre*` e `mercado*mercadoliv` → Compras; `amazon` → Compras (o histórico vence: Prime continua em Assinaturas). Ensaio de setembro (não aplicado, o usuário vai testar): 109 pendentes → 50 sozinhos, 35 com sugestão do histórico, 7 com sugestão por regra, 17 sem nada.
  - Falta validar no navegador. Fora do escopo: recorrentes e projeção de parcelas.
- Lançamentos recorrentes aplicados em 2026-11-26 (migration 0014, só acréscimos), com regras definidas pelo usuário:
  - Só mensais e só em conta corrente. `recurring_transactions` (conta, categoria, descrição, dia 1 a 31 com último dia em mês curto, início e fim opcional, observação), `recurring_amounts` (histórico de valores: "a partir de tal mês, X") e `recurring_skips` (mês pulado). `transactions.recurring_id`, único por recorrente + mês de caixa.
  - **Previstos para confirmar**: em cada mês ativo aparecem em Lançamentos como "A lançar", fora do realizado, até serem lançados (um a um ou "Lançar todos") ou pulados. Ocorrências calculadas na hora (`buildOccurrences` em `src/modules/recurring/recurring-calc.js`, puro e testado), sem tabela de ocorrências.
  - **Reajuste**: o valor novo vale do mês em diante e substitui reajustes posteriores; meses anteriores e já lançados não mudam. Ao lançar com outro valor, reajusta, a não ser com "só este mês" (`onlyThisMonth`). Editar o valor de um lançado de recorrente oferece "Aplicar aos próximos meses" (marcado).
  - Lançado vira lançamento `MANUAL` (ensina o histórico); a data muda só dentro do mês; excluir o lançado volta para "a lançar"; lançar um pulado desfaz o pulo. Mês fechado bloqueia lançar e pular (409). Recorrente com lançamentos não se exclui pela rota (409): parar a repetição.
  - **Cadastro no próprio lançamento** (pedido do usuário em 2026-11-27: nada de tela separada): "Repetir todo mês" no novo lançamento e na edição, com dia do mês (acompanha a data) e "até" opcional. API: `recurrence` em `POST /transactions` (cria lançamento e recorrente juntos; categoria obrigatória; reembolso não repete) e em `PUT /transactions/:id` (objeto liga ou muda dia/prazo; `null` para depois do mês do lançamento). No lançado, descrição, categoria e observação novas seguem para os próximos.
  - Rotas: `/recurring` (CRUD, sem tela), `PUT /recurring/:id/amount`, `GET /recurring/occurrences?year&month`, `POST /recurring/:id/launch`, `POST /recurring/launch-all`, `PUT /recurring/:id/skip`, `POST /recurring/:id/stop` (encerra no mês anterior; sem lançamento antes, exclui); `GET /summary` traz `recurring` (a lançar, despesa e receita).
  - Telas: bloco "A lançar" em Lançamentos (Lançar, Pular, Parar, Lançar todos; só sem filtro de situação; marca "recorrente" nos lançados); "Recorrentes a lançar" nos cards do Resumo por Mês.
  - Falta validar no navegador. Fora do escopo: outras frequências, preencher o orçamento a partir dos recorrentes.
- Cadastro de usuários por convite aplicado em 2026-11-27 (migration 0015, só acréscimos), com regras definidas pelo usuário:
  - A própria pessoa se cadastra, mas só com convite gerado pelo admin: vale 24 horas e um cadastro só. Tabela `invites` com o hash SHA-256 do código (o código, 24 bytes em base64url, aparece uma vez), validade calculada no banco, `used_at`/`used_by`. Regras puras em `src/modules/invites/invite-code.js`.
  - Rotas: `POST /invites`, `GET /invites`, `DELETE /invites/:id` (só admin; revoga não usado, usado dá 409), `POST /register` (público, perfil sempre `user`, limite de 10 falhas por IP em 15 min) e `GET /me` (nome, login, perfil).
  - O convite é travado (`FOR UPDATE`) e conferido antes de criar o usuário: sem convite válido não se descobre login existente; o mesmo código ao mesmo tempo só passa uma vez; login repetido (409) não gasta o convite. Mesma mensagem para convite inexistente, vencido ou usado.
  - Telas: link "Criar conta" no login → `/cadastro` (pública; aceita `?convite=` ou o link colado; `referrer: no-referrer`; entra logado depois). Configurações → Usuários (`/usuarios`, item só para admin via `/me`): gerar convite (link e código com copiar, mostrados uma vez), lista com situação e revogar.
  - O código não vai para o log (`code`, `inviteCode` e `convite` mascarados) e `register` é bloqueado no proxy `/api`.
  - Falta validar no navegador. Fora do escopo: recuperar e trocar senha pela tela, `household`.
- Faturas reais em `dados/` (jan a nov/2026 pagas, dez/2026 aberta; fora do git), todas importadas sem erro num teste. Formato (aba única): cabeçalho com nome/agência/conta (ignorar), "Valor (parcial)" e vencimento; linhas com Data, Lançamento, Parcelamento ("Parcela 2 de 12"), Valor, Titularidade, Nome, Tipo do cartão e "****1234". O pagamento anterior vem como "Pagamento Com Saldo"; créditos: "Credito Prov Contestacao", "Cancelamento De Compra - …", "Redução Mensalidade - …". A soma sem o pagamento bate com o cabeçalho, exceto quando a fatura anterior não foi paga inteira: aí o cabeçalho traz também esse saldo (total anterior − pagamento), que não é lançado de novo (já pesou no mês anterior); a conferência mostra "confere com o saldo da fatura anterior" (`checkTotals`, status `CARRY`) quando a fatura anterior fechada já foi importada. Fatura paga traz "Fatura Paga - Mês/Ano" e "Valor"; aberta, "Valor (parcial)". O vencimento real é o dia 15, adiado para o dia útil seguinte (15 a 18); a conferência aceita até 4 dias depois do calculado. Pelas datas das compras, o fechamento fica por volta do dia 7. A cidade vem cortada em 13 caracteres e compras no exterior terminam com outro país ("…san franciscousa"). Descrições vêm com a cidade colada ("…sao Paulobra") ou em colunas de largura fixa ("… Sao Paulo     Bra").
- Telas da Entrega 1 em `web/src/app/(app)/`: `categorias` (criar, renomear, reordenar, mover, arquivar e excluir grupos e categorias), `orcamento` (grade anual editável com subtotais e visão do mês; ?ano= e ?mes=), `resultado` (Resultado orçado por mês e no ano) e a página inicial com o Resultado do mês atual. Gravações por Server Actions (`actions.js` de cada tela, com `runAction` de `web/src/lib/action-result.js`, que repassa o redirect de sessão vencida). A grade recalcula os totais na tela (`web/src/lib/budget-grid.js`). Validada pelo usuário no navegador em 2026-11-08.
- Fundação do front (Entrega 1.0) feita em `web/`: login por Server Action, sessão em cookie `httpOnly` `fin_session` (vence junto com o JWT, 1h; sem refresh token), `src/proxy.js` redireciona para `/login` sem sessão válida, "Sair" apaga o cookie, layout base, `src/lib/money.js` (texto pt-BR ↔ centavos, com testes) e `MoneyInput`. - Como o front fala com a API: Server Components e Server Actions usam `api()` de `web/src/lib/api.js`; Client Components usam `apiClient()` de `web/src/lib/api-client.js`, que chama `/api/<caminho>` (route handler `web/src/app/api/[...path]/route.js`), e esse repassa ao backend com o token. Requisição que altera dados exige `Origin` do próprio site (CSRF).

## Modelo de dados alvo

- **Valores em centavos, inteiro.** Conversão para R$ só na borda (tela). Evitar soma de texto/ponto flutuante. A API recebe e devolve inteiros em centavos, com o sufixo `Cents` no nome do campo (ex.: `amountCents`) para não haver ambiguidade (proposta; confirmar na Entrega 1).
- **Categoria tem grupo.** `category_groups` (nome, `kind`, classificação de resultado) e `categories` (grupo, nome). O `kind` é `RECEITA` ou `DESPESA`. Em grupos de despesa a classificação é `TRABALHO`, `BASICO` ou `INVESTIMENTO` e define como a categoria entra no Resultado. A identidade da categoria é o **id**, nunca o nome ("Outros" existe em mais de um grupo).
- **Forma de pagamento vem da conta**, não da categoria. `accounts.type` hoje: 1 = conta corrente, 2 = cartão de crédito.
- **`budget_items`**: categoria + ano + mês (calendário) + valor em centavos, único por usuário, categoria, ano e mês. Vale para receitas e despesas. Não depende de conta nem de período. Ação de "replicar para os meses seguintes" (o valor de uma categoria muda ao longo do ano).
- **`periods`** (fatura do cartão): conta, início, fechamento, **vencimento** e **mês de caixa** (= mês do vencimento). Feito na 2a.
- **`transactions`**: feito na 2a e 2b (ver "Estado atual"). Sem categoria = pendente de revisão.
- **`import_batches`**: feito na 2b (arquivo, período e totais; a deduplicação é pelo `dedup_hash` da transação).
- **`categorization_rules`** (Entrega 3): descrição normalizada → categoria, com confiança. Categorizar manualmente cria ou atualiza a regra.
- **Receita**: orçada por categoria e mês em `budget_items`, e realizada em lançamentos (`transactions`) de categorias de grupos `RECEITA`.

### Regras do Resultado

> Receita bruta − Despesas de trabalho = Receita antes de investimentos − Investimentos = Receita líquida − Despesas pessoais = **Resultado líquido**

Receita bruta = soma das categorias de grupos `RECEITA`. Despesas de trabalho, investimentos e despesas pessoais = soma das categorias de despesa conforme a classificação do grupo (`TRABALHO`, `INVESTIMENTO`, `BASICO`).

Mês com realizado usa o realizado; mês sem realizado usa o orçado (mesma regra da aba "Renda" da planilha original: `realizado` se for número, senão `orçado`). Na Entrega 1 só existe orçado.

Nem tudo vem do cartão (imposto, provisão de férias, aluguel, pensão): vem de lançamento manual ou de recorrente.

## Importação da fatura (Itaú, xlsx)

Formato observado na fatura de exemplo:

- O cabeçalho do arquivo traz nome, agência e conta: **ignorar** esses campos.
- Campo de parcela próprio (`Parcela 2 de 12`): não extrair da descrição. As parcelas vêm com a **data da compra original**; o período da fatura **não** pode ser deduzido pela data (ver regime de caixa acima): vem do arquivo importado (vencimento).
- Tipos de linha: compra normal; pagamento da fatura anterior (não é despesa nem receita: ignorar); estorno ou crédito (valor negativo, abate a categoria); tarifas do cartão (`Mensalidade - Plano Do Cartão`, `Itaú Avisa`); parcelas.
- Vários cartões virtuais (finais diferentes): guardar só `card_last4` na transação, sem criar uma conta por cartão.
- Conferência automática: o total do cabeçalho é a soma das linhas **sem** o pagamento da fatura anterior. Avisar se não bater.
- A fatura pode estar aberta (`Valor (parcial)`): a importação precisa ser **idempotente**. Hash de deduplicação = data + descrição (minúsculas, sem acento, espaços colapsados) + valor + parcela + final do cartão + ocorrência.

### Normalização da descrição (chave das regras)

Minúsculas, sem acento, sem sufixo de parcela (`NN/NN`), sem cidade e `BRA` coladas no fim, espaços colapsados. Exemplos de variação real: `SEMPRE DE SAMSUNG 06/21SAO PAULO BRA`, `Sempre De Samsung Sao Paulo Bra` e `Leiturinha S.a 07/12`. Há comerciantes com sufixo variável (`amazonmktplc*qualquer-vendedor`): resolver com regra por prefixo.

Guardar a descrição normalizada em cada transação **desde a Entrega 2**, mesmo antes das regras existirem: assim as categorizações manuais já alimentam o histórico.

Categorizar sozinho só quando o histórico aponta para uma categoria dominante; se a descrição aparece em mais de uma categoria, sugerir e pedir confirmação. Um teste rápido com o histórico da planilha deu match exato em cerca de 80% das linhas da fatura de exemplo (estimativa). O histórico categorizado da planilha original (aba "Realizado - Credito") serve para popular as regras iniciais.

## Plano de entregas

Trabalho por funcionalidade (fatia vertical): cada entrega muda **backend e front-end juntos** e só começa a próxima depois da anterior validada pelo usuário.

### Pré-requisitos gerais (antes da Entrega 1)

1. **Entrega 0 rodando:** `npm install`, `npm run generate`, `npm run migrate` e `npm run dev` funcionando, e a senha do admin trocada.
2. **Fundação do front (Entrega 1.0):** projeto Next.js, login e sessão por cookie `httpOnly`, cliente da API, layout base, formatação e entrada de valores em BRL (digitou "1.234,56" → 123456 centavos). Feita (ver "Estado atual"): login a cada hora, sem refresh token; logout só no Next (apaga o cookie).
3. **Lista inicial de grupos e categorias** (com `kind` e classificação do Resultado): feita e confirmada em `dados/categorias-iniciais.json` (fora do git: tem nomes pessoais). 6 grupos e 49 categorias. Decisões: "Gastos Débito" e "Gastos Crédito" da planilha viraram "Despesas fixas" e "Dia a dia"; "Compras Parceladas" é uma categoria só, no "Dia a dia"; tarifas do cartão vão para "Banco". Imposto, Provisão Férias e a renda orçada são fórmulas na planilha (percentual da receita, valor-hora); na Entrega 1 são valores digitados, e uma regra automática fica para depois.

### Entrega 1: preenchimento do orçamento e resultado líquido

Objetivo: preencher o orçamento de despesas e receitas por categoria, mês e ano, e ver o resultado líquido orçado.

- Backend:
  - migration do novo modelo (centavos, `category_groups`, `categories` com grupo, `budget_items`; substitui o `budget` antigo);
  - CRUD de grupos e categorias (incluindo editar, e arquivar em vez de apagar categoria em uso);
  - endpoints da grade de orçamento por ano (categoria × 12 meses), gravação de um valor e "replicar para os meses seguintes";
  - endpoint do Resultado orçado por mês e por ano.
- Front: fundação (1.0), cadastro de grupos e categorias, grade de orçamento anual editável com subtotais por grupo e visão do mês, painel do Resultado líquido (mensal e anual).
- Pré-requisitos próprios: os gerais acima.

### Entrega 2: realizado, comparativo com o orçamento e importação da fatura (categorização manual)

Objetivo: lançar o realizado, comparar com o orçado ("quanto já gastei e quanto ainda posso gastar por categoria") e importar a fatura categorizando à mão.

- Backend:
  - cadastro de contas (corrente e cartão) e de períodos/faturas com vencimento e mês de caixa;
  - novo modelo de `transactions` e `import_batches`, importador do xlsx do Itaú (tipos de linha, conferência de total, idempotência por hash, descrição normalizada);
  - lançamentos manuais (receitas realizadas e despesas fora do cartão);
  - categorização manual de transação (uma ou várias);
  - endpoints de orçado × realizado × saldo por categoria e mês de caixa, e Resultado com a regra "realizado, senão orçado".
- Front: telas de contas e faturas, upload da fatura com resumo da conferência, lista das transações importadas com escolha de categoria, lançamentos manuais, comparativo orçado × realizado por categoria, Resultado com realizado.
- Pré-requisitos: Entrega 1 concluída (categorias, grupos e orçamento); biblioteca de leitura de xlsx e recebimento de arquivo (multipart) no backend, com limite de tamanho (o limite do JSON hoje é 100kb); ao menos uma conta corrente e uma conta de cartão cadastradas; a regra de regime de caixa acima.
- Fora do escopo: lançamentos recorrentes e projeção de parcelas futuras.

### Entrega 3: categorização semi-automática e fila de revisão

Objetivo: transação conhecida é categorizada sozinha na importação; as demais ficam numa fila de revisão.

- Backend: `categorization_rules`, função de normalização (testada com as variações reais), regras por prefixo, confiança (só aplica sozinho com categoria dominante), carga inicial das regras a partir do histórico da planilha, aplicar regra nova às pendentes, endpoint da fila de revisão.
- Front: fila de revisão com sugestões, "aplicar a todas iguais", gestão de regras.
- Pré-requisitos: Entrega 2 concluída, com a descrição normalizada já guardada nas transações; o histórico categorizado da planilha original exportado em arquivo para a carga inicial (dados pessoais: fora do git).

## Próximas melhorias (backlog)

As Entregas 0 a 3, os lançamentos recorrentes e o cadastro por convite estão concluídos. Itens levantados, ainda sem ordem definida; cada um vira uma entrega (fatia vertical, backend e front juntos) e começa com um plano aprovado pelo usuário.

Funcionalidades adiadas das entregas anteriores:
- **Projeção de parcelas futuras:** mostrar nos meses seguintes as parcelas que ainda vão cair no cartão ("Parcela 7 de 10" → mais 3 meses), no orçamento e no Resumo por Mês.
- **Imposto e Provisão Férias como fórmula:** percentual da receita (e renda por valor-hora), como na planilha original; hoje são valores digitados.

Novas:
- **Hospedagem em host externo:** sair do ambiente local. Envolve proxy reverso com HTTPS na frente do Next, `TRUST_PROXY` no backend (resolve o limite de login, ver "Decisões pendentes"), variáveis de ambiente e segredos no host, banco de produção separado do de teste, migrations no deploy, logs e backup.
- **Melhorias visuais, de UX e identidade visual:** nome e marca, paleta e tipografia, componentes consistentes, estados vazios, carregamento e erro, uso no celular.
- **Gráficos e dashboard na página inicial:** acompanhamento visual do mês e do ano (orçado × realizado, evolução do Resultado, despesas por grupo e categoria).
- **Tela de análises e insights:** comparativos entre meses, maiores gastos e estabelecimentos, categorias que mais extrapolam, tendências e alertas.

Ideias soltas (sem pedido do usuário ainda):
- Recuperar e trocar a senha pela tela (hoje só `npm run set-password`).
- Importar o extrato da conta corrente (arquivo, sem integração com o banco).
- Avisar ao fechar um mês que ainda tem lançamentos automáticos não revisados.
- App mobile usando a mesma API (previsto desde o início).

## Decisões pendentes

- **Limite de login atrás do Next:** o backend vê todas as tentativas vindas do IP do servidor Next, então o limite de 10 falhas vale para todos juntos. O Next repassa o IP do navegador em `X-Forwarded-For`, mas o backend só o usa com `TRUST_PROXY`, e isso só é seguro com um proxy reverso confiável na frente do Next sobrescrevendo esse cabeçalho. Decidir na hospedagem.
- **`household`:** se a família for compartilhar o mesmo orçamento, adicionar esse conceito (hoje todo dado pertence a um usuário). Decidir antes de ter dados reais.

Decisões mantidas: Drizzle e JavaScript no backend (sem migrar para TypeScript agora). Front em `web/` no mesmo repositório, em JavaScript, falando com a API pelo servidor do Next (cookie `httpOnly`, sem CORS), com novo login a cada hora (sem refresh token por ora).

## Como trabalhar neste projeto

- Mudanças pequenas e por funcionalidade; mostrar o plano antes de alterar o schema do banco.
- Pedir confirmação antes de `npm run migrate`, de apagar dados (`npm run clear-db` apaga as tabelas de domínio) e de qualquer commit. O banco do Neon hoje é só de teste.
- Depois de alterar rotas: atualizar `src/swagger.json` e rodar a API para conferir. Depois de alterar telas: abrir no navegador e conferir o fluxo.
- Ao mexer em valores monetários, em datas e fusos (usar `America/Sao_Paulo`), na regra de regime de caixa ou no isolamento por usuário, escrever teste.
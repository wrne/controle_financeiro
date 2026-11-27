import { sql } from 'drizzle-orm'
import {
  pgTable,
  uuid,
  varchar,
  integer,
  smallint,
  bigint,
  boolean,
  date,
  timestamp,
  index,
  uniqueIndex,
  check
} from 'drizzle-orm/pg-core'

/**
 * Campos padrão reutilizáveis
 */
const timestamps = {
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull()
}

/**
 * USERS
 */
export const users = pgTable('Users', {
  id: uuid('id').primaryKey(),
  name: varchar('name', { length: 50 }).notNull(),
  password: varchar('password', { length: 161 }).notNull(),
  role: varchar('role', { length: 15 }).notNull(),
  login: varchar('login', { length: 50 }).notNull(),

  ...timestamps
}, (table) => ({
  loginUq: uniqueIndex('users_login_uq').on(table.login)
}))

/**
 * INVITES
 * Convite de cadastro gerado por um admin: vale 24 horas e um cadastro só. Guarda só o hash (SHA-256) do código,
 * que aparece uma vez para o admin. Usado = used_at e used_by preenchidos juntos.
 */
export const invites = pgTable('invites', {
  id: uuid('id').defaultRandom().primaryKey(),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  codeHash: varchar('code_hash', { length: 64 }).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  usedBy: uuid('used_by').references(() => users.id),

  ...timestamps
}, (table) => ({
  codeHashUq: uniqueIndex('invites_code_hash_uq').on(table.codeHash),
  createdByIdx: index('invites_created_by_idx').on(table.createdBy),
  usedCk: check('invites_used_ck', sql`(${table.usedAt} is null) = (${table.usedBy} is null)`)
}))

/**
 * ACCOUNTS
 * type: 1 = conta corrente, 2 = cartão de crédito. Cartão tem dia de fechamento e de vencimento
 * (fixos no mês; em mês mais curto vale o último dia). Conta corrente não tem esses dias.
 */
export const accounts = pgTable('accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: varchar('name', { length: 40 }).notNull(),
  type: integer('type').notNull(),
  closingDay: smallint('closing_day'),
  dueDay: smallint('due_day'),
  archivedAt: timestamp('archived_at'),

  ...timestamps
}, (table) => ({
  idIdx: index('accounts_id_idx').on(table.id),
  userIdx: index('accounts_user_idx').on(table.userId),
  typeCk: check('accounts_type_ck', sql`${table.type} in (1, 2)`),
  daysCk: check('accounts_days_ck', sql`(${table.type} = 1 and ${table.closingDay} is null and ${table.dueDay} is null) or (${table.type} = 2 and ${table.closingDay} between 1 and 31 and ${table.dueDay} between 1 and 31 and ${table.closingDay} <> ${table.dueDay})`)
}))

/**
 * CATEGORY GROUPS
 * kind: RECEITA ou DESPESA. result_class (só despesa): TRABALHO, BASICO ou INVESTIMENTO,
 * e define em que linha do Resultado a categoria entra.
 */
export const categoryGroups = pgTable('category_groups', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: varchar('name', { length: 40 }).notNull(),
  kind: varchar('kind', { length: 10 }).notNull(),
  resultClass: varchar('result_class', { length: 15 }),
  sortOrder: integer('sort_order').notNull().default(0),
  archivedAt: timestamp('archived_at'),

  ...timestamps
}, (table) => ({
  userNameUq: uniqueIndex('category_groups_user_name_uq').on(table.userId, table.name),
  kindCk: check('category_groups_kind_ck', sql`${table.kind} in ('RECEITA', 'DESPESA')`),
  resultClassCk: check('category_groups_result_class_ck', sql`(${table.kind} = 'RECEITA' and ${table.resultClass} is null) or (${table.kind} = 'DESPESA' and ${table.resultClass} in ('TRABALHO', 'BASICO', 'INVESTIMENTO'))`)
}))

/**
 * CATEGORIES
 * A identidade é o id: o mesmo nome pode existir em grupos diferentes ("Outros").
 */
export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  groupId: uuid('group_id').notNull().references(() => categoryGroups.id),
  name: varchar('name', { length: 40 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  archivedAt: timestamp('archived_at'),

  ...timestamps
}, (table) => ({
  groupNameUq: uniqueIndex('categories_group_name_uq').on(table.groupId, table.name),
  userIdx: index('categories_user_idx').on(table.userId)
}))

/**
 * PERIODS (faturas do cartão)
 * Uma por conta e mês de caixa. O mês de caixa é o do vencimento: a fatura inteira (parcelas inclusive)
 * pesa nesse mês. As datas são calculadas a partir dos dias da conta quando a fatura é criada e ficam
 * gravadas (mudar os dias da conta não altera faturas já existentes).
 */
export const periods = pgTable('periods', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  cashYear: smallint('cash_year').notNull(),
  cashMonth: smallint('cash_month').notNull(),
  startDate: date('start_date').notNull(),
  closingDate: date('closing_date').notNull(),
  dueDate: date('due_date').notNull(),

  ...timestamps
}, (table) => ({
  accountCashMonthUq: uniqueIndex('periods_account_cash_month_uq').on(table.accountId, table.cashYear, table.cashMonth),
  userIdx: index('periods_user_idx').on(table.userId),
  cashMonthCk: check('periods_cash_month_ck', sql`${table.cashMonth} between 1 and 12`),
  datesCk: check('periods_dates_ck', sql`${table.startDate} <= ${table.closingDate} and ${table.closingDate} <= ${table.dueDate}`)
}))

/**
 * BUDGET ITEMS
 * Orçado de uma categoria num mês do calendário, em centavos. Sem linha = sem orçado.
 */
export const budgetItems = pgTable('budget_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  categoryId: uuid('category_id').notNull().references(() => categories.id),
  year: smallint('year').notNull(),
  month: smallint('month').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),

  ...timestamps
}, (table) => ({
  userCategoryMonthUq: uniqueIndex('budget_items_user_category_year_month_uq').on(table.userId, table.categoryId, table.year, table.month),
  userYearIdx: index('budget_items_user_year_idx').on(table.userId, table.year),
  monthCk: check('budget_items_month_ck', sql`${table.month} between 1 and 12`),
  yearCk: check('budget_items_year_ck', sql`${table.year} between 2000 and 2100`),
  amountCk: check('budget_items_amount_ck', sql`${table.amountCents} >= 0`)
}))

/**
 * BUDGET NOTES
 * Comentário de uma célula do orçamento (categoria + ano + mês). Separado de budget_items: pode existir
 * comentário sem valor, e remover o valor não apaga o comentário. Some junto com a categoria.
 */
export const budgetNotes = pgTable('budget_notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  categoryId: uuid('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
  year: smallint('year').notNull(),
  month: smallint('month').notNull(),
  note: varchar('note', { length: 500 }).notNull(),

  ...timestamps
}, (table) => ({
  userCategoryMonthUq: uniqueIndex('budget_notes_user_category_year_month_uq').on(table.userId, table.categoryId, table.year, table.month),
  userYearIdx: index('budget_notes_user_year_idx').on(table.userId, table.year),
  monthCk: check('budget_notes_month_ck', sql`${table.month} between 1 and 12`),
  yearCk: check('budget_notes_year_ck', sql`${table.year} between 2000 and 2100`),
  noteCk: check('budget_notes_note_ck', sql`length(trim(${table.note})) > 0`)
}))

/**
 * IMPORT BATCHES
 * Uma importação de fatura do cartão (arquivo xlsx do Itaú) numa fatura (period). Guarda a conferência
 * (total do cabeçalho × soma das linhas sem o pagamento anterior) e as contagens. Desfazer a importação
 * apaga os lançamentos que ela criou (import_batch_id) e o próprio registro.
 */
export const importBatches = pgTable('import_batches', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  periodId: uuid('period_id').notNull().references(() => periods.id),

  fileName: varchar('file_name', { length: 200 }).notNull(),
  dueDate: date('due_date').notNull(),
  partial: boolean('partial').notNull(),
  headerTotalCents: bigint('header_total_cents', { mode: 'number' }),
  linesTotalCents: bigint('lines_total_cents', { mode: 'number' }).notNull(),
  insertedCount: integer('inserted_count').notNull(),
  duplicateCount: integer('duplicate_count').notNull(),
  removedCount: integer('removed_count').notNull(),

  ...timestamps
}, (table) => ({
  userIdx: index('import_batches_user_idx').on(table.userId),
  periodIdx: index('import_batches_period_idx').on(table.periodId),
  countsCk: check('import_batches_counts_ck', sql`${table.insertedCount} >= 0 and ${table.duplicateCount} >= 0 and ${table.removedCount} >= 0`)
}))

/**
 * RECURRING TRANSACTIONS (lançamentos recorrentes)
 * Mensais e só em conta corrente. Em cada mês ativo (início ≤ mês ≤ fim; sem fim = sem prazo) aparecem como
 * "a lançar" e só entram no realizado depois de lançados (viram um lançamento com recurring_id).
 * Dia que não existe no mês vira o último dia. O valor fica em recurring_amounts (histórico de reajustes).
 */
export const recurringTransactions = pgTable('recurring_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  categoryId: uuid('category_id').notNull().references(() => categories.id),
  description: varchar('description', { length: 200 }).notNull(),
  dayOfMonth: smallint('day_of_month').notNull(),
  startYear: smallint('start_year').notNull(),
  startMonth: smallint('start_month').notNull(),
  endYear: smallint('end_year'),
  endMonth: smallint('end_month'),
  note: varchar('note', { length: 500 }),

  ...timestamps
}, (table) => ({
  userIdx: index('recurring_transactions_user_idx').on(table.userId),
  dayCk: check('recurring_transactions_day_ck', sql`${table.dayOfMonth} between 1 and 31`),
  startCk: check('recurring_transactions_start_ck', sql`${table.startMonth} between 1 and 12 and ${table.startYear} between 2000 and 2100`),
  endCk: check('recurring_transactions_end_ck', sql`(${table.endYear} is null and ${table.endMonth} is null) or (${table.endMonth} between 1 and 12 and ${table.endYear} * 12 + ${table.endMonth} >= ${table.startYear} * 12 + ${table.startMonth})`),
  noteCk: check('recurring_transactions_note_ck', sql`${table.note} is null or length(trim(${table.note})) > 0`)
}))

/**
 * RECURRING AMOUNTS
 * Histórico de valores do recorrente: "a partir de from_year/from_month, o valor é amount_cents" (com sinal, como
 * em transactions). O valor de um mês é o da versão mais recente que já vale nele.
 */
export const recurringAmounts = pgTable('recurring_amounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  recurringId: uuid('recurring_id').notNull().references(() => recurringTransactions.id, { onDelete: 'cascade' }),
  fromYear: smallint('from_year').notNull(),
  fromMonth: smallint('from_month').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),

  ...timestamps
}, (table) => ({
  recurringFromUq: uniqueIndex('recurring_amounts_recurring_from_uq').on(table.recurringId, table.fromYear, table.fromMonth),
  userIdx: index('recurring_amounts_user_idx').on(table.userId),
  fromCk: check('recurring_amounts_from_ck', sql`${table.fromMonth} between 1 and 12 and ${table.fromYear} between 2000 and 2100`),
  amountCk: check('recurring_amounts_amount_ck', sql`${table.amountCents} <> 0`)
}))

/**
 * RECURRING SKIPS
 * Mês pulado de um recorrente ("este mês não teve"): não aparece como a lançar.
 */
export const recurringSkips = pgTable('recurring_skips', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  recurringId: uuid('recurring_id').notNull().references(() => recurringTransactions.id, { onDelete: 'cascade' }),
  year: smallint('year').notNull(),
  month: smallint('month').notNull(),

  ...timestamps
}, (table) => ({
  recurringMonthUq: uniqueIndex('recurring_skips_recurring_month_uq').on(table.recurringId, table.year, table.month),
  userMonthIdx: index('recurring_skips_user_month_idx').on(table.userId, table.year, table.month),
  monthCk: check('recurring_skips_month_ck', sql`${table.month} between 1 and 12`)
}))

/**
 * TRANSACTIONS (realizado)
 * amount_cents tem sinal em relação à categoria: positivo aumenta o realizado (gasto numa despesa, entrada
 * numa receita) e negativo abate (estorno, crédito, reembolso). Nunca zero.
 * cash_year/cash_month: mês em que o lançamento pesa (regime de caixa). Conta corrente: mês da data.
 * Cartão: mês de caixa da fatura (period_id), qualquer que seja a data da compra.
 * Sem categoria = pendente de classificação. Ignorada (ignored_at) = fica visível, mas fora de todos os totais.
 * reimburses_id: este lançamento é reembolso (parcial ou total) daquela despesa e abate a mesma categoria.
 */
export const transactions = pgTable('transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  periodId: uuid('period_id').references(() => periods.id),

  date: date('date').notNull(),
  description: varchar('description', { length: 200 }).notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  cashYear: smallint('cash_year').notNull(),
  cashMonth: smallint('cash_month').notNull(),

  categoryId: uuid('category_id').references(() => categories.id),
  // Quem deu a categoria: MANUAL (o usuário; só estes ensinam o histórico), RULE (regra explícita) ou HISTORY
  // (histórico). Vazio quando está sem categoria. Confirmar um automático o torna MANUAL.
  categorySource: varchar('category_source', { length: 10 }),
  installmentNumber: smallint('installment_number'),
  installmentTotal: smallint('installment_total'),
  cardLast4: varchar('card_last4', { length: 4 }),
  note: varchar('note', { length: 500 }),
  ignoredAt: timestamp('ignored_at'),
  reimbursesId: uuid('reimburses_id').references(() => transactions.id),
  source: varchar('source', { length: 10 }).notNull().default('MANUAL'),
  // Descrição normalizada (chave para "iguais" e, na Entrega 3, para as regras de categorização).
  descriptionNorm: varchar('description_norm', { length: 200 }),
  // Só importados: lote de origem e hash de deduplicação (reimportar a mesma linha não duplica).
  importBatchId: uuid('import_batch_id').references(() => importBatches.id),
  dedupHash: varchar('dedup_hash', { length: 64 }),
  // Lançado a partir de um recorrente (no máximo um por mês de caixa).
  recurringId: uuid('recurring_id').references(() => recurringTransactions.id),

  ...timestamps
}, (table) => ({
  userCashMonthIdx: index('transactions_user_cash_month_idx').on(table.userId, table.cashYear, table.cashMonth),
  accountIdx: index('transactions_account_idx').on(table.accountId),
  periodIdx: index('transactions_period_idx').on(table.periodId),
  categoryIdx: index('transactions_category_idx').on(table.categoryId),
  reimbursesIdx: index('transactions_reimburses_idx').on(table.reimbursesId),
  importBatchIdx: index('transactions_import_batch_idx').on(table.importBatchId),
  userNormIdx: index('transactions_user_description_norm_idx').on(table.userId, table.descriptionNorm),
  accountDedupUq: uniqueIndex('transactions_account_dedup_uq').on(table.accountId, table.dedupHash),
  recurringMonthUq: uniqueIndex('transactions_recurring_month_uq').on(table.recurringId, table.cashYear, table.cashMonth),
  recurringManualCk: check('transactions_recurring_ck', sql`${table.recurringId} is null or ${table.source} = 'MANUAL'`),
  categorySourceCk: check('transactions_category_source_ck', sql`(${table.categoryId} is null) = (${table.categorySource} is null) and (${table.categorySource} is null or ${table.categorySource} in ('MANUAL', 'RULE', 'HISTORY'))`),
  importCk: check('transactions_import_ck', sql`(${table.source} = 'IMPORT') = (${table.dedupHash} is not null and ${table.importBatchId} is not null)`),
  amountCk: check('transactions_amount_ck', sql`${table.amountCents} <> 0`),
  cashMonthCk: check('transactions_cash_month_ck', sql`${table.cashMonth} between 1 and 12`),
  cashYearCk: check('transactions_cash_year_ck', sql`${table.cashYear} between 2000 and 2100`),
  installmentCk: check('transactions_installment_ck', sql`(${table.installmentNumber} is null and ${table.installmentTotal} is null) or (${table.installmentNumber} between 1 and ${table.installmentTotal})`),
  sourceCk: check('transactions_source_ck', sql`${table.source} in ('MANUAL', 'IMPORT')`),
  noteCk: check('transactions_note_ck', sql`${table.note} is null or length(trim(${table.note})) > 0`),
  notSelfCk: check('transactions_reimburses_self_ck', sql`${table.reimbursesId} is null or ${table.reimbursesId} <> ${table.id}`)
}))

/**
 * CATEGORIZATION RULES
 * Regra explícita do usuário: descrição normalizada exata (EXACT) ou prefixo (PREFIX) → categoria.
 * mode AUTO classifica sozinho; SUGGEST só sugere. O histórico (lançamentos classificados à mão) é calculado na
 * hora e não fica aqui. Some junto com a categoria.
 */
export const categorizationRules = pgTable('categorization_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  matchType: varchar('match_type', { length: 10 }).notNull(),
  pattern: varchar('pattern', { length: 200 }).notNull(),
  categoryId: uuid('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
  mode: varchar('mode', { length: 10 }).notNull(),

  ...timestamps
}, (table) => ({
  userTypePatternUq: uniqueIndex('categorization_rules_user_type_pattern_uq').on(table.userId, table.matchType, table.pattern),
  matchTypeCk: check('categorization_rules_match_type_ck', sql`${table.matchType} in ('EXACT', 'PREFIX')`),
  modeCk: check('categorization_rules_mode_ck', sql`${table.mode} in ('AUTO', 'SUGGEST')`),
  patternCk: check('categorization_rules_pattern_ck', sql`length(trim(${table.pattern})) > 0`)
}))

/**
 * CLOSED MONTHS
 * Mês fechado: o Resultado passa a usar o realizado. Mês aberto usa o orçado (e mostra o realizado ao lado).
 */
export const closedMonths = pgTable('closed_months', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  year: smallint('year').notNull(),
  month: smallint('month').notNull(),

  ...timestamps
}, (table) => ({
  userYearMonthUq: uniqueIndex('closed_months_user_year_month_uq').on(table.userId, table.year, table.month),
  monthCk: check('closed_months_month_ck', sql`${table.month} between 1 and 12`)
}))

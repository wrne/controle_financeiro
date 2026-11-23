CREATE TABLE "closed_months" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"month" smallint NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "closed_months_month_ck" CHECK ("closed_months"."month" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"cash_year" smallint NOT NULL,
	"cash_month" smallint NOT NULL,
	"start_date" date NOT NULL,
	"closing_date" date NOT NULL,
	"due_date" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "periods_cash_month_ck" CHECK ("periods"."cash_month" between 1 and 12),
	CONSTRAINT "periods_dates_ck" CHECK ("periods"."start_date" <= "periods"."closing_date" and "periods"."closing_date" <= "periods"."due_date")
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"period_id" uuid,
	"date" date NOT NULL,
	"description" varchar(200) NOT NULL,
	"amount_cents" bigint NOT NULL,
	"cash_year" smallint NOT NULL,
	"cash_month" smallint NOT NULL,
	"category_id" uuid,
	"installment_number" smallint,
	"installment_total" smallint,
	"card_last4" varchar(4),
	"note" varchar(500),
	"ignored_at" timestamp,
	"reimburses_id" uuid,
	"source" varchar(10) DEFAULT 'MANUAL' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_amount_ck" CHECK ("transactions"."amount_cents" <> 0),
	CONSTRAINT "transactions_cash_month_ck" CHECK ("transactions"."cash_month" between 1 and 12),
	CONSTRAINT "transactions_cash_year_ck" CHECK ("transactions"."cash_year" between 2000 and 2100),
	CONSTRAINT "transactions_installment_ck" CHECK (("transactions"."installment_number" is null and "transactions"."installment_total" is null) or ("transactions"."installment_number" between 1 and "transactions"."installment_total")),
	CONSTRAINT "transactions_source_ck" CHECK ("transactions"."source" in ('MANUAL', 'IMPORT')),
	CONSTRAINT "transactions_note_ck" CHECK ("transactions"."note" is null or length(trim("transactions"."note")) > 0),
	CONSTRAINT "transactions_reimburses_self_ck" CHECK ("transactions"."reimburses_id" is null or "transactions"."reimburses_id" <> "transactions"."id")
);
--> statement-breakpoint
ALTER TABLE "accounts" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ALTER COLUMN "type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "closing_day" smallint;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "due_day" smallint;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "archived_at" timestamp;--> statement-breakpoint
ALTER TABLE "closed_months" ADD CONSTRAINT "closed_months_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periods" ADD CONSTRAINT "periods_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periods" ADD CONSTRAINT "periods_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_period_id_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."periods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_reimburses_id_transactions_id_fk" FOREIGN KEY ("reimburses_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "closed_months_user_year_month_uq" ON "closed_months" USING btree ("user_id","year","month");--> statement-breakpoint
CREATE UNIQUE INDEX "periods_account_cash_month_uq" ON "periods" USING btree ("account_id","cash_year","cash_month");--> statement-breakpoint
CREATE INDEX "periods_user_idx" ON "periods" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "transactions_user_cash_month_idx" ON "transactions" USING btree ("user_id","cash_year","cash_month");--> statement-breakpoint
CREATE INDEX "transactions_account_idx" ON "transactions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "transactions_period_idx" ON "transactions" USING btree ("period_id");--> statement-breakpoint
CREATE INDEX "transactions_category_idx" ON "transactions" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "transactions_reimburses_idx" ON "transactions" USING btree ("reimburses_id");--> statement-breakpoint
CREATE INDEX "accounts_user_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_type_ck" CHECK ("accounts"."type" in (1, 2));--> statement-breakpoint
-- Contas de cartão já existentes (de teste) ganham dias provisórios; ajustar depois pela tela de contas.
UPDATE "accounts" SET "closing_day" = 9, "due_day" = 16 WHERE "type" = 2;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_days_ck" CHECK (("accounts"."type" = 1 and "accounts"."closing_day" is null and "accounts"."due_day" is null) or ("accounts"."type" = 2 and "accounts"."closing_day" between 1 and 31 and "accounts"."due_day" between 1 and 31 and "accounts"."closing_day" <> "accounts"."due_day"));
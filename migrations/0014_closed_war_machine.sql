CREATE TABLE "recurring_amounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"recurring_id" uuid NOT NULL,
	"from_year" smallint NOT NULL,
	"from_month" smallint NOT NULL,
	"amount_cents" bigint NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_amounts_from_ck" CHECK ("recurring_amounts"."from_month" between 1 and 12 and "recurring_amounts"."from_year" between 2000 and 2100),
	CONSTRAINT "recurring_amounts_amount_ck" CHECK ("recurring_amounts"."amount_cents" <> 0)
);
--> statement-breakpoint
CREATE TABLE "recurring_skips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"recurring_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"month" smallint NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_skips_month_ck" CHECK ("recurring_skips"."month" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "recurring_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"description" varchar(200) NOT NULL,
	"day_of_month" smallint NOT NULL,
	"start_year" smallint NOT NULL,
	"start_month" smallint NOT NULL,
	"end_year" smallint,
	"end_month" smallint,
	"note" varchar(500),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_transactions_day_ck" CHECK ("recurring_transactions"."day_of_month" between 1 and 31),
	CONSTRAINT "recurring_transactions_start_ck" CHECK ("recurring_transactions"."start_month" between 1 and 12 and "recurring_transactions"."start_year" between 2000 and 2100),
	CONSTRAINT "recurring_transactions_end_ck" CHECK (("recurring_transactions"."end_year" is null and "recurring_transactions"."end_month" is null) or ("recurring_transactions"."end_month" between 1 and 12 and "recurring_transactions"."end_year" * 12 + "recurring_transactions"."end_month" >= "recurring_transactions"."start_year" * 12 + "recurring_transactions"."start_month")),
	CONSTRAINT "recurring_transactions_note_ck" CHECK ("recurring_transactions"."note" is null or length(trim("recurring_transactions"."note")) > 0)
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "recurring_id" uuid;--> statement-breakpoint
ALTER TABLE "recurring_amounts" ADD CONSTRAINT "recurring_amounts_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_amounts" ADD CONSTRAINT "recurring_amounts_recurring_id_recurring_transactions_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_skips" ADD CONSTRAINT "recurring_skips_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_skips" ADD CONSTRAINT "recurring_skips_recurring_id_recurring_transactions_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_amounts_recurring_from_uq" ON "recurring_amounts" USING btree ("recurring_id","from_year","from_month");--> statement-breakpoint
CREATE INDEX "recurring_amounts_user_idx" ON "recurring_amounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_skips_recurring_month_uq" ON "recurring_skips" USING btree ("recurring_id","year","month");--> statement-breakpoint
CREATE INDEX "recurring_skips_user_month_idx" ON "recurring_skips" USING btree ("user_id","year","month");--> statement-breakpoint
CREATE INDEX "recurring_transactions_user_idx" ON "recurring_transactions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_recurring_id_recurring_transactions_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_recurring_month_uq" ON "transactions" USING btree ("recurring_id","cash_year","cash_month");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_recurring_ck" CHECK ("transactions"."recurring_id" is null or "transactions"."source" = 'MANUAL');
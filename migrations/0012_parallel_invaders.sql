CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"file_name" varchar(200) NOT NULL,
	"due_date" date NOT NULL,
	"partial" boolean NOT NULL,
	"header_total_cents" bigint,
	"lines_total_cents" bigint NOT NULL,
	"inserted_count" integer NOT NULL,
	"duplicate_count" integer NOT NULL,
	"removed_count" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "import_batches_counts_ck" CHECK ("import_batches"."inserted_count" >= 0 and "import_batches"."duplicate_count" >= 0 and "import_batches"."removed_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "description_norm" varchar(200);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "import_batch_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "dedup_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_period_id_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."periods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_batches_user_idx" ON "import_batches" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "import_batches_period_idx" ON "import_batches" USING btree ("period_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_import_batch_idx" ON "transactions" USING btree ("import_batch_id");--> statement-breakpoint
CREATE INDEX "transactions_user_description_norm_idx" ON "transactions" USING btree ("user_id","description_norm");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_account_dedup_uq" ON "transactions" USING btree ("account_id","dedup_hash");--> statement-breakpoint
UPDATE "transactions" SET "description_norm" = trim(regexp_replace(translate(lower("description"), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '\s+', ' ', 'g'));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_import_ck" CHECK (("transactions"."source" = 'IMPORT') = ("transactions"."dedup_hash" is not null and "transactions"."import_batch_id" is not null));
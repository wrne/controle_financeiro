CREATE TABLE "categorization_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"match_type" varchar(10) NOT NULL,
	"pattern" varchar(200) NOT NULL,
	"category_id" uuid NOT NULL,
	"mode" varchar(10) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "categorization_rules_match_type_ck" CHECK ("categorization_rules"."match_type" in ('EXACT', 'PREFIX')),
	CONSTRAINT "categorization_rules_mode_ck" CHECK ("categorization_rules"."mode" in ('AUTO', 'SUGGEST')),
	CONSTRAINT "categorization_rules_pattern_ck" CHECK (length(trim("categorization_rules"."pattern")) > 0)
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "category_source" varchar(10);--> statement-breakpoint
ALTER TABLE "categorization_rules" ADD CONSTRAINT "categorization_rules_user_id_Users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."Users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorization_rules" ADD CONSTRAINT "categorization_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categorization_rules_user_type_pattern_uq" ON "categorization_rules" USING btree ("user_id","match_type","pattern");--> statement-breakpoint
UPDATE "transactions" SET "category_source" = 'MANUAL' WHERE "category_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_source_ck" CHECK (("transactions"."category_id" is null) = ("transactions"."category_source" is null) and ("transactions"."category_source" is null or "transactions"."category_source" in ('MANUAL', 'RULE', 'HISTORY')));
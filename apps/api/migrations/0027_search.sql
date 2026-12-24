CREATE TABLE "listing_search_documents" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"normalized_text" text NOT NULL,
	"search_vector" "tsvector" NOT NULL,
	"quality_score" real NOT NULL,
	"indexed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_synonyms" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"term" text NOT NULL,
	"expansion" text NOT NULL,
	"two_way" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	CONSTRAINT "search_synonyms_term_check" CHECK (char_length("search_synonyms"."term") between 2 and 60),
	CONSTRAINT "search_synonyms_expansion_check" CHECK (char_length("search_synonyms"."expansion") between 2 and 60)
);
--> statement-breakpoint
ALTER TABLE "listing_search_documents" ADD CONSTRAINT "listing_search_documents_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_search_documents" ADD CONSTRAINT "listing_search_documents_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_synonyms" ADD CONSTRAINT "search_synonyms_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_search_documents_vector_idx" ON "listing_search_documents" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "listing_search_documents_text_idx" ON "listing_search_documents" USING gin ("normalized_text" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "search_synonyms_unique" ON "search_synonyms" USING btree (lower("term"),lower("expansion"));
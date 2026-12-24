CREATE TABLE "business_profile_views" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"visitor_hash" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_profile_views_visitor_unique" UNIQUE("business_id","visitor_hash"),
	CONSTRAINT "business_profile_views_visitor_check" CHECK ("business_profile_views"."visitor_hash" ~ '^[0-9a-f]{32}$'),
	CONSTRAINT "business_profile_views_source_check" CHECK ("business_profile_views"."source" in ('SEARCH', 'CATEGORY', 'BUSINESS', 'LISTING', 'OTHER', 'EXTERNAL'))
);
--> statement-breakpoint
CREATE TABLE "listing_views" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"visitor_hash" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_views_visitor_unique" UNIQUE("listing_id","visitor_hash"),
	CONSTRAINT "listing_views_visitor_check" CHECK ("listing_views"."visitor_hash" ~ '^[0-9a-f]{32}$'),
	CONSTRAINT "listing_views_source_check" CHECK ("listing_views"."source" in ('SEARCH', 'CATEGORY', 'BUSINESS', 'LISTING', 'OTHER', 'EXTERNAL'))
);
--> statement-breakpoint
CREATE TABLE "search_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"visitor_hash" text NOT NULL,
	"query_text" text,
	"normalized_query" text,
	"filters" jsonb NOT NULL,
	"city_id" uuid NOT NULL,
	"neighborhood_id" uuid,
	"results_count" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_events_visitor_check" CHECK ("search_events"."visitor_hash" ~ '^[0-9a-f]{32}$'),
	CONSTRAINT "search_events_query_check" CHECK (char_length("search_events"."query_text") <= 100),
	CONSTRAINT "search_events_filters_check" CHECK (jsonb_typeof("search_events"."filters") = 'object'),
	CONSTRAINT "search_events_results_check" CHECK ("search_events"."results_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "search_term_reviews" (
	"normalized_query" text PRIMARY KEY NOT NULL,
	"classification" text NOT NULL,
	"notes" text,
	"reviewed_by" uuid NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_term_reviews_class_check" CHECK ("search_term_reviews"."classification" in ('NO_SUPPLY', 'MISSING_SYNONYM', 'TYPO', 'OUT_OF_SCOPE', 'SPAM')),
	CONSTRAINT "search_term_reviews_notes_check" CHECK (char_length("search_term_reviews"."notes") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "business_profile_views" ADD CONSTRAINT "business_profile_views_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_profile_views" ADD CONSTRAINT "business_profile_views_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_listing_fk" FOREIGN KEY ("organization_id","listing_id") REFERENCES "public"."listings"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_events" ADD CONSTRAINT "search_events_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_events" ADD CONSTRAINT "search_events_neighborhood_id_neighborhoods_id_fk" FOREIGN KEY ("neighborhood_id") REFERENCES "public"."neighborhoods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_term_reviews" ADD CONSTRAINT "search_term_reviews_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_views_business_idx" ON "listing_views" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "search_events_created_idx" ON "search_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "search_events_empty_idx" ON "search_events" USING btree ("normalized_query","created_at") WHERE "search_events"."results_count" = 0;
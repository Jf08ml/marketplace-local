CREATE TABLE "listing_images" (
	"organization_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_images_listing_id_position_pk" PRIMARY KEY("listing_id","position"),
	CONSTRAINT "listing_images_media_unique" UNIQUE("media_id"),
	CONSTRAINT "listing_images_position_check" CHECK ("listing_images"."position" between 0 and 7)
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"listing_type" text NOT NULL,
	"category_id" uuid NOT NULL,
	"external_ref" text,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"brand" text,
	"model_reference" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"status_reason" text,
	"published_at" timestamp with time zone,
	"last_confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "listings_slug_unique" UNIQUE("slug"),
	CONSTRAINT "listings_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "listings_type_check" CHECK ("listings"."listing_type" in ('PRODUCT', 'SERVICE')),
	CONSTRAINT "listings_status_check" CHECK ("listings"."status" in ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'PAUSED', 'REJECTED', 'SUSPENDED', 'ARCHIVED')),
	CONSTRAINT "listings_title_check" CHECK (char_length("listings"."title") between 5 and 140),
	CONSTRAINT "listings_slug_check" CHECK ("listings"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "listings_description_check" CHECK (char_length("listings"."description") <= 5000),
	CONSTRAINT "listings_external_ref_check" CHECK (char_length("listings"."external_ref") between 1 and 60),
	CONSTRAINT "listings_brand_check" CHECK (char_length("listings"."brand") <= 80),
	CONSTRAINT "listings_model_check" CHECK (char_length("listings"."model_reference") <= 80)
);
--> statement-breakpoint
CREATE TABLE "product_offers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"branch_id" uuid,
	"price_type" text NOT NULL,
	"price_amount" numeric(14, 2),
	"currency" char(3) DEFAULT 'COP' NOT NULL,
	"unit" text NOT NULL,
	"availability" text NOT NULL,
	"availability_confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "product_offers_listing_branch_unique" UNIQUE NULLS NOT DISTINCT("listing_id","branch_id"),
	CONSTRAINT "product_offers_branch_check" CHECK ("product_offers"."branch_id" is null),
	CONSTRAINT "product_offers_price_type_check" CHECK ("product_offers"."price_type" in ('FIXED', 'FROM', 'ON_REQUEST')),
	CONSTRAINT "product_offers_price_check" CHECK (("product_offers"."price_type" = 'ON_REQUEST') = ("product_offers"."price_amount" is null) and "product_offers"."price_amount" > 0),
	CONSTRAINT "product_offers_currency_check" CHECK ("product_offers"."currency" = 'COP'),
	CONSTRAINT "product_offers_unit_check" CHECK ("product_offers"."unit" in ('UNIT', 'METER', 'KG', 'BOX', 'PACK', 'OTHER')),
	CONSTRAINT "product_offers_availability_check" CHECK ("product_offers"."availability" in ('IN_STOCK', 'ON_REQUEST', 'OUT_OF_STOCK', 'UNKNOWN'))
);
--> statement-breakpoint
CREATE TABLE "service_offers" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"service_type_id" uuid NOT NULL,
	"pricing_model" text NOT NULL,
	"price_amount" numeric(14, 2),
	"visit_fee_amount" numeric(14, 2),
	"currency" char(3) DEFAULT 'COP' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "service_offers_pricing_check" CHECK ("service_offers"."pricing_model" in ('FIXED', 'FROM', 'HOURLY', 'QUOTE')),
	CONSTRAINT "service_offers_price_check" CHECK (("service_offers"."pricing_model" = 'QUOTE') = ("service_offers"."price_amount" is null) and "service_offers"."price_amount" > 0),
	CONSTRAINT "service_offers_visit_check" CHECK ("service_offers"."visit_fee_amount" >= 0),
	CONSTRAINT "service_offers_currency_check" CHECK ("service_offers"."currency" = 'COP')
);
--> statement-breakpoint
ALTER TABLE "listing_images" ADD CONSTRAINT "listing_images_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_images" ADD CONSTRAINT "listing_images_listing_fk" FOREIGN KEY ("organization_id","listing_id") REFERENCES "public"."listings"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_images" ADD CONSTRAINT "listing_images_media_fk" FOREIGN KEY ("organization_id","media_id") REFERENCES "public"."media_assets"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_listing_fk" FOREIGN KEY ("organization_id","listing_id") REFERENCES "public"."listings"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_offers" ADD CONSTRAINT "service_offers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_offers" ADD CONSTRAINT "service_offers_service_type_id_service_types_id_fk" FOREIGN KEY ("service_type_id") REFERENCES "public"."service_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_offers" ADD CONSTRAINT "service_offers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_offers" ADD CONSTRAINT "service_offers_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_offers" ADD CONSTRAINT "service_offers_listing_fk" FOREIGN KEY ("organization_id","listing_id") REFERENCES "public"."listings"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "listings_external_ref_unique" ON "listings" USING btree ("business_id",upper(btrim("external_ref"))) WHERE "listings"."external_ref" is not null;--> statement-breakpoint
CREATE INDEX "listings_organization_status_idx" ON "listings" USING btree ("organization_id","status","id");--> statement-breakpoint
CREATE INDEX "listings_business_status_idx" ON "listings" USING btree ("business_id","status");--> statement-breakpoint
CREATE INDEX "listings_category_published_idx" ON "listings" USING btree ("category_id") WHERE "listings"."status" = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "product_offers_price_idx" ON "product_offers" USING btree ("price_amount");--> statement-breakpoint
CREATE INDEX "service_offers_type_idx" ON "service_offers" USING btree ("service_type_id");
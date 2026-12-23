CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"whatsapp_phone" text,
	"opening_hours" jsonb,
	"is_primary" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "branches_business_name_unique" UNIQUE("business_id","name"),
	CONSTRAINT "branches_organization_business_id_unique" UNIQUE("organization_id","business_id","id"),
	CONSTRAINT "branches_name_check" CHECK (char_length("branches"."name") between 2 and 120),
	CONSTRAINT "branches_phone_check" CHECK ("branches"."phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "branches_whatsapp_check" CHECK ("branches"."whatsapp_phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "branches_hours_check" CHECK (jsonb_typeof("branches"."opening_hours") = 'object'),
	CONSTRAINT "branches_status_check" CHECK ("branches"."status" in ('ACTIVE', 'INACTIVE'))
);
--> statement-breakpoint
CREATE TABLE "business_categories" (
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_categories_business_id_category_id_pk" PRIMARY KEY("business_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "business_locations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"branch_id" uuid,
	"city_id" uuid NOT NULL,
	"neighborhood_id" uuid,
	"address" text,
	"address_notes" text,
	"position" geography(Point,4326),
	"visibility" text DEFAULT 'HIDDEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_locations_branch_unique" UNIQUE("branch_id"),
	CONSTRAINT "business_locations_visibility_check" CHECK ("business_locations"."visibility" in ('PUBLIC', 'APPROXIMATE', 'HIDDEN')),
	CONSTRAINT "business_locations_public_check" CHECK ("business_locations"."visibility" <> 'PUBLIC'
        or ("business_locations"."branch_id" is not null and "business_locations"."address" is not null and "business_locations"."position" is not null)),
	CONSTRAINT "business_locations_approximate_check" CHECK ("business_locations"."visibility" <> 'APPROXIMATE' or "business_locations"."neighborhood_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"whatsapp_phone" text,
	"public_phone" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "businesses_slug_unique" UNIQUE("slug"),
	CONSTRAINT "businesses_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "businesses_name_check" CHECK (char_length("businesses"."name") between 2 and 120),
	CONSTRAINT "businesses_slug_check" CHECK ("businesses"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "businesses_description_check" CHECK (char_length("businesses"."description") <= 2000),
	CONSTRAINT "businesses_whatsapp_check" CHECK ("businesses"."whatsapp_phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "businesses_phone_check" CHECK ("businesses"."public_phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "businesses_status_check" CHECK ("businesses"."status" in ('DRAFT', 'PENDING_VERIFICATION', 'ACTIVE', 'REJECTED', 'SUSPENDED', 'ARCHIVED'))
);
--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_categories" ADD CONSTRAINT "business_categories_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_categories" ADD CONSTRAINT "business_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_categories" ADD CONSTRAINT "business_categories_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_branch_fk" FOREIGN KEY ("organization_id","business_id","branch_id") REFERENCES "public"."branches"("organization_id","business_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_neighborhood_fk" FOREIGN KEY ("city_id","neighborhood_id") REFERENCES "public"."neighborhoods"("city_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branches_primary_unique" ON "branches" USING btree ("business_id") WHERE "branches"."is_primary";--> statement-breakpoint
CREATE UNIQUE INDEX "business_categories_primary_unique" ON "business_categories" USING btree ("business_id") WHERE "business_categories"."is_primary";--> statement-breakpoint
CREATE INDEX "business_categories_category_idx" ON "business_categories" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_locations_base_unique" ON "business_locations" USING btree ("business_id") WHERE "business_locations"."branch_id" is null;--> statement-breakpoint
CREATE INDEX "business_locations_position_idx" ON "business_locations" USING gist ("position");--> statement-breakpoint
CREATE INDEX "businesses_organization_status_idx" ON "businesses" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "businesses_active_idx" ON "businesses" USING btree ("id") WHERE "businesses"."status" = 'ACTIVE';
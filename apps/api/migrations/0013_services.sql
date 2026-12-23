CREATE TABLE "service_coverage_areas" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"area_type" text NOT NULL,
	"city_id" uuid NOT NULL,
	"neighborhood_id" uuid,
	"center" geography(Point,4326),
	"radius_m" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_coverage_areas_unique" UNIQUE NULLS NOT DISTINCT("business_id","area_type","city_id","neighborhood_id"),
	CONSTRAINT "service_coverage_areas_type_check" CHECK ("service_coverage_areas"."area_type" in ('CITY', 'NEIGHBORHOOD', 'RADIUS')),
	CONSTRAINT "service_coverage_areas_fields_check" CHECK (("service_coverage_areas"."area_type" = 'NEIGHBORHOOD') = ("service_coverage_areas"."neighborhood_id" is not null)
        and ("service_coverage_areas"."area_type" = 'RADIUS') = ("service_coverage_areas"."center" is not null)
        and ("service_coverage_areas"."area_type" = 'RADIUS') = ("service_coverage_areas"."radius_m" is not null)),
	CONSTRAINT "service_coverage_areas_radius_check" CHECK ("service_coverage_areas"."radius_m" between 500 and 50000)
);
--> statement-breakpoint
CREATE TABLE "service_profile_types" (
	"organization_id" uuid NOT NULL,
	"service_profile_id" uuid NOT NULL,
	"service_type_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_profile_types_service_profile_id_service_type_id_pk" PRIMARY KEY("service_profile_id","service_type_id")
);
--> statement-breakpoint
CREATE TABLE "service_profiles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"headline" text,
	"bio" text,
	"years_experience" smallint,
	"accepts_requests" boolean NOT NULL,
	"provides_warranty" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "service_profiles_business_unique" UNIQUE("business_id"),
	CONSTRAINT "service_profiles_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "service_profiles_headline_check" CHECK (char_length("service_profiles"."headline") between 5 and 120),
	CONSTRAINT "service_profiles_bio_check" CHECK (char_length("service_profiles"."bio") <= 2000),
	CONSTRAINT "service_profiles_years_check" CHECK ("service_profiles"."years_experience" between 0 and 80)
);
--> statement-breakpoint
CREATE TABLE "service_types" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_types_slug_unique" UNIQUE("slug"),
	CONSTRAINT "service_types_slug_check" CHECK ("service_types"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
ALTER TABLE "service_coverage_areas" ADD CONSTRAINT "service_coverage_areas_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_coverage_areas" ADD CONSTRAINT "service_coverage_areas_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_coverage_areas" ADD CONSTRAINT "service_coverage_areas_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_coverage_areas" ADD CONSTRAINT "service_coverage_areas_neighborhood_fk" FOREIGN KEY ("city_id","neighborhood_id") REFERENCES "public"."neighborhoods"("city_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profile_types" ADD CONSTRAINT "service_profile_types_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profile_types" ADD CONSTRAINT "service_profile_types_service_type_id_service_types_id_fk" FOREIGN KEY ("service_type_id") REFERENCES "public"."service_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profile_types" ADD CONSTRAINT "service_profile_types_profile_fk" FOREIGN KEY ("organization_id","service_profile_id") REFERENCES "public"."service_profiles"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profiles" ADD CONSTRAINT "service_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profiles" ADD CONSTRAINT "service_profiles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profiles" ADD CONSTRAINT "service_profiles_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_profiles" ADD CONSTRAINT "service_profiles_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_types" ADD CONSTRAINT "service_types_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "service_coverage_areas_center_idx" ON "service_coverage_areas" USING gist ("center");--> statement-breakpoint
CREATE INDEX "service_coverage_areas_place_idx" ON "service_coverage_areas" USING btree ("city_id","neighborhood_id");--> statement-breakpoint
CREATE INDEX "service_profile_types_type_idx" ON "service_profile_types" USING btree ("service_type_id");--> statement-breakpoint
CREATE INDEX "service_types_category_idx" ON "service_types" USING btree ("category_id");
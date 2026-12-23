CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid,
	"owner_user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"status" text DEFAULT 'PENDING_UPLOAD' NOT NULL,
	"storage_key" text NOT NULL,
	"original_filename" text NOT NULL,
	"mime_type" text,
	"size_bytes" integer,
	"width" integer,
	"height" integer,
	"variants" jsonb,
	"visibility" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "media_assets_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "media_assets_purpose_check" CHECK ("media_assets"."purpose" in ('BUSINESS_LOGO', 'LISTING_IMAGE', 'REQUEST_ATTACHMENT', 'IMPORT_FILE')),
	CONSTRAINT "media_assets_status_check" CHECK ("media_assets"."status" in ('PENDING_UPLOAD', 'PROCESSING', 'READY', 'REJECTED')),
	CONSTRAINT "media_assets_visibility_check" CHECK ("media_assets"."visibility" in ('PUBLIC', 'PRIVATE')),
	CONSTRAINT "media_assets_filename_check" CHECK (char_length("media_assets"."original_filename") between 1 and 255),
	CONSTRAINT "media_assets_ready_check" CHECK ("media_assets"."status" <> 'READY' or ("media_assets"."mime_type" is not null and "media_assets"."size_bytes" is not null))
);
--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "logo_media_id" uuid;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_updated_idx" ON "media_assets" USING btree ("updated_at");--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_logo_fk" FOREIGN KEY ("organization_id","logo_media_id") REFERENCES "public"."media_assets"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "businesses_logo_idx" ON "businesses" USING btree ("logo_media_id");
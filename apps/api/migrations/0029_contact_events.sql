CREATE TABLE "contact_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"branch_id" uuid,
	"listing_id" uuid,
	"channel" text NOT NULL,
	"visitor_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_events_channel_check" CHECK ("contact_events"."channel" in ('WHATSAPP', 'PHONE')),
	CONSTRAINT "contact_events_visitor_check" CHECK ("contact_events"."visitor_hash" ~ '^[0-9a-f]{32}$')
);
--> statement-breakpoint
ALTER TABLE "contact_events" ADD CONSTRAINT "contact_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_events" ADD CONSTRAINT "contact_events_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_events" ADD CONSTRAINT "contact_events_branch_fk" FOREIGN KEY ("organization_id","business_id","branch_id") REFERENCES "public"."branches"("organization_id","business_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_events" ADD CONSTRAINT "contact_events_listing_fk" FOREIGN KEY ("organization_id","listing_id") REFERENCES "public"."listings"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_events_business_idx" ON "contact_events" USING btree ("business_id","created_at");
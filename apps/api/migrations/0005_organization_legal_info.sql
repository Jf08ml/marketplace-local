CREATE TABLE "organization_legal_info" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"legal_name" text NOT NULL,
	"document_type" text NOT NULL,
	"document_number" text NOT NULL,
	"notification_address" text NOT NULL,
	"phone" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_legal_info_document_unique" UNIQUE("document_type","document_number"),
	CONSTRAINT "organization_legal_info_type_check" CHECK ("organization_legal_info"."document_type" in ('NIT', 'CC', 'CE', 'PPT', 'PASSPORT')),
	CONSTRAINT "organization_legal_info_number_check" CHECK ("organization_legal_info"."document_number" ~ '^[A-Z0-9]{5,20}$'),
	CONSTRAINT "organization_legal_info_phone_check" CHECK ("organization_legal_info"."phone" ~ '^\+[1-9][0-9]{7,14}$')
);
--> statement-breakpoint
ALTER TABLE "organization_legal_info" ADD CONSTRAINT "organization_legal_info_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
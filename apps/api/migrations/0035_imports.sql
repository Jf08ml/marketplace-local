CREATE TABLE "import_errors" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"import_job_id" uuid NOT NULL,
	"import_job_row_id" uuid,
	"column_name" text,
	"code" text NOT NULL,
	"message" text NOT NULL,
	"received_value" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_job_rows" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"import_job_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"raw_data" jsonb NOT NULL,
	"normalized_data" jsonb,
	"external_ref" text,
	"content_fingerprint" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"operation" text,
	"skip_reason" text,
	"listing_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_job_rows_number_unique" UNIQUE("import_job_id","row_number"),
	CONSTRAINT "import_job_rows_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "import_job_rows_status_check" CHECK ("import_job_rows"."status" in ('PENDING', 'VALID', 'INVALID', 'IMPORTED', 'FAILED', 'SKIPPED')),
	CONSTRAINT "import_job_rows_operation_check" CHECK ("import_job_rows"."operation" in ('CREATE', 'UPDATE')),
	CONSTRAINT "import_job_rows_skip_check" CHECK ("import_job_rows"."skip_reason" in ('POSSIBLE_DUPLICATE', 'ARCHIVED_LISTING')),
	CONSTRAINT "import_job_rows_update_check" CHECK ("import_job_rows"."operation" <> 'UPDATE' or ("import_job_rows"."external_ref" is not null and "import_job_rows"."listing_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "import_jobs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"media_id" uuid,
	"file_name" text NOT NULL,
	"format" text,
	"status" text DEFAULT 'UPLOADED' NOT NULL,
	"failure_code" text,
	"file_sha256" text,
	"column_mapping" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ignored_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"valid_rows" integer DEFAULT 0 NOT NULL,
	"invalid_rows" integer DEFAULT 0 NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "import_jobs_media_unique" UNIQUE("media_id"),
	CONSTRAINT "import_jobs_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "import_jobs_format_check" CHECK ("import_jobs"."format" in ('CSV', 'XLSX')),
	CONSTRAINT "import_jobs_status_check" CHECK ("import_jobs"."status" in ('UPLOADED', 'VALIDATING', 'READY', 'IMPORTING', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'CANCELLED')),
	CONSTRAINT "import_jobs_failure_check" CHECK ("import_jobs"."failure_code" in ('UNREADABLE', 'OLD_EXCEL', 'TOO_LARGE', 'TOO_MANY_ROWS', 'TOO_MANY_COLUMNS', 'MISSING_COLUMNS', 'REPEATED_COLUMNS', 'EMPTY', 'NO_VALID_ROWS', 'FILE_MISSING', 'PROCESSING_FAILED')),
	CONSTRAINT "import_jobs_failed_check" CHECK (("import_jobs"."status" = 'FAILED') = ("import_jobs"."failure_code" is not null)),
	CONSTRAINT "import_jobs_sha_check" CHECK ("import_jobs"."file_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "import_jobs_rows_check" CHECK ("import_jobs"."valid_rows" + "import_jobs"."invalid_rows" <= "import_jobs"."total_rows")
);
--> statement-breakpoint
ALTER TABLE "import_errors" ADD CONSTRAINT "import_errors_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_errors" ADD CONSTRAINT "import_errors_job_fk" FOREIGN KEY ("organization_id","import_job_id") REFERENCES "public"."import_jobs"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_errors" ADD CONSTRAINT "import_errors_row_fk" FOREIGN KEY ("organization_id","import_job_row_id") REFERENCES "public"."import_job_rows"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_job_rows" ADD CONSTRAINT "import_job_rows_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_job_rows" ADD CONSTRAINT "import_job_rows_job_fk" FOREIGN KEY ("organization_id","import_job_id") REFERENCES "public"."import_jobs"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_job_rows" ADD CONSTRAINT "import_job_rows_listing_fk" FOREIGN KEY ("organization_id","listing_id") REFERENCES "public"."listings"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_business_fk" FOREIGN KEY ("organization_id","business_id") REFERENCES "public"."businesses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_errors_job_idx" ON "import_errors" USING btree ("import_job_id");--> statement-breakpoint
CREATE INDEX "import_errors_row_idx" ON "import_errors" USING btree ("import_job_row_id");--> statement-breakpoint
CREATE INDEX "import_jobs_organization_idx" ON "import_jobs" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "import_jobs_business_file_idx" ON "import_jobs" USING btree ("business_id","file_sha256");--> statement-breakpoint
CREATE INDEX "import_jobs_open_idx" ON "import_jobs" USING btree ("updated_at") WHERE "import_jobs"."status" in ('UPLOADED', 'VALIDATING', 'READY');
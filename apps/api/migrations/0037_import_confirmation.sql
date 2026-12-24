ALTER TABLE "import_jobs" DROP CONSTRAINT "import_jobs_failure_check";--> statement-breakpoint
DROP INDEX "import_jobs_open_idx";--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "imported_rows" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "publish_on_import" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "unidentified_policy" text DEFAULT 'SKIP_DUPLICATES' NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "confirmed_by" uuid;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "import_jobs_running_unique" ON "import_jobs" USING btree ("business_id") WHERE "import_jobs"."status" = 'IMPORTING';--> statement-breakpoint
CREATE INDEX "import_jobs_open_idx" ON "import_jobs" USING btree ("updated_at") WHERE "import_jobs"."status" in ('UPLOADED', 'VALIDATING', 'READY', 'IMPORTING');--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_policy_check" CHECK ("import_jobs"."unidentified_policy" in ('SKIP_DUPLICATES', 'CREATE_ALL'));--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_confirmed_check" CHECK ("import_jobs"."status" not in ('IMPORTING', 'COMPLETED', 'COMPLETED_WITH_ERRORS') or ("import_jobs"."confirmed_by" is not null and "import_jobs"."confirmed_at" is not null));--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_failure_check" CHECK ("import_jobs"."failure_code" in ('UNREADABLE', 'OLD_EXCEL', 'TOO_LARGE', 'TOO_MANY_ROWS', 'TOO_MANY_COLUMNS', 'MISSING_COLUMNS', 'REPEATED_COLUMNS', 'EMPTY', 'NO_VALID_ROWS', 'FILE_MISSING', 'PROCESSING_FAILED', 'PERMISSION_LOST', 'BUSINESS_ARCHIVED'));
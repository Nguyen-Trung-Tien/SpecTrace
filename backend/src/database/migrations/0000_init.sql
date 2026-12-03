CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'STATUS_CHANGE', 'VERSION_BUMP', 'FLAG_NEEDS_REVIEW', 'LINK', 'UNLINK', 'MEMBER_ADD', 'MEMBER_ROLE_CHANGE', 'MEMBER_REMOVE', 'LOGIN', 'LOGOUT');--> statement-breakpoint
CREATE TYPE "public"."audit_entity_type" AS ENUM('USER', 'PROJECT', 'PROJECT_MEMBER', 'REQUIREMENT', 'TEST_CASE', 'TEST_RUN', 'TEST_RESULT', 'BUG');--> statement-breakpoint
CREATE TYPE "public"."bug_severity" AS ENUM('BLOCKER', 'CRITICAL', 'MAJOR', 'MINOR', 'TRIVIAL');--> statement-breakpoint
CREATE TYPE "public"."bug_status" AS ENUM('OPEN', 'IN_PROGRESS', 'FIXED', 'VERIFIED', 'REOPENED', 'CLOSED', 'WONT_FIX');--> statement-breakpoint
CREATE TYPE "public"."counter_entity_type" AS ENUM('REQ', 'TC', 'TR', 'BUG');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('IMPACT_NEEDS_REVIEW', 'TEST_CASE_REVIEWED', 'TEST_RUN_COMPLETED', 'BUG_CREATED', 'BUG_ASSIGNED', 'BUG_STATUS_CHANGED', 'MEMBER_ADDED');--> statement-breakpoint
CREATE TYPE "public"."priority_level" AS ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');--> statement-breakpoint
CREATE TYPE "public"."project_role" AS ENUM('ADMIN', 'BA', 'QA', 'DEV', 'VIEWER');--> statement-breakpoint
CREATE TYPE "public"."requirement_status" AS ENUM('DRAFT', 'REVIEW', 'APPROVED', 'DEPRECATED');--> statement-breakpoint
CREATE TYPE "public"."test_case_status" AS ENUM('DRAFT', 'READY', 'NEEDS_REVIEW', 'DEPRECATED');--> statement-breakpoint
CREATE TYPE "public"."test_result_status" AS ENUM('UNTESTED', 'PASS', 'FAIL', 'BLOCKED', 'SKIPPED');--> statement-breakpoint
CREATE TYPE "public"."test_run_status" AS ENUM('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'ABORTED');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid,
	"actor_id" uuid,
	"entity_type" "audit_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"entity_code" varchar(32),
	"action" "audit_action" NOT NULL,
	"diff_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_address" varchar(45),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bugs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"steps_to_reproduce" text DEFAULT '' NOT NULL,
	"expected_result" text,
	"actual_result" text,
	"environment" varchar(100),
	"severity" "bug_severity" DEFAULT 'MAJOR' NOT NULL,
	"status" "bug_status" DEFAULT 'OPEN' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"test_result_id" uuid,
	"test_case_id" uuid,
	"requirement_id" uuid,
	"reporter_id" uuid NOT NULL,
	"assignee_id" uuid,
	"resolved_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_bugs_version_positive" CHECK ("bugs"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" varchar(255) NOT NULL,
	"link" varchar(500),
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_counters" (
	"project_id" uuid NOT NULL,
	"entity_type" "counter_entity_type" NOT NULL,
	"last_value" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_counters_project_id_entity_type_pk" PRIMARY KEY("project_id","entity_type"),
	CONSTRAINT "chk_project_counters_non_negative" CHECK ("project_counters"."last_value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "project_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "project_role" NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY NOT NULL,
	"key" varchar(10) NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"created_by" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_projects_key_format" CHECK ("projects"."key" ~ '^[A-Z][A-Z0-9]{1,9}$')
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"replaced_by_token_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "req_testcase_links" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"requirement_id" uuid NOT NULL,
	"test_case_id" uuid NOT NULL,
	"linked_req_version" integer DEFAULT 1 NOT NULL,
	"linked_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_links_req_version_positive" CHECK ("req_testcase_links"."linked_req_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "requirement_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"requirement_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"acceptance_criteria" text,
	"status" "requirement_status" NOT NULL,
	"change_summary" text,
	"changed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_req_versions_number_positive" CHECK ("requirement_versions"."version_number" >= 1)
);
--> statement-breakpoint
CREATE TABLE "requirements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"acceptance_criteria" text,
	"status" "requirement_status" DEFAULT 'DRAFT' NOT NULL,
	"priority" "priority_level" DEFAULT 'MEDIUM' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_requirements_version_positive" CHECK ("requirements"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "test_cases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"title" varchar(255) NOT NULL,
	"preconditions" text,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "test_case_status" DEFAULT 'DRAFT' NOT NULL,
	"priority" "priority_level" DEFAULT 'MEDIUM' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_test_cases_version_positive" CHECK ("test_cases"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "test_results" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"test_run_id" uuid NOT NULL,
	"test_case_id" uuid NOT NULL,
	"test_case_snapshot" jsonb NOT NULL,
	"steps_snapshot" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "test_result_status" DEFAULT 'UNTESTED' NOT NULL,
	"step_results" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"actual_notes" text,
	"environment" varchar(100),
	"executed_by" uuid,
	"executed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"status" "test_run_status" DEFAULT 'PLANNED' NOT NULL,
	"environment" varchar(100),
	"created_by" uuid NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bugs" ADD CONSTRAINT "bugs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bugs" ADD CONSTRAINT "bugs_test_result_id_test_results_id_fk" FOREIGN KEY ("test_result_id") REFERENCES "public"."test_results"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bugs" ADD CONSTRAINT "bugs_test_case_id_test_cases_id_fk" FOREIGN KEY ("test_case_id") REFERENCES "public"."test_cases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bugs" ADD CONSTRAINT "bugs_requirement_id_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."requirements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bugs" ADD CONSTRAINT "bugs_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bugs" ADD CONSTRAINT "bugs_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_counters" ADD CONSTRAINT "project_counters_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_replaced_by_token_id_refresh_tokens_id_fk" FOREIGN KEY ("replaced_by_token_id") REFERENCES "public"."refresh_tokens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "req_testcase_links" ADD CONSTRAINT "req_testcase_links_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "req_testcase_links" ADD CONSTRAINT "req_testcase_links_requirement_id_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "req_testcase_links" ADD CONSTRAINT "req_testcase_links_test_case_id_test_cases_id_fk" FOREIGN KEY ("test_case_id") REFERENCES "public"."test_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "req_testcase_links" ADD CONSTRAINT "req_testcase_links_linked_by_users_id_fk" FOREIGN KEY ("linked_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirement_versions" ADD CONSTRAINT "requirement_versions_requirement_id_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirement_versions" ADD CONSTRAINT "requirement_versions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirement_versions" ADD CONSTRAINT "requirement_versions_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_test_run_id_test_runs_id_fk" FOREIGN KEY ("test_run_id") REFERENCES "public"."test_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_test_case_id_test_cases_id_fk" FOREIGN KEY ("test_case_id") REFERENCES "public"."test_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_executed_by_users_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_project_created" ON "audit_logs" USING btree ("project_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_audit_entity" ON "audit_logs" USING btree ("project_id","entity_type","entity_id","created_at" DESC);--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_bugs_project_code_active" ON "bugs" USING btree ("project_id","code") WHERE "bugs"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_bugs_code_btree" ON "bugs" USING btree ("code") WHERE "bugs"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_bugs_title_trgm" ON "bugs" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_bugs_project_status_sev" ON "bugs" USING btree ("project_id","status","severity","updated_at" DESC) WHERE "bugs"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_bugs_test_result" ON "bugs" USING btree ("test_result_id") WHERE "bugs"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_notifications_user_unread_created" ON "notifications" USING btree ("user_id","is_read","created_at" DESC);--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_project_members_project_user" ON "project_members" USING btree ("project_id","user_id");--> statement-breakpoint
CREATE INDEX "idx_project_members_user" ON "project_members" USING btree ("user_id","project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_projects_key_active" ON "projects" USING btree ("key") WHERE "projects"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_refresh_tokens_token_hash" ON "refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_user_active" ON "refresh_tokens" USING btree ("user_id","expires_at") WHERE "refresh_tokens"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_links_req_tc" ON "req_testcase_links" USING btree ("requirement_id","test_case_id");--> statement-breakpoint
CREATE INDEX "idx_links_project_tc" ON "req_testcase_links" USING btree ("project_id","test_case_id");--> statement-breakpoint
CREATE INDEX "idx_links_project_req" ON "req_testcase_links" USING btree ("project_id","requirement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_req_versions_req_number" ON "requirement_versions" USING btree ("requirement_id","version_number");--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_req_project_code_active" ON "requirements" USING btree ("project_id","code") WHERE "requirements"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_req_code_btree" ON "requirements" USING btree ("code") WHERE "requirements"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_req_title_trgm" ON "requirements" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_req_project_status_updated" ON "requirements" USING btree ("project_id","status","updated_at" DESC) WHERE "requirements"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_tc_project_code_active" ON "test_cases" USING btree ("project_id","code") WHERE "test_cases"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_tc_code_btree" ON "test_cases" USING btree ("code") WHERE "test_cases"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_tc_title_trgm" ON "test_cases" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_tc_project_status_updated" ON "test_cases" USING btree ("project_id","status","updated_at" DESC) WHERE "test_cases"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_results_run_tc" ON "test_results" USING btree ("test_run_id","test_case_id");--> statement-breakpoint
CREATE INDEX "idx_results_run_status" ON "test_results" USING btree ("test_run_id","status");--> statement-breakpoint
CREATE INDEX "idx_results_tc_executed" ON "test_results" USING btree ("project_id","test_case_id","executed_at" DESC);--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_tr_project_code_active" ON "test_runs" USING btree ("project_id","code") WHERE "test_runs"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uidx_users_email_active" ON "users" USING btree ("email") WHERE "users"."deleted_at" IS NULL;
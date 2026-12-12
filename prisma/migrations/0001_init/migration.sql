-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'ADMIN_WHITELIST', 'USER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PdpaLane" AS ENUM ('LANE_A_STANDARD', 'LANE_B_STRICT_PHI');

-- CreateEnum
CREATE TYPE "TriageStatus" AS ENUM ('PENDING', 'PROCESSED', 'SKIPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "KnowledgeSourceType" AS ENUM ('FILE', 'LINE_MESSAGE', 'MANUAL');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'EXPORT');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "line_user_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "picture_url" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_configs" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "system_prompt" TEXT NOT NULL,
    "default_model" TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_master" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_agent_scopes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "can_edit_db" BOOLEAN NOT NULL DEFAULT false,
    "can_export_db" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_agent_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "line_bots" (
    "id" TEXT NOT NULL,
    "bot_slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "encrypted_channel_secret" TEXT NOT NULL,
    "encrypted_access_token" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "is_master_bot" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "line_bots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "line_groups" (
    "id" TEXT NOT NULL,
    "line_group_id" TEXT NOT NULL,
    "group_name" TEXT NOT NULL,
    "line_bot_id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "pdpa_lane" "PdpaLane" NOT NULL DEFAULT 'LANE_A_STANDARD',
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "line_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_messages" (
    "id" TEXT NOT NULL,
    "line_message_id" TEXT NOT NULL,
    "line_group_id" TEXT NOT NULL,
    "sender_line_user_id" TEXT NOT NULL,
    "message_type" TEXT NOT NULL,
    "raw_text_redacted" TEXT,
    "is_noise" BOOLEAN NOT NULL DEFAULT false,
    "triage_status" "TriageStatus" NOT NULL DEFAULT 'PENDING',
    "received_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stored_files" (
    "id" TEXT NOT NULL,
    "line_message_id" TEXT,
    "agent_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "is_encrypted_phi" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMP(3),
    "uploaded_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stored_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_chunks" (
    "id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "source_type" "KnowledgeSourceType" NOT NULL,
    "stored_file_id" TEXT,
    "raw_message_id" TEXT,
    "content" TEXT NOT NULL,
    "metadata_json" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "embedding" vector(768),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ems_operations" (
    "id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "operation_date" TIMESTAMP(3) NOT NULL,
    "shift" TEXT NOT NULL,
    "case_type" TEXT NOT NULL,
    "severity_level" TEXT NOT NULL,
    "unit_name" TEXT NOT NULL,
    "call_time" TIMESTAMP(3),
    "dispatch_time" TIMESTAMP(3),
    "scene_arrival_time" TIMESTAMP(3),
    "response_time_min" DOUBLE PRECISION,
    "summary" TEXT NOT NULL,
    "source_message_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ems_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ems_incidents" (
    "id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "incident_date" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "source_message_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ems_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ems_resources" (
    "id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "status_or_detail" TEXT NOT NULL,
    "effective_date" TIMESTAMP(3),
    "contact_info" TEXT,
    "source_message_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ems_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "table_name" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "before_json" JSONB,
    "after_json" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "export_tokens" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "requested_by_user_id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "target_table" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "export_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_usage_logs" (
    "id" TEXT NOT NULL,
    "agent_id" TEXT,
    "model_name" TEXT NOT NULL,
    "task_type" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "estimated_cost_thb" DECIMAL(12,4) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_line_user_id_key" ON "users"("line_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_configs_slug_key" ON "agent_configs"("slug");

-- CreateIndex
CREATE INDEX "user_agent_scopes_agent_id_idx" ON "user_agent_scopes"("agent_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_agent_scopes_user_id_agent_id_key" ON "user_agent_scopes"("user_id", "agent_id");

-- CreateIndex
CREATE UNIQUE INDEX "line_bots_bot_slug_key" ON "line_bots"("bot_slug");

-- CreateIndex
CREATE INDEX "line_bots_agent_id_idx" ON "line_bots"("agent_id");

-- CreateIndex
CREATE UNIQUE INDEX "line_groups_line_group_id_key" ON "line_groups"("line_group_id");

-- CreateIndex
CREATE INDEX "line_groups_agent_id_idx" ON "line_groups"("agent_id");

-- CreateIndex
CREATE INDEX "line_groups_line_bot_id_idx" ON "line_groups"("line_bot_id");

-- CreateIndex
CREATE UNIQUE INDEX "raw_messages_line_message_id_key" ON "raw_messages"("line_message_id");

-- CreateIndex
CREATE INDEX "raw_messages_line_group_id_received_at_idx" ON "raw_messages"("line_group_id", "received_at");

-- CreateIndex
CREATE INDEX "raw_messages_triage_status_idx" ON "raw_messages"("triage_status");

-- CreateIndex
CREATE INDEX "stored_files_agent_id_idx" ON "stored_files"("agent_id");

-- CreateIndex
CREATE INDEX "stored_files_expires_at_idx" ON "stored_files"("expires_at");

-- CreateIndex
CREATE INDEX "knowledge_chunks_agent_id_is_active_idx" ON "knowledge_chunks"("agent_id", "is_active");

-- CreateIndex
CREATE INDEX "ems_operations_agent_id_operation_date_idx" ON "ems_operations"("agent_id", "operation_date");

-- CreateIndex
CREATE INDEX "ems_incidents_agent_id_incident_date_idx" ON "ems_incidents"("agent_id", "incident_date");

-- CreateIndex
CREATE INDEX "ems_resources_agent_id_resource_type_idx" ON "ems_resources"("agent_id", "resource_type");

-- CreateIndex
CREATE INDEX "audit_logs_table_name_record_id_idx" ON "audit_logs"("table_name", "record_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "export_tokens_token_hash_key" ON "export_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "export_tokens_requested_by_user_id_expires_at_idx" ON "export_tokens"("requested_by_user_id", "expires_at");

-- CreateIndex
CREATE INDEX "api_usage_logs_created_at_idx" ON "api_usage_logs"("created_at");

-- CreateIndex
CREATE INDEX "api_usage_logs_agent_id_created_at_idx" ON "api_usage_logs"("agent_id", "created_at");

-- AddForeignKey
ALTER TABLE "user_agent_scopes" ADD CONSTRAINT "user_agent_scopes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_agent_scopes" ADD CONSTRAINT "user_agent_scopes_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_bots" ADD CONSTRAINT "line_bots_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_groups" ADD CONSTRAINT "line_groups_line_bot_id_fkey" FOREIGN KEY ("line_bot_id") REFERENCES "line_bots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_groups" ADD CONSTRAINT "line_groups_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw_messages" ADD CONSTRAINT "raw_messages_line_group_id_fkey" FOREIGN KEY ("line_group_id") REFERENCES "line_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_line_message_id_fkey" FOREIGN KEY ("line_message_id") REFERENCES "raw_messages"("line_message_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_stored_file_id_fkey" FOREIGN KEY ("stored_file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_raw_message_id_fkey" FOREIGN KEY ("raw_message_id") REFERENCES "raw_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ems_operations" ADD CONSTRAINT "ems_operations_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ems_operations" ADD CONSTRAINT "ems_operations_source_message_id_fkey" FOREIGN KEY ("source_message_id") REFERENCES "raw_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ems_incidents" ADD CONSTRAINT "ems_incidents_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ems_incidents" ADD CONSTRAINT "ems_incidents_source_message_id_fkey" FOREIGN KEY ("source_message_id") REFERENCES "raw_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ems_resources" ADD CONSTRAINT "ems_resources_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ems_resources" ADD CONSTRAINT "ems_resources_source_message_id_fkey" FOREIGN KEY ("source_message_id") REFERENCES "raw_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_tokens" ADD CONSTRAINT "export_tokens_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_tokens" ADD CONSTRAINT "export_tokens_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_usage_logs" ADD CONSTRAINT "api_usage_logs_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;



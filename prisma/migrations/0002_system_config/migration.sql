-- CreateTable
CREATE TABLE "system_configs" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "line_login_channel_id" TEXT,
    "encrypted_line_login_secret" TEXT,
    "super_admin_line_user_id" TEXT,
    "encrypted_gemini_api_key" TEXT,
    "budget_soft_limit_thb" INTEGER NOT NULL DEFAULT 1200,
    "budget_hard_limit_thb" INTEGER NOT NULL DEFAULT 2000,
    "setup_token_hash" TEXT,
    "setup_token_expires_at" TIMESTAMP(3),
    "setup_completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_configs_pkey" PRIMARY KEY ("id")
);

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('PATIENT', 'CAREGIVER', 'ADMIN');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('bn', 'en');

-- CreateEnum
CREATE TYPE "CaregiverPermission" AS ENUM ('PRIMARY', 'ATTENDANT', 'FAMILY_VIEWER');

-- CreateEnum
CREATE TYPE "LinkStatus" AS ENUM ('pending', 'approved', 'rejected', 'revoked');

-- CreateEnum
CREATE TYPE "DosageForm" AS ENUM ('tablet', 'capsule', 'sachet', 'syrup', 'inhaler', 'injection', 'drops');

-- CreateEnum
CREATE TYPE "ReleaseType" AS ENUM ('IR', 'SR', 'XR', 'MR', 'ER', 'DR');

-- CreateEnum
CREATE TYPE "PriceUnit" AS ENUM ('piece', 'sachet', 'bottle', 'device');

-- CreateEnum
CREATE TYPE "StrengthUnit" AS ENUM ('mg', 'mcg', 'g', 'IU', 'ml');

-- CreateEnum
CREATE TYPE "InteractionSeverity" AS ENUM ('YELLOW', 'RED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('draft', 'verified');

-- CreateEnum
CREATE TYPE "PrescriptionStatus" AS ENUM ('active', 'completed', 'archived');

-- CreateEnum
CREATE TYPE "ScheduleType" AS ENUM ('fixed_time', 'meal_relative', 'prn');

-- CreateEnum
CREATE TYPE "ScheduleStatus" AS ENUM ('active', 'completed', 'stopped');

-- CreateEnum
CREATE TYPE "DoseStatus" AS ENUM ('pending', 'taken', 'taken_late', 'skipped', 'missed', 'cancelled');

-- CreateEnum
CREATE TYPE "JobTrigger" AS ENUM ('create', 'edit', 'switch', 'stop', 'reactivate', 'rule_change');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('pending', 'processing', 'done', 'failed');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('MISSED_L1', 'MISSED_L2', 'MISSED_INFO_PRIMARY', 'TAKEN_LATE', 'INTERACTION', 'DUPLICATE_GENERIC', 'ALLERGY', 'REFILL', 'VITAL_ALERT', 'OUTAGE_SUMMARY', 'SECURITY_NOTICE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('RED', 'YELLOW', 'INFO');

-- CreateEnum
CREATE TYPE "MeasurementContext" AS ENUM ('FASTING', 'AFTER_MEAL', 'RANDOM');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'PATIENT',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "language" "Language" NOT NULL DEFAULT 'bn',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_test_data" BOOLEAN NOT NULL DEFAULT false,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "consent_version" TEXT,
    "consent_accepted_at" TIMESTAMPTZ(6),
    "birth_year" INTEGER,
    "blood_group" TEXT,
    "chronic_conditions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "invite_code_hash" TEXT,
    "invite_expires_at" TIMESTAMPTZ(6),
    "alarm_sound" TEXT NOT NULL DEFAULT 'soft_chime',
    "default_meal_times" JSONB,
    "emergency_contact_phone" TEXT,
    "missed_alert_after_minutes" INTEGER NOT NULL DEFAULT 30,
    "default_refill_threshold_days" INTEGER NOT NULL DEFAULT 3,
    "reduce_motion" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_allergies" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "generic_id" UUID NOT NULL,
    "reaction_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "patient_allergies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caregiver_links" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "caregiver_id" UUID NOT NULL,
    "relation" TEXT,
    "permission" "CaregiverPermission" NOT NULL DEFAULT 'FAMILY_VIEWER',
    "status" "LinkStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "caregiver_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generics" (
    "id" UUID NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_bn" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "is_nti" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "generics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" UUID NOT NULL,
    "medicine_code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_bn" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "dosage_form" "DosageForm" NOT NULL,
    "release_type" "ReleaseType" NOT NULL DEFAULT 'IR',
    "unit_price" DECIMAL(10,2) NOT NULL,
    "price_unit" "PriceUnit" NOT NULL DEFAULT 'piece',
    "pack_size" INTEGER,
    "pill_color" TEXT,
    "pill_shape" TEXT,
    "composition_hash" TEXT NOT NULL,
    "data_source" TEXT NOT NULL DEFAULT 'DGDA / MedEx',
    "last_verified_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_ingredients" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "generic_id" UUID NOT NULL,
    "strength_value" DECIMAL(10,3) NOT NULL,
    "strength_unit" "StrengthUnit" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "brand_ingredients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drug_interactions" (
    "id" UUID NOT NULL,
    "generic_a_id" UUID NOT NULL,
    "generic_b_id" UUID NOT NULL,
    "severity" "InteractionSeverity" NOT NULL,
    "warning_bn" TEXT NOT NULL,
    "warning_en" TEXT,
    "recommendation_bn" TEXT NOT NULL,
    "rule_version" INTEGER NOT NULL DEFAULT 1,
    "review_status" "ReviewStatus" NOT NULL DEFAULT 'draft',
    "data_source" TEXT NOT NULL DEFAULT 'BNF / Drugs.com',
    "last_verified_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "drug_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "doctor_name" TEXT NOT NULL,
    "diagnosis" TEXT,
    "prescribed_date" DATE NOT NULL,
    "notes" TEXT,
    "has_file" BOOLEAN NOT NULL DEFAULT false,
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_files" (
    "id" UUID NOT NULL,
    "prescription_id" UUID NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prescription_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedules" (
    "id" UUID NOT NULL,
    "prescription_id" UUID,
    "patient_id" UUID NOT NULL,
    "brand_id" UUID,
    "custom_name" TEXT,
    "dosage_qty" DECIMAL(10,2) NOT NULL,
    "dosage_unit" TEXT NOT NULL,
    "schedule_type" "ScheduleType" NOT NULL,
    "time_slots" JSONB NOT NULL,
    "days_of_week" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "interval_days" INTEGER,
    "pill_color" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "schedule_effective_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "schedule_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "stock_count" DECIMAL(10,2),
    "refill_threshold_days" INTEGER,
    "refill_cycle" INTEGER NOT NULL DEFAULT 1,
    "refill_alerted_at" TIMESTAMPTZ(6),
    "grace_minutes" INTEGER NOT NULL DEFAULT 30,
    "status" "ScheduleStatus" NOT NULL DEFAULT 'active',
    "stopped_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dose_logs" (
    "id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "schedule_version" INTEGER NOT NULL,
    "patient_id" UUID NOT NULL,
    "local_scheduled_date" DATE NOT NULL,
    "slot_key" TEXT,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "DoseStatus" NOT NULL DEFAULT 'pending',
    "previous_status" "DoseStatus",
    "skip_reason" TEXT,
    "taken_at" TIMESTAMPTZ(6),
    "taken_by_user_id" UUID,
    "stock_deducted" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "idempotency_key" TEXT,
    "reminded_at" TIMESTAMPTZ(6),
    "missed_alerted_at" TIMESTAMPTZ(6),
    "escalated_at" TIMESTAMPTZ(6),
    "escalation_level" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dose_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_check_jobs" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "schedule_id" UUID,
    "prescription_id" UUID,
    "trigger" "JobTrigger" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "duration_ms" INTEGER,
    "result_json" JSONB,
    "last_error" TEXT,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "interaction_check_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "dose_log_id" UUID,
    "schedule_id" UUID,
    "secondary_schedule_id" UUID,
    "type" "AlertType" NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "title_bn" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "message_bn" TEXT NOT NULL,
    "message_en" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "acknowledged_at" TIMESTAMPTZ(6),
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vitals_logs" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "logged_by" UUID NOT NULL,
    "systolic_bp" INTEGER,
    "diastolic_bp" INTEGER,
    "blood_sugar_mmol" DECIMAL(4,1),
    "measurement_context" "MeasurementContext",
    "weight_kg" DECIMAL(5,2),
    "pulse_bpm" INTEGER,
    "is_abnormal" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "measured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vitals_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_heartbeats" (
    "id" UUID NOT NULL,
    "worker_name" TEXT NOT NULL,
    "last_heartbeat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_success_at" TIMESTAMPTZ(6),
    "jobs_processed" INTEGER NOT NULL DEFAULT 0,
    "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worker_heartbeats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "diff_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limits" (
    "id" UUID NOT NULL,
    "key_hash" TEXT NOT NULL,
    "window_start" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "blocked_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "patient_allergies_patient_id_generic_id_key" ON "patient_allergies"("patient_id", "generic_id");

-- CreateIndex
CREATE UNIQUE INDEX "caregiver_links_patient_id_caregiver_id_key" ON "caregiver_links"("patient_id", "caregiver_id");

-- CreateIndex
CREATE UNIQUE INDEX "generics_name_en_key" ON "generics"("name_en");

-- CreateIndex
CREATE UNIQUE INDEX "brands_medicine_code_key" ON "brands"("medicine_code");

-- CreateIndex
CREATE INDEX "brands_composition_hash_idx" ON "brands"("composition_hash");

-- CreateIndex
CREATE UNIQUE INDEX "brand_ingredients_brand_id_generic_id_key" ON "brand_ingredients"("brand_id", "generic_id");

-- CreateIndex
CREATE UNIQUE INDEX "drug_interactions_generic_a_id_generic_b_id_key" ON "drug_interactions"("generic_a_id", "generic_b_id");

-- CreateIndex
CREATE UNIQUE INDEX "prescription_files_prescription_id_key" ON "prescription_files"("prescription_id");

-- CreateIndex
CREATE INDEX "schedules_patient_id_status_idx" ON "schedules"("patient_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "dose_logs_idempotency_key_key" ON "dose_logs"("idempotency_key");

-- CreateIndex
CREATE INDEX "dose_logs_patient_id_local_scheduled_date_idx" ON "dose_logs"("patient_id", "local_scheduled_date");

-- CreateIndex
CREATE INDEX "dose_logs_status_scheduled_at_idx" ON "dose_logs"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "interaction_check_jobs_status_created_at_idx" ON "interaction_check_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "alerts_schedule_id_idx" ON "alerts"("schedule_id");

-- CreateIndex
CREATE INDEX "alerts_secondary_schedule_id_idx" ON "alerts"("secondary_schedule_id");

-- CreateIndex
CREATE INDEX "alerts_recipient_id_is_read_idx" ON "alerts"("recipient_id", "is_read");

-- CreateIndex
CREATE UNIQUE INDEX "alerts_recipient_id_type_dedupe_key_key" ON "alerts"("recipient_id", "type", "dedupe_key");

-- CreateIndex
CREATE INDEX "vitals_logs_patient_id_measured_at_idx" ON "vitals_logs"("patient_id", "measured_at");

-- CreateIndex
CREATE UNIQUE INDEX "worker_heartbeats_worker_name_key" ON "worker_heartbeats"("worker_name");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "rate_limits_key_hash_key" ON "rate_limits"("key_hash");

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_generic_id_fkey" FOREIGN KEY ("generic_id") REFERENCES "generics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caregiver_links" ADD CONSTRAINT "caregiver_links_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caregiver_links" ADD CONSTRAINT "caregiver_links_caregiver_id_fkey" FOREIGN KEY ("caregiver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_ingredients" ADD CONSTRAINT "brand_ingredients_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_ingredients" ADD CONSTRAINT "brand_ingredients_generic_id_fkey" FOREIGN KEY ("generic_id") REFERENCES "generics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drug_interactions" ADD CONSTRAINT "drug_interactions_generic_a_id_fkey" FOREIGN KEY ("generic_a_id") REFERENCES "generics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drug_interactions" ADD CONSTRAINT "drug_interactions_generic_b_id_fkey" FOREIGN KEY ("generic_b_id") REFERENCES "generics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_files" ADD CONSTRAINT "prescription_files_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_logs" ADD CONSTRAINT "dose_logs_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_logs" ADD CONSTRAINT "dose_logs_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_logs" ADD CONSTRAINT "dose_logs_taken_by_user_id_fkey" FOREIGN KEY ("taken_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_check_jobs" ADD CONSTRAINT "interaction_check_jobs_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_check_jobs" ADD CONSTRAINT "interaction_check_jobs_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_check_jobs" ADD CONSTRAINT "interaction_check_jobs_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_dose_log_id_fkey" FOREIGN KEY ("dose_log_id") REFERENCES "dose_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_secondary_schedule_id_fkey" FOREIGN KEY ("secondary_schedule_id") REFERENCES "schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vitals_logs" ADD CONSTRAINT "vitals_logs_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vitals_logs" ADD CONSTRAINT "vitals_logs_logged_by_fkey" FOREIGN KEY ("logged_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ==========================================================
-- Hand-written CHECK constraints & partial unique index
-- (per docs/spec/05-database.md and docs/AUDIT_FIXES.md)
-- ==========================================================

ALTER TABLE "users"
  ADD CONSTRAINT "users_missed_alert_after_minutes_check"
  CHECK ("missed_alert_after_minutes" BETWEEN 1 AND 120);

ALTER TABLE "brands"
  ADD CONSTRAINT "brands_unit_price_positive_check"
  CHECK ("unit_price" > 0);

ALTER TABLE "brand_ingredients"
  ADD CONSTRAINT "brand_ingredients_strength_positive_check"
  CHECK ("strength_value" > 0);

ALTER TABLE "drug_interactions"
  ADD CONSTRAINT "drug_interactions_ordered_pair_check"
  CHECK ("generic_a_id" < "generic_b_id");

ALTER TABLE "prescription_files"
  ADD CONSTRAINT "prescription_files_mime_type_check"
  CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
  ADD CONSTRAINT "prescription_files_size_bytes_check"
  CHECK ("size_bytes" > 0 AND "size_bytes" <= 512000);

ALTER TABLE "schedules"
  ADD CONSTRAINT "schedules_brand_xor_custom_check"
  CHECK (("brand_id" IS NOT NULL) <> ("custom_name" IS NOT NULL)),
  ADD CONSTRAINT "schedules_dosage_qty_positive_check"
  CHECK ("dosage_qty" > 0),
  ADD CONSTRAINT "schedules_days_or_interval_check"
  CHECK (cardinality("days_of_week") = 0 OR "interval_days" IS NULL),
  ADD CONSTRAINT "schedules_stock_count_non_negative_check"
  CHECK ("stock_count" IS NULL OR "stock_count" >= 0),
  ADD CONSTRAINT "schedules_grace_minutes_check"
  CHECK ("grace_minutes" BETWEEN 1 AND 120);

ALTER TABLE "vitals_logs"
  ADD CONSTRAINT "vitals_logs_bp_pair_check"
  CHECK (("systolic_bp" IS NULL) = ("diastolic_bp" IS NULL)),
  ADD CONSTRAINT "vitals_logs_bp_range_check"
  CHECK ("systolic_bp" IS NULL OR ("systolic_bp" BETWEEN 60 AND 260 AND "diastolic_bp" BETWEEN 30 AND 160 AND "systolic_bp" > "diastolic_bp")),
  ADD CONSTRAINT "vitals_logs_sugar_range_check"
  CHECK ("blood_sugar_mmol" IS NULL OR ("blood_sugar_mmol" BETWEEN 1.0 AND 45.0)),
  ADD CONSTRAINT "vitals_logs_weight_range_check"
  CHECK ("weight_kg" IS NULL OR ("weight_kg" BETWEEN 1 AND 300)),
  ADD CONSTRAINT "vitals_logs_pulse_range_check"
  CHECK ("pulse_bpm" IS NULL OR ("pulse_bpm" BETWEEN 30 AND 220)),
  ADD CONSTRAINT "vitals_logs_at_least_one_reading_check"
  CHECK ("systolic_bp" IS NOT NULL OR "blood_sugar_mmol" IS NOT NULL OR "weight_kg" IS NOT NULL OR "pulse_bpm" IS NOT NULL);

-- Partial unique index: one scheduled dose per (schedule, local date, slot) when slot_key is set (PRN has NULL)
CREATE UNIQUE INDEX "dose_logs_schedule_date_slot_unique_idx"
  ON "dose_logs" ("schedule_id", "local_scheduled_date", "slot_key")
  WHERE "slot_key" IS NOT NULL;

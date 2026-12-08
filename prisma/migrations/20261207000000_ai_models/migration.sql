-- CreateEnum
CREATE TYPE "AiModelCapability" AS ENUM ('TEXT', 'IMAGE');

-- CreateTable
CREATE TABLE "AiModel" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "capability" "AiModelCapability" NOT NULL,
    "label" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiModel_pkey" PRIMARY KEY ("id")
);

-- Backfill: cada proveedor ya tenía un único modelo de texto en "AiProviderConfig"."model".
-- Lo movemos a "AiModel" como modelo de texto por defecto para no perder la configuración.
INSERT INTO "AiModel" ("id", "configId", "modelId", "capability", "label", "isDefault", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    "AiProviderConfig"."id",
    "AiProviderConfig"."model",
    'TEXT',
    NULL,
    "AiProviderConfig"."isDefault",
    now(),
    now()
FROM "AiProviderConfig"
WHERE "AiProviderConfig"."model" IS NOT NULL AND "AiProviderConfig"."model" <> ''
ON CONFLICT DO NOTHING;

-- CreateIndex
CREATE UNIQUE INDEX "AiModel_configId_capability_modelId_key"
    ON "AiModel"("configId", "capability", "modelId");

CREATE INDEX "AiModel_configId_capability_isDefault_idx"
    ON "AiModel"("configId", "capability", "isDefault");

-- AddForeignKey
ALTER TABLE "AiModel"
    ADD CONSTRAINT "AiModel_configId_fkey"
    FOREIGN KEY ("configId") REFERENCES "AiProviderConfig"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- DropColumn
ALTER TABLE "AiProviderConfig" DROP COLUMN "model";

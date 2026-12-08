-- CreateTable
CREATE TABLE "AiModelCatalog" (
    "id" TEXT NOT NULL,
    "provider" "AiProvider" NOT NULL,
    "capability" "AiModelCapability" NOT NULL,
    "modelId" TEXT NOT NULL,
    "label" TEXT,
    "pricing" JSONB,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiModelCatalog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiModelCatalog_provider_capability_modelId_key"
    ON "AiModelCatalog"("provider", "capability", "modelId");

CREATE INDEX "AiModelCatalog_provider_capability_idx"
    ON "AiModelCatalog"("provider", "capability");

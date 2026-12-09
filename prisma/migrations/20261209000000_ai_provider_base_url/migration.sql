-- AlterTable
ALTER TABLE "AiProviderConfig" ADD COLUMN "baseUrl" TEXT;

-- El catálogo es una caché reconstruible del listado de la API: se vacía para
-- poder atarlo a cada configuración (antes era compartido por proveedor) y se
-- repuebla con "Actualizar listado".
DELETE FROM "AiModelCatalog";

-- DropIndex
DROP INDEX "AiModelCatalog_provider_capability_modelId_key";

-- DropIndex
DROP INDEX "AiModelCatalog_provider_capability_idx";

-- AlterTable
ALTER TABLE "AiModelCatalog" DROP COLUMN "provider",
ADD COLUMN     "configId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "AiModelCatalog_configId_capability_idx" ON "AiModelCatalog"("configId", "capability");

-- CreateIndex
CREATE UNIQUE INDEX "AiModelCatalog_configId_capability_modelId_key" ON "AiModelCatalog"("configId", "capability", "modelId");

-- AddForeignKey
ALTER TABLE "AiModelCatalog" ADD CONSTRAINT "AiModelCatalog_configId_fkey" FOREIGN KEY ("configId") REFERENCES "AiProviderConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

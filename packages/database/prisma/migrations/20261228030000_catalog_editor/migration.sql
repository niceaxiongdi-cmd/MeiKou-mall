ALTER TABLE "Sku" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "Sku_merchantId_productId_active_idx" ON "Sku"("merchantId","productId","active");

CREATE TYPE "PlatformRole" AS ENUM ('CUSTOMER', 'PLATFORM_ADMIN');
CREATE TYPE "MerchantRole" AS ENUM ('OWNER', 'MANAGER', 'STAFF');
CREATE TYPE "MerchantStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED');
CREATE TYPE "ProductStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

CREATE TABLE "User" ("id" UUID NOT NULL, "phone" TEXT NOT NULL, "role" "PlatformRole" NOT NULL DEFAULT 'CUSTOMER', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "User_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Merchant" ("id" UUID NOT NULL, "name" TEXT NOT NULL, "slug" TEXT NOT NULL, "status" "MerchantStatus" NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Merchant_pkey" PRIMARY KEY ("id"));
CREATE TABLE "MerchantMember" ("merchantId" UUID NOT NULL, "userId" UUID NOT NULL, "role" "MerchantRole" NOT NULL DEFAULT 'STAFF', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "MerchantMember_pkey" PRIMARY KEY ("merchantId", "userId"));
CREATE TABLE "Product" ("id" UUID NOT NULL, "merchantId" UUID NOT NULL, "slug" TEXT NOT NULL, "title" TEXT NOT NULL, "description" TEXT, "status" "ProductStatus" NOT NULL DEFAULT 'DRAFT', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Product_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Sku" ("id" UUID NOT NULL, "merchantId" UUID NOT NULL, "productId" UUID NOT NULL, "code" TEXT NOT NULL, "name" TEXT NOT NULL, "priceFen" INTEGER NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Sku_pkey" PRIMARY KEY ("id"), CONSTRAINT "Sku_price_nonnegative" CHECK ("priceFen" >= 0));
CREATE TABLE "Inventory" ("merchantId" UUID NOT NULL, "skuId" UUID NOT NULL, "onHand" INTEGER NOT NULL DEFAULT 0, "reserved" INTEGER NOT NULL DEFAULT 0, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Inventory_pkey" PRIMARY KEY ("merchantId", "skuId"), CONSTRAINT "Inventory_valid_quantities" CHECK ("onHand" >= 0 AND "reserved" >= 0 AND "reserved" <= "onHand"));

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "Merchant_slug_key" ON "Merchant"("slug");
CREATE INDEX "MerchantMember_userId_idx" ON "MerchantMember"("userId");
CREATE UNIQUE INDEX "Product_merchantId_id_key" ON "Product"("merchantId", "id");
CREATE UNIQUE INDEX "Product_merchantId_slug_key" ON "Product"("merchantId", "slug");
CREATE INDEX "Product_merchantId_status_idx" ON "Product"("merchantId", "status");
CREATE UNIQUE INDEX "Sku_merchantId_id_key" ON "Sku"("merchantId", "id");
CREATE UNIQUE INDEX "Sku_merchantId_code_key" ON "Sku"("merchantId", "code");
CREATE INDEX "Sku_merchantId_productId_idx" ON "Sku"("merchantId", "productId");
ALTER TABLE "MerchantMember" ADD CONSTRAINT "MerchantMember_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MerchantMember" ADD CONSTRAINT "MerchantMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Sku" ADD CONSTRAINT "Sku_merchantId_productId_fkey" FOREIGN KEY ("merchantId", "productId") REFERENCES "Product"("merchantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_merchantId_skuId_fkey" FOREIGN KEY ("merchantId", "skuId") REFERENCES "Sku"("merchantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

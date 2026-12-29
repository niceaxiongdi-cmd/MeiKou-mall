CREATE TABLE "ShippingAddress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "recipient" VARCHAR(60) NOT NULL,
    "phone" VARCHAR(11) NOT NULL,
    "region" VARCHAR(120) NOT NULL,
    "addressLine" VARCHAR(200) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ShippingAddress_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ShippingAddress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ShippingAddress_userId_createdAt_idx" ON "ShippingAddress"("userId", "createdAt");

ALTER TABLE "Order" ADD COLUMN "shippingAddress" JSONB;

ALTER TABLE "ShippingAddress"
    ADD COLUMN "longitude" DOUBLE PRECISION,
    ADD COLUMN "latitude" DOUBLE PRECISION,
    ADD CONSTRAINT "ShippingAddress_coordinate_pair_check" CHECK (
        ("longitude" IS NULL AND "latitude" IS NULL) OR
        ("longitude" IS NOT NULL AND "latitude" IS NOT NULL AND
         "longitude" BETWEEN -180 AND 180 AND "latitude" BETWEEN -90 AND 90)
    );

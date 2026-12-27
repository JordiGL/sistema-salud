-- Un código puede ser para una base que ya existe: al canjearlo cambia su token y conserva lo demás.
ALTER TABLE "device_pairings" ADD COLUMN "deviceId" TEXT;

-- AddForeignKey
ALTER TABLE "device_pairings" ADD CONSTRAINT "device_pairings_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

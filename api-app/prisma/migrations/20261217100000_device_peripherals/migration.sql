-- AlterTable
ALTER TABLE "devices" ADD COLUMN "peripherals" JSONB;

-- La banda ya elegida pasa a ser el primer aparato de la lista, con la pausa que tuviera.
UPDATE "devices" d SET "peripherals" = jsonb_build_array(jsonb_build_object(
  'id', gen_random_uuid()::text,
  'type', 'heart',
  'address', d."band"->>'address',
  'name', d."band"->>'name',
  'paused', EXISTS (
    SELECT 1 FROM "Setting" s
    WHERE s."profileId" = d."profileId" AND s."key" = 'device_alert_pause' AND s."value"->'devices' ? d."id"
  )
))
WHERE jsonb_typeof(d."band") = 'object';

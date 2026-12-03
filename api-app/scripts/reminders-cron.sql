-- Recordatorios: la propia base de datos llama a la API cada 5 minutos (pg_cron + pg_net)
-- y la API decide si toca avisar.
--
-- Antes: en Supabase → Integrations → Vault → Secrets, crear dos secretos con estos nombres:
--   reminder_api_url   dirección de la API de producción (https://..., sin barra final)
--   cron_secret        la misma clave que la variable CRON_SECRET de la API en Vercel
-- Después: pegar este archivo entero en Supabase → SQL Editor y pulsar Run.
-- No hay que cambiar nada del texto, y se puede ejecutar varias veces.
--
-- Para quitarlo:
--   select cron.unschedule('vitalai-recordatorio');
--   select cron.unschedule('vitalai-limpiar-cron');

do $check$
begin
  if (select count(*) from vault.decrypted_secrets
      where name in ('reminder_api_url', 'cron_secret')
        and coalesce(decrypted_secret, '') <> '') <> 2 then
    raise exception 'Faltan en el Vault los secretos reminder_api_url y cron_secret';
  end if;
end
$check$;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- La dirección y la clave se leen del Vault en cada llamada: al cambiarlas no hay que repetir esto.
select cron.schedule('vitalai-recordatorio', '*/5 * * * *', $job$
  select net.http_post(
    url := (
      select rtrim(btrim(decrypted_secret, E' \n\r\t'), '/') || '/notifications/reminders/run'
      from vault.decrypted_secrets where name = 'reminder_api_url'
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select btrim(decrypted_secret, E' \n\r\t')
        from vault.decrypted_secrets where name = 'cron_secret'
      )
    ),
    timeout_milliseconds := 60000
  );
$job$);

-- pg_cron apunta cada ejecución: se borran las de hace más de 7 días.
select cron.schedule('vitalai-limpiar-cron', '30 3 * * *', $job$
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$job$);

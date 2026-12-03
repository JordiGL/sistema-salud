# Crea la tarea programada de Windows que hace la copia de seguridad cada dia (y al iniciar sesion).
# Uso (desde api-app):  powershell -ExecutionPolicy Bypass -File scripts\schedule-backup.ps1
# Para quitarla:        Unregister-ScheduledTask -TaskName 'Vital.ai backup'
$ErrorActionPreference = 'Stop'
$api = Split-Path -Parent $PSScriptRoot
New-Item -ItemType Directory -Force "$api\backups" | Out-Null

$action = New-ScheduledTaskAction -Execute 'cmd.exe' -WorkingDirectory $api `
  -Argument '/c npm run backup >> backups\backup.log 2>&1'
$daily = New-ScheduledTaskTrigger -Daily -At '20:00'
$logon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$logon.Delay = 'PT5M'  # da tiempo a que Google Drive monte su unidad
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Register-ScheduledTask -TaskName 'Vital.ai backup' -Action $action -Trigger $daily, $logon -Settings $settings -Force | Out-Null
Write-Host "Tarea creada. Pruebala con:  Start-ScheduledTask -TaskName 'Vital.ai backup'"
Write-Host "Resultado en: $api\backups\backup.log"

# Lo que ejecuta la tarea programada: hace la copia, la anota en backups\backup.log
# y, si falla, muestra un aviso de Windows que no se cierra solo.
# Para ver el aviso sin hacer ninguna copia (desde api-app):
#   powershell -ExecutionPolicy Bypass -File scripts\run-backup.ps1 -Command "exit 1"
param(
  [string]$Command = 'npm run backup',
  [switch]$NoPopup
)
$api = Split-Path -Parent $PSScriptRoot
Set-Location $api
New-Item -ItemType Directory -Force "$api\backups" | Out-Null

cmd.exe /c "$Command >> backups\backup.log 2>&1"
$code = $LASTEXITCODE
if ($code -eq 0) { exit 0 }

Add-Content "$api\backups\backup.log" "$(Get-Date -Format s) LA COPIA HA FALLADO (codigo $code)"
if (-not $NoPopup) {
  Add-Type -AssemblyName System.Windows.Forms
  $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
  [System.Windows.Forms.MessageBox]::Show(
    $owner,
    "La copia de seguridad ha fallado.`n`nMira el motivo al final de:`n$api\backups\backup.log",
    'Vital.ai', 'OK', 'Warning') | Out-Null
}
exit $code

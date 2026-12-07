# Saves a copy of the database to C:\ProgramData\CrescentLifestyle\backups and keeps the newest 30.
param([switch]$Quiet)
$ErrorActionPreference = 'Stop'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not (New-Object Security.Principal.WindowsPrincipal($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    # The database password is readable by administrators only, so ask for elevation
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit 0
}

try {
    $dataDir = Join-Path $env:ProgramData 'CrescentLifestyle'
    $config = Get-Content -Raw (Join-Path $dataDir 'config.json') | ConvertFrom-Json
    $backups = Join-Path $dataDir 'backups'
    New-Item -ItemType Directory -Force -Path $backups | Out-Null
    $file = Join-Path $backups ("crescent-{0}.sql" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))

    $env:MYSQL_PWD = (Get-Content -Raw (Join-Path $dataDir 'db-root.txt')).Trim()
    & (Join-Path $PSScriptRoot 'mysql\bin\mysqldump.exe') --protocol=tcp --host=127.0.0.1 "--port=$($config.db.port)" --user=root `
        --single-transaction --databases crescent "--result-file=$file"
    if ($LASTEXITCODE -ne 0) { throw 'mysqldump failed.' }

    Get-ChildItem $backups -Filter 'crescent-*.sql' | Sort-Object Name -Descending | Select-Object -Skip 30 | Remove-Item -Force
    if (-not $Quiet) { Write-Host "Backup saved to $file"; Read-Host 'Press Enter to close' }
}
catch {
    if (-not $Quiet) { Write-Host "Backup failed: $($_.Exception.Message)"; Read-Host 'Press Enter to close' }
    exit 1
}
finally { $env:MYSQL_PWD = $null }

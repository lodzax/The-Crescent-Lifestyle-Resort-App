# Configures The Crescent Lifestyle on the server computer. Run elevated by the installer.
#   -Mode install    first install, repair or upgrade (existing data is kept)
#   -Mode stop       stop the application and database so files can be replaced
#   -Mode uninstall  remove the service, scheduled tasks and firewall rule (data is kept)
param(
    [ValidateSet('install', 'stop', 'uninstall')] [string]$Mode = 'install',
    [Parameter(Mandatory = $true)] [string]$InstallDir,
    [int]$Port = 8080,
    [int]$DbPort = 3307
)
$ErrorActionPreference = 'Stop'

$DataDir = Join-Path $env:ProgramData 'CrescentLifestyle'
$LogDir = Join-Path $DataDir 'logs'
$MySqlData = Join-Path $DataDir 'mysql-data'
$ConfigFile = Join-Path $DataDir 'config.json'
$RootFile = Join-Path $DataDir 'db-root.txt'
$IniFile = Join-Path $DataDir 'my.ini'
$Marker = Join-Path $DataDir 'initialising'
$Node = Join-Path $InstallDir 'node\node.exe'
$Server = Join-Path $InstallDir 'app\server.cjs'
$MySqlBin = Join-Path $InstallDir 'mysql\bin'
$ServiceName = 'CrescentMySQL'
$AppTask = 'Crescent Lifestyle Server'
$BackupTask = 'Crescent Lifestyle Backup'
$RuleName = 'The Crescent Lifestyle (LAN)'

# Well-known account ids work on every Windows language
$Admins = '*S-1-5-32-544'
$System = '*S-1-5-18'
$LocalService = '*S-1-5-19'

function Write-Utf8([string]$Path, [string]$Text) {
    [System.IO.File]::WriteAllText($Path, $Text, (New-Object System.Text.UTF8Encoding($false)))
}

function New-Secret {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

function Stop-App {
    if (Get-ScheduledTask -TaskName $AppTask -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $AppTask }
    Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Node } | Stop-Process -Force
}

function Stop-Database {
    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -ne 'Stopped') {
        Stop-Service -Name $ServiceName -Force
        (Get-Service -Name $ServiceName).WaitForStatus('Stopped', '00:01:00')
    }
}

if ($Mode -eq 'stop') {
    Stop-App
    Stop-Database
    exit 0
}

if ($Mode -eq 'uninstall') {
    Stop-App
    foreach ($task in @($AppTask, $BackupTask)) {
        if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $task -Confirm:$false }
    }
    Stop-Database
    if (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue) { & "$MySqlBin\mysqld.exe" --remove $ServiceName }
    Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    exit 0
}

New-Item -ItemType Directory -Force -Path $DataDir, $LogDir, (Join-Path $DataDir 'backups') | Out-Null
Start-Transcript -Path (Join-Path $LogDir 'setup.log') -Append | Out-Null
try {
    # Only administrators may read the database files and passwords
    & icacls $DataDir /inheritance:r /grant:r "${Admins}:(OI)(CI)F" "${System}:(OI)(CI)F" "${LocalService}:(RX)" | Out-Null
    & icacls $LogDir /grant:r "${LocalService}:(OI)(CI)M" | Out-Null

    Stop-App
    $inUse = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
    if ($inUse) { throw "Port $Port is already used by another program. Run the installer again and choose a different port." }

    $fresh = -not (Test-Path $ConfigFile)
    if ($fresh) {
        # A marker left behind means an earlier first-time setup failed part way, so there is no data to lose
        if (Test-Path $Marker) {
            Stop-Database
            if (Test-Path $MySqlData) { Remove-Item -Recurse -Force $MySqlData }
        }
        elseif (Test-Path $MySqlData) {
            throw "A database already exists in $MySqlData but config.json is missing. Restore config.json, or move that folder away first."
        }
        if (Get-NetTCPConnection -State Listen -LocalPort $DbPort -ErrorAction SilentlyContinue) {
            throw "Port $DbPort, needed by the database, is already in use."
        }
        Write-Utf8 $Marker 'first-time setup in progress'
    }

    $base = (Join-Path $InstallDir 'mysql') -replace '\\', '/'
    $data = $MySqlData -replace '\\', '/'
    $logs = $LogDir -replace '\\', '/'
    # The database only listens on this computer: other computers talk to the application, never to MySQL
    Write-Utf8 $IniFile @"
[mysqld]
basedir="$base"
datadir="$data"
port=$DbPort
bind-address=127.0.0.1
mysqlx=0
character-set-server=utf8mb4
skip-log-bin
log-error="$logs/mysql.log"
"@

    if ($fresh) {
        Write-Host 'Creating the database...'
        & "$MySqlBin\mysqld.exe" "--defaults-file=$IniFile" --initialize-insecure
        if ($LASTEXITCODE -ne 0) { throw "MySQL could not create its data folder. See $LogDir\mysql.log" }
    }

    if (-not (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue)) {
        & "$MySqlBin\mysqld.exe" --install $ServiceName "--defaults-file=$IniFile"
        if ($LASTEXITCODE -ne 0) { throw 'Could not register the MySQL service.' }
    }
    Set-Service -Name $ServiceName -StartupType Automatic
    & sc.exe failure $ServiceName reset= 86400 actions= restart/5000/restart/30000/restart/60000 | Out-Null
    Start-Service -Name $ServiceName

    if ($fresh) {
        $appPassword = New-Secret
        $rootPassword = New-Secret
        $ready = $false
        for ($i = 0; $i -lt 60 -and -not $ready; $i++) {
            Start-Sleep -Seconds 2
            # failed pings are expected while MySQL starts, so they must not abort the script
            $ErrorActionPreference = 'Continue'
            & "$MySqlBin\mysqladmin.exe" --protocol=tcp --host=127.0.0.1 --port=$DbPort --user=root ping | Out-Null
            $ready = ($LASTEXITCODE -eq 0)
            $ErrorActionPreference = 'Stop'
        }
        if (-not $ready) { throw "MySQL did not start. See $LogDir\mysql.log" }
        $sql = "CREATE DATABASE IF NOT EXISTS crescent CHARACTER SET utf8mb4;" +
               "CREATE USER IF NOT EXISTS 'crescent'@'localhost' IDENTIFIED BY '$appPassword';" +
               "CREATE USER IF NOT EXISTS 'crescent'@'127.0.0.1' IDENTIFIED BY '$appPassword';" +
               "GRANT ALL PRIVILEGES ON crescent.* TO 'crescent'@'localhost';" +
               "GRANT ALL PRIVILEGES ON crescent.* TO 'crescent'@'127.0.0.1';" +
               "ALTER USER 'root'@'localhost' IDENTIFIED BY '$rootPassword';"
        & "$MySqlBin\mysql.exe" --protocol=tcp --host=127.0.0.1 --port=$DbPort --user=root "--execute=$sql"
        if ($LASTEXITCODE -ne 0) { throw 'Could not create the application database.' }
        Write-Utf8 $RootFile $rootPassword
    }
    else {
        $appPassword = (Get-Content -Raw $ConfigFile | ConvertFrom-Json).db.password
    }

    $config = @{
        port      = $Port
        staticDir = (Join-Path $InstallDir 'app\dist')
        logFile   = (Join-Path $LogDir 'server.log')
        db        = @{ host = '127.0.0.1'; port = $DbPort; user = 'crescent'; password = $appPassword; database = 'crescent' }
    }
    Write-Utf8 $ConfigFile (ConvertTo-Json $config)
    & icacls $ConfigFile /inheritance:r /grant:r "${Admins}:F" "${System}:F" "${LocalService}:R" | Out-Null
    & icacls $RootFile /inheritance:r /grant:r "${Admins}:F" "${System}:F" | Out-Null
    if (Test-Path $Marker) { Remove-Item -Force $Marker }

    # The administrator's details arrive in environment variables so the password never appears on a command line
    if ($env:CRESCENT_ADMIN_EMAIL) {
        Write-Host 'Creating the administrator account...'
        $ErrorActionPreference = 'Continue'
        & $Node $Server admin $ConfigFile 2>&1 | ForEach-Object { Write-Host "$_" }
        $exitCode = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        if ($exitCode -ne 0) { throw 'Could not create the administrator account.' }
    }

    Write-Host 'Registering the application...'
    $action = New-ScheduledTaskAction -Execute $Node -Argument "`"$Server`" serve `"$ConfigFile`"" -WorkingDirectory (Join-Path $InstallDir 'app')
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
        -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 255 -RestartInterval (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName $AppTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null

    # Daily database backup at 02:00 (or when the computer is next on)
    $backupScript = Join-Path $InstallDir 'backup.ps1'
    $backupAction = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`" -Quiet"
    $backupPrincipal = New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount
    Register-ScheduledTask -TaskName $BackupTask -Action $backupAction -Trigger (New-ScheduledTaskTrigger -Daily -At '02:00') `
        -Principal $backupPrincipal -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Force | Out-Null

    # Let other computers on a private or domain network reach the application
    Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Domain, Private | Out-Null

    Start-ScheduledTask -TaskName $AppTask
    $up = $false
    for ($i = 0; $i -lt 60 -and -not $up; $i++) {
        Start-Sleep -Seconds 2
        try { $up = (Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 5).StatusCode -eq 200 } catch { }
    }
    if (-not $up) {
        Get-Content (Join-Path $LogDir 'server.log') -Tail 30 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
        throw "The application did not start. See $LogDir\server.log"
    }

    # Tell the administrator which address the other computers should use
    $lines = @('Open one of these addresses in the web browser on each client computer:', '', "  http://${env:COMPUTERNAME}:$Port")
    Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        ForEach-Object { $lines += "  http://$($_.IPAddress):$Port" }
    $lines += @('', 'Or run the Crescent client installer on each computer and enter the server name or address.',
        'Give this server a fixed IP address (a DHCP reservation on the router) so the address does not change,',
        'and set it never to sleep.')
    if (Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' }) {
        $lines += @('', 'IMPORTANT: Windows treats this network as PUBLIC, so other computers are blocked.',
            'Open Settings > Network & Internet, select the network and change it to Private.')
    }
    Write-Utf8 (Join-Path $InstallDir 'Client addresses.txt') (($lines -join "`r`n") + "`r`n")
    # Tells the installer that a later run is an upgrade
    Write-Utf8 (Join-Path $DataDir 'installed') (Get-Date -Format 's')
    Write-Host 'Setup finished.'
    Stop-Transcript | Out-Null
    exit 0
}
catch {
    Write-Host "SETUP FAILED: $($_.Exception.Message)"
    Stop-Transcript | Out-Null
    exit 1
}

# PlantPulse local setup (Windows PowerShell). Invoked by make.bat.
# Requires: Java 21+, PostgreSQL (psql), Docker Desktop or Podman, curl.
param(
    [Parameter(Position = 0)]
    [ValidateSet("setup", "check", "env", "postgres", "redis", "hosts", "start", "stop", "signup", "frontend", "status", "help")]
    [string]$Command = "help"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

$AccountDomain = if ($env:ACCOUNT_DOMAIN) { $env:ACCOUNT_DOMAIN } else { "localplant" }
$AccountEmail = if ($env:ACCOUNT_EMAIL) { $env:ACCOUNT_EMAIL } else { "owner@localplant.test" }
$AccountPassword = if ($env:ACCOUNT_PASSWORD) { $env:ACCOUNT_PASSWORD } else { "P@ssw0rd123" }
$AccountCompany = if ($env:ACCOUNT_COMPANY) { $env:ACCOUNT_COMPANY } else { "Local Plant" }
$AccountFirst = if ($env:ACCOUNT_FIRST) { $env:ACCOUNT_FIRST } else { "Local" }
$AccountLast = if ($env:ACCOUNT_LAST) { $env:ACCOUNT_LAST } else { "Owner" }
$BundleType = if ($env:BUNDLE_TYPE) { $env:BUNDLE_TYPE } else { "PLANT_MONITORING" }
$Region = if ($env:REGION) { $env:REGION } else { "ap-south-1" }
$ApiPort = if ($env:API_PORT) { $env:API_PORT } else { "3000" }
$WorkerPort = if ($env:WORKER_PORT) { $env:WORKER_PORT } else { "8081" }
$BaseUrl = "http://127.0.0.1:$ApiPort"
$HostAlias = "$AccountDomain.localhost"
$DbUser = if ($env:DB_USER) { $env:DB_USER } else { "plantpulse" }
$DbPassword = if ($env:DB_PASSWORD) { $env:DB_PASSWORD } else { "plantpulse" }
$DbName = if ($env:DB_NAME) { $env:DB_NAME } else { "plantpulse_accounts" }

function Log([string]$Msg) { Write-Host "==> $Msg" }
function Die([string]$Msg) { Write-Error $Msg; exit 1 }

function Need-Cmd([string]$Name) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        Die "Missing required command: $Name"
    }
}

function Test-Port([int]$Port) {
    try {
        $c = New-Object System.Net.Sockets.TcpClient
        $c.Connect("127.0.0.1", $Port)
        $c.Close()
        return $true
    } catch { return $false }
}

function Api-Healthy {
    try {
        Invoke-RestMethod -Uri "$BaseUrl/actuator/health" -TimeoutSec 3 | Out-Null
        return $true
    } catch { return $false }
}

function Worker-Healthy {
    try {
        Invoke-RestMethod -Uri "http://127.0.0.1:$WorkerPort/actuator/health" -TimeoutSec 3 | Out-Null
        return $true
    } catch { return $false }
}

function Cmd-Check {
    Log "Checking prerequisites"
    Need-Cmd java
    Need-Cmd curl
    Need-Cmd psql
    if (-not (Get-Command docker -ErrorAction SilentlyContinue) -and -not (Get-Command podman -ErrorAction SilentlyContinue)) {
        Die "Need Docker Desktop or Podman to run Redis"
    }
    if (-not (Test-Path ".\gradlew.bat")) { Die "gradlew.bat missing" }
    Log "OK"
}

function Cmd-Env {
    Log "Ensuring envVariables_docker_local"
    if (-not (Test-Path "envVariables_docker_local")) {
        if (-not (Test-Path "envVariables_docker_local.example")) {
            Die "Missing envVariables_docker_local.example"
        }
        Copy-Item "envVariables_docker_local.example" "envVariables_docker_local"
        Log "Created envVariables_docker_local from example"
    }
    New-Item -ItemType Directory -Force -Path "logs" | Out-Null
    New-Item -ItemType Directory -Force -Path "frontend\build" | Out-Null
    if (-not (Test-Path "frontend\build\index.html")) {
        Set-Content -Path "frontend\build\index.html" -Value "<html></html>"
    }
}

function Cmd-Postgres {
    Log "Postgres role + database"
    $env:PGPASSWORD = $DbPassword
    $adminOk = $false
    foreach ($admin in @("postgres", $env:USERNAME)) {
        try {
            & psql -h 127.0.0.1 -U $admin -d postgres -v ON_ERROR_STOP=1 -c "SELECT 1" 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) {
                $adminUser = $admin
                $adminOk = $true
                break
            }
        } catch {}
    }
    if (-not $adminOk) {
        Die "Could not connect to Postgres as admin. Start PostgreSQL and ensure psql works."
    }
    $sql = @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$DbUser') THEN
    CREATE ROLE $DbUser LOGIN PASSWORD '$DbPassword' CREATEDB;
  ELSE
    ALTER ROLE $DbUser WITH LOGIN PASSWORD '$DbPassword';
  END IF;
END
`$`$;
SELECT 'CREATE DATABASE $DbName OWNER $DbUser'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$DbName')\gexec
GRANT ALL PRIVILEGES ON DATABASE $DbName TO $DbUser;
"@
    $sql | & psql -h 127.0.0.1 -U $adminUser -d postgres -v ON_ERROR_STOP=1
    $env:PGPASSWORD = $DbPassword
    & psql -h 127.0.0.1 -U $DbUser -d $DbName -v ON_ERROR_STOP=1 -c "GRANT ALL ON SCHEMA public TO $DbUser; ALTER SCHEMA public OWNER TO $DbUser;"
    Log "Ready: jdbc:postgresql://127.0.0.1:5432/$DbName"
}

function Cmd-Redis {
    Log "Starting Redis"
    if (Get-Command docker -ErrorAction SilentlyContinue) {
        & docker compose up -d redis
    } elseif (Get-Command podman -ErrorAction SilentlyContinue) {
        & podman compose up -d redis
    } else {
        Die "No docker/podman"
    }
    for ($i = 0; $i -lt 30; $i++) {
        if (Test-Port 6379) { Log "Redis up"; return }
        Start-Sleep -Seconds 1
    }
    Die "Redis did not become ready on 127.0.0.1:6379"
}

function Cmd-Hosts {
    $hostsFile = "$env:SystemRoot\System32\drivers\etc\hosts"
    $line = "127.0.0.1 $HostAlias"
    Log "Hosts entry: $line"
    $content = Get-Content $hostsFile -ErrorAction Stop
    if ($content | Where-Object { $_ -match "(^|\s)$([regex]::Escape($HostAlias))(\s|$)" }) {
        Log "Already present in $hostsFile"
        return
    }
    try {
        Add-Content -Path $hostsFile -Value $line -ErrorAction Stop
        Log "Added $HostAlias"
    } catch {
        Die "Cannot write hosts file (run PowerShell as Administrator). Add manually: $line"
    }
}

function Cmd-Start {
    Cmd-Env
    if (Api-Healthy) {
        Log "API already healthy on :$ApiPort"
    } else {
        Log "Starting API → logs\bootrun-api.log"
        $api = Start-Process -FilePath ".\gradlew.bat" `
            -ArgumentList @("bootRun", "-Penv=dl", "-x", "npmInstall", "-x", "npmBuild", "--no-daemon") `
            -RedirectStandardOutput "logs\bootrun-api.log" `
            -RedirectStandardError "logs\bootrun-api.err.log" `
            -PassThru -WindowStyle Hidden
        Set-Content -Path "logs\bootrun-api.pid" -Value $api.Id
    }
    if (Worker-Healthy) {
        Log "Worker already healthy on :$WorkerPort"
    } else {
        Log "Starting worker → logs\bootrun-worker.log"
        $worker = Start-Process -FilePath ".\gradlew.bat" `
            -ArgumentList @("bootRunWorker", "-Penv=dl", "--no-daemon") `
            -RedirectStandardOutput "logs\bootrun-worker.log" `
            -RedirectStandardError "logs\bootrun-worker.err.log" `
            -PassThru -WindowStyle Hidden
        Set-Content -Path "logs\bootrun-worker.pid" -Value $worker.Id
    }
    Log "Waiting for API health..."
    for ($i = 0; $i -lt 90; $i++) {
        if (Api-Healthy) {
            Log "API ready: $BaseUrl"
            return
        }
        Start-Sleep -Seconds 2
    }
    Die "API failed to become healthy. See logs\bootrun-api.log"
}

function Cmd-Stop {
    Log "Stopping local JVMs"
    foreach ($name in @("bootrun-api.pid", "bootrun-worker.pid")) {
        $path = "logs\$name"
        if (Test-Path $path) {
            $procId = Get-Content $path
            try { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue } catch {}
            Remove-Item $path -Force -ErrorAction SilentlyContinue
        }
    }
    Log "Stopped"
}

function Signin-Ok {
    try {
        $body = @{ emailAddress = $AccountEmail; password = $AccountPassword } | ConvertTo-Json
        Invoke-RestMethod -Method Post -Uri "$BaseUrl/accounts/signin" `
            -Headers @{ Host = "${HostAlias}:$ApiPort" } `
            -ContentType "application/json" -Body $body | Out-Null
        return $true
    } catch { return $false }
}

function Print-Creds {
    Write-Host @"

────────────────────────────────────────
PlantPulse local is ready

  API:      $BaseUrl
  Console:  http://${HostAlias}:$ApiPort
  Swagger:  $BaseUrl/swagger-ui.html
  Host:     $HostAlias → 127.0.0.1
  Email:    $AccountEmail
  Password: $AccountPassword
  Domain:   $AccountDomain

  Demo seed: owner@acmeplant.test / P@ssw0rd123
────────────────────────────────────────
"@
}

function Cmd-Signup {
    if (-not (Api-Healthy)) { Die "API not up; run: make.bat start" }
    if (Signin-Ok) {
        Log "Account already active: $AccountEmail @ $HostAlias"
        Print-Creds
        return
    }
    Log "Signing up $AccountEmail"
    $signupBody = @{
        companyName   = $AccountCompany
        emailAddress  = $AccountEmail
        industryType  = "WaterUtilities"
        firstName     = $AccountFirst
        lastName      = $AccountLast
        productCode   = "PLANTPULSE"
        region        = $Region
        bundleType    = $BundleType
    } | ConvertTo-Json
    $resp = Invoke-RestMethod -Method Post -Uri "$BaseUrl/accounts/signup" `
        -ContentType "application/json" -Body $signupBody
    $script:AccountDomain = $resp.domain
    $script:HostAlias = "$AccountDomain.localhost"
    Log "Domain=$AccountDomain"
    Cmd-Hosts

    $env:PGPASSWORD = $DbPassword
    $token = (& psql -h 127.0.0.1 -U $DbUser -d $DbName -tAc `
        "SELECT token FROM activation_tokens WHERE email = '$AccountEmail' AND used = false ORDER BY created_at DESC LIMIT 1;").Trim()
    if (-not $token) { Die "No unused activation token for $AccountEmail" }

    Log "Activating account"
    $activateBody = @{
        emailAddress   = $AccountEmail
        firstName      = $AccountFirst
        lastName       = $AccountLast
        phoneNumber    = "+1-555-0100"
        password       = $AccountPassword
        retypePassword = $AccountPassword
    } | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri "$BaseUrl/accounts/activate?token=$token" `
        -Headers @{ Host = "${HostAlias}:$ApiPort" } `
        -ContentType "application/json" -Body $activateBody | Out-Null

    if (-not (Signin-Ok)) { Die "Signin failed after activate" }
    Print-Creds
}

function Cmd-Frontend {
    Need-Cmd npm
    Log "Installing frontend deps + starting Vite"
    Push-Location frontend
    try {
        npm install --no-fund --no-audit
        npm run dev -- --host 127.0.0.1 --port 5173
    } finally {
        Pop-Location
    }
}

function Cmd-Status {
    if (Api-Healthy) { "API: up" } else { "API: down" }
    if (Worker-Healthy) { "Worker: up" } else { "Worker: down" }
    if (Test-Port 6379) { "Redis: up" } else { "Redis: down" }
    if (Test-Port 5432) { "Postgres: up" } else { "Postgres: down" }
}

function Cmd-Setup {
    Cmd-Check
    Cmd-Env
    Cmd-Postgres
    Cmd-Redis
    Cmd-Hosts
    Cmd-Start
    Cmd-Signup
}

function Show-Help {
    Write-Host @"
Usage: .\scripts\local-setup.ps1 <command>
       make.bat setup

Commands: setup check env postgres redis hosts start stop signup frontend status

Env overrides: ACCOUNT_DOMAIN ACCOUNT_EMAIL ACCOUNT_PASSWORD ACCOUNT_COMPANY
Hosts edit requires Administrator PowerShell on Windows.
"@
}

switch ($Command) {
    "setup" { Cmd-Setup }
    "check" { Cmd-Check }
    "env" { Cmd-Env }
    "postgres" { Cmd-Postgres }
    "redis" { Cmd-Redis }
    "hosts" { Cmd-Hosts }
    "start" { Cmd-Start }
    "stop" { Cmd-Stop }
    "signup" { Cmd-Signup }
    "frontend" { Cmd-Frontend }
    "status" { Cmd-Status }
    default { Show-Help }
}

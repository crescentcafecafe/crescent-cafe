<#
  Crescent Cafe v6.1 - start everything and keep the settings in step.

  Starts the backend (port 8000) and the website (port 3000), optionally with Cloudflare tunnels, and writes
  the URLs, CORS origins and Google client ID into the backend .env, the website .env.local and the Android gradle.properties.

  Run it from this folder:
    powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1                    PC only (localhost)
    powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -Tunnel            PC + phone/browser testing (random links, change every run)
    powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -GoogleClientId 123-abc.apps.googleusercontent.com
    powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -NamedTunnel crescent -FrontendUrl https://app.example.com -BackendUrl https://api.example.com
    powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -FrontendUrl https://app.example.com -BackendUrl https://api.example.com   (links you host yourself)
#>
[CmdletBinding()]
param(
    [switch]$Tunnel,
    [string]$NamedTunnel = "",
    [string]$FrontendUrl = "",
    [string]$BackendUrl = "",
    [string]$GoogleClientId = "",
    [switch]$NewVenv
)
$ErrorActionPreference = "Stop"

$Root    = $PSScriptRoot
$Back    = Join-Path $Root "CRESCENT-CAFE-BACKEND"
$Front   = Join-Path $Root "CRESCENT-CAFE-UNIFIED-FRONTEND"
$Android = Join-Path $Root "CRESCENT-CAFE-ANDROID"
$OldPy   = "C:\Crescent\CRESCENT-CAFE-BACKEND\.venv\Scripts\python.exe"   # your earlier working Python environment (if it exists)

function Say($m)  { Write-Host "[crescent] $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "[OK]   $m" -ForegroundColor Green }
function Warn($m) { Write-Host "[WARN] $m" -ForegroundColor Yellow }

function Invoke-Native([scriptblock]$Command) {
    # Python/pip/npm print progress to stderr; that must not abort the script.
    $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    try { & $Command } finally { $ErrorActionPreference = $prev }
}
function Get-EnvKey([string]$File, [string]$Key) {
    if (-not (Test-Path $File)) { return "" }
    $line = Get-Content $File | Where-Object { $_ -match "^\s*$Key\s*=" } | Select-Object -Last 1
    if (-not $line) { return "" }
    $v = ($line -split "=", 2)[1]
    $v = $v -replace "\s+#.*$", ""
    return $v.Trim().Trim('"').Trim("'")
}
function Set-EnvKey([string]$File, [string]$Key, [string]$Value) {
    $lines = @(); if (Test-Path $File) { $lines = @(Get-Content $File) }
    $found = $false
    $out = @(foreach ($l in $lines) { if ($l -match "^\s*$Key\s*=") { $found = $true; "$Key=$Value" } else { $l } })
    if (-not $found) { $out = $out + "$Key=$Value" }
    [IO.File]::WriteAllText($File, (($out -join "`r`n") + "`r`n"), (New-Object System.Text.UTF8Encoding($false)))
}
function Find-First([string[]]$Paths) { foreach ($p in $Paths) { if ($p -and (Test-Path $p)) { return $p } }; return $null }
function Clean-Url([string]$u, [string]$what) {
    $u = $u.Trim().TrimEnd('/')
    if ($u -and $u -notmatch '^https://[A-Za-z0-9.-]+(:\d+)?$') { throw "$what must look like https://name.example.com (https, no path, no trailing slash). Got: $u" }
    return $u
}
function Start-QuickTunnel([int]$Port, [string]$Name) {
    $log = Join-Path $env:TEMP "crescent-cf-$Name.log"
    Remove-Item $log -ErrorAction SilentlyContinue
    Start-Process cloudflared -ArgumentList "tunnel", "--url", "http://localhost:$Port" -RedirectStandardError $log -WindowStyle Minimized | Out-Null
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Seconds 1
        $txt = ""
        try {
            $fs = [IO.File]::Open($log, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
            $sr = New-Object IO.StreamReader($fs); $txt = $sr.ReadToEnd(); $sr.Close()
        } catch { }
        foreach ($m in [regex]::Matches($txt, 'https://[a-z0-9-]+\.trycloudflare\.com')) {
            if ($m.Value -notmatch '^https://api\.') { return $m.Value }
        }
    }
    throw "Could not get the $Name tunnel link. Look at $log"
}

# ---------------------------------------------------------------- 0. sanity
if (-not (Test-Path $Back) -or -not (Test-Path $Front)) { throw "Run this script from the folder that contains CRESCENT-CAFE-BACKEND and CRESCENT-CAFE-UNIFIED-FRONTEND." }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js not found. Run: winget install OpenJS.NodeJS.LTS   then open a NEW PowerShell window." }
foreach ($p in 8000, 3000) {
    if (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $p is already in use. Close the old backend/website windows (Ctrl+C), run STOP-SERVERS.ps1, and check 'docker ps' for an old crescent container."
    }
}
if (($Tunnel -or $NamedTunnel) -and -not (Get-Command cloudflared -ErrorAction SilentlyContinue)) { throw "cloudflared not found. Run: winget install Cloudflare.cloudflared   then open a NEW PowerShell window." }
if ($NamedTunnel -and (-not $FrontendUrl -or -not $BackendUrl)) { throw "-NamedTunnel needs -FrontendUrl and -BackendUrl (the two https names you routed to the tunnel)." }

# ---------------------------------------------------------------- 1. settings files (copied from your earlier versions the first time)
if (-not (Test-Path "$Back\.env")) {
    $src = Find-First @("C:\Crescent\v6\CRESCENT-CAFE-BACKEND\.env", "C:\Crescent\v4\CRESCENT-CAFE-BACKEND\.env", "C:\Crescent\CRESCENT-CAFE-BACKEND\.env")
    if ($src) { Copy-Item $src "$Back\.env"; Ok "Copied your backend .env from $src" }
    else {
        Copy-Item "$Back\.env.example" "$Back\.env"
        Start-Process notepad "$Back\.env"
        throw "No earlier .env found. I created $Back\.env and opened it: fill DATABASE_URL (Supabase), JWT_SECRET, ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD, save, then run this script again."
    }
}
if (-not (Test-Path "$Front\.env.local")) {
    $src = Find-First @("C:\Crescent\v6\CRESCENT-CAFE-UNIFIED-FRONTEND\.env.local", "C:\Crescent\v4\CRESCENT-CAFE-UNIFIED-FRONTEND\.env.local", "C:\Crescent\CRESCENT-CAFE-UNIFIED\.env.local")
    if ($src) { Copy-Item $src "$Front\.env.local"; Ok "Copied your website .env.local from $src" }
    else { Copy-Item "$Front\.env.example" "$Front\.env.local" }
}

# ---------------------------------------------------------------- 2. Python environment
$VenvPy = Join-Path $Back ".venv\Scripts\python.exe"
if (-not $NewVenv -and -not (Test-Path $VenvPy) -and (Test-Path $OldPy)) { $Py = $OldPy; Say "Using your existing working Python environment: $OldPy" }
elseif (Test-Path $VenvPy) { $Py = $VenvPy }
else {
    Say "Creating a Python environment (a few minutes)..."
    $sys = "python"; if (Get-Command py -ErrorAction SilentlyContinue) { $sys = "py" }
    Set-Location $Back
    Invoke-Native { & $sys -m venv .venv }
    $Py = $VenvPy
    Invoke-Native { & $Py -m pip install --upgrade pip -q }
    Invoke-Native { & $Py -m pip install -r "$Back\requirements.txt" -q }
}
Invoke-Native { & $Py -c "import fastapi, sqlalchemy, asyncpg, uvicorn, tzdata" 2>$null }
if ($LASTEXITCODE -ne 0) {
    Say "Installing missing backend packages..."
    Invoke-Native { & $Py -m pip install -r "$Back\requirements.txt" -q }
    Invoke-Native { & $Py -c "import fastapi, sqlalchemy, asyncpg, uvicorn, tzdata" }
    if ($LASTEXITCODE -ne 0) { throw "The backend packages cannot be loaded. If the message above says 'Application Control policy has blocked this file', run:  $Py -m pip install `"sqlalchemy[asyncio]<2.1`"  and try again." }
}
Ok "Python environment ready: $Py"

# ---------------------------------------------------------------- 3. website packages
if (-not (Test-Path "$Front\node_modules")) { Say "npm install (a few minutes the first time)..."; Set-Location $Front; Invoke-Native { npm install --no-audit --no-fund } }

# ---------------------------------------------------------------- 4. which URLs?
$FrontendUrl = Clean-Url $FrontendUrl "-FrontendUrl"
$BackendUrl  = Clean-Url $BackendUrl  "-BackendUrl"
$stable = $false
if ($Tunnel -and -not $NamedTunnel) {
    Say "Starting Cloudflare quick tunnels..."
    $BackendUrl  = Start-QuickTunnel 8000 "backend"
    $FrontendUrl = Start-QuickTunnel 3000 "website"
}
elseif ($NamedTunnel) {
    Say "Starting Cloudflare tunnel '$NamedTunnel'..."
    Start-Process cloudflared -ArgumentList "tunnel", "run", $NamedTunnel -WindowStyle Minimized | Out-Null
    $stable = $true
}
elseif ($FrontendUrl -and $BackendUrl) { $stable = $true }
elseif ($FrontendUrl -or $BackendUrl) { throw "Give both -FrontendUrl and -BackendUrl, or neither." }
else { $BackendUrl = "http://localhost:8000"; $FrontendUrl = "http://localhost:3000" }
Ok "Website : $FrontendUrl"
Ok "Backend : $BackendUrl"

# ---------------------------------------------------------------- 5. Google client ID (the WEB client; the same ID is used by the website, the backend and the APK)
$validId = '^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$'
$known = @((Get-EnvKey "$Back\.env" "GOOGLE_CLIENT_IDS") -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if (-not $GoogleClientId -and $known.Count -gt 0) { $GoogleClientId = $known[0] }
if (-not $GoogleClientId) { $GoogleClientId = (Read-Host "Paste your Google WEB client ID (ends with .apps.googleusercontent.com) or press Enter to skip Google sign-in").Trim() }
if ($GoogleClientId -and $GoogleClientId -notmatch $validId) { Warn "'$GoogleClientId' does not look like a Google client ID, so Google sign-in is skipped."; $GoogleClientId = "" }

# ---------------------------------------------------------------- 6. write the settings
$origins = @("http://localhost:3000", "http://127.0.0.1:3000")
if ($FrontendUrl -and $origins -notcontains $FrontendUrl) { $origins = $origins + $FrontendUrl }
Set-EnvKey "$Back\.env" "PUBLIC_BASE_URL"       $BackendUrl
Set-EnvKey "$Back\.env" "QR_SITE_URL"           $FrontendUrl
Set-EnvKey "$Back\.env" "CORS_ORIGINS"          ($origins -join ",")
Set-EnvKey "$Back\.env" "CASHFREE_RETURN_URL"   "$FrontendUrl/payments/cashfree-return"
Set-EnvKey "$Front\.env.local" "NEXT_PUBLIC_API_URL" $BackendUrl
if ($GoogleClientId) {
    $ids = @($GoogleClientId) + @($known | Where-Object { $_ -ne $GoogleClientId })
    Set-EnvKey "$Back\.env" "GOOGLE_CLIENT_IDS" ($ids -join ",")
    Set-EnvKey "$Front\.env.local" "NEXT_PUBLIC_GOOGLE_CLIENT_ID" $GoogleClientId
}
if (Test-Path "$Android\gradle.properties") {
    if ($FrontendUrl -like "https://*" -and $BackendUrl -like "https://*") {
        Set-EnvKey "$Android\gradle.properties" "CC_FRONTEND_URL" $FrontendUrl
        Set-EnvKey "$Android\gradle.properties" "CC_API_URL"      $BackendUrl
        if (-not $stable) { Warn "These tunnel links are TEMPORARY. An APK built with them stops working when the tunnel restarts. Use -NamedTunnel / a deployed URL for a real APK." }
    } else { Warn "Android gradle.properties not changed: the APK needs https URLs (use -Tunnel or a real domain)." }
    if ($GoogleClientId) { Set-EnvKey "$Android\gradle.properties" "CC_GOOGLE_WEB_CLIENT_ID" $GoogleClientId }
}
Ok "Settings written (backend .env, website .env.local, Android gradle.properties)"

# ---------------------------------------------------------------- 7. database migrations (safe to repeat)
Set-Location $Back
Invoke-Native { & $Py -m alembic upgrade head }
if ($LASTEXITCODE -ne 0) { throw "Database migration failed. Check DATABASE_URL in $Back\.env (Supabase Session pooler, port 5432)." }

# ---------------------------------------------------------------- 8. start the servers
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='Crescent BACKEND'; Set-Location '$Back'; & '$Py' -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
Say "Waiting for the backend..."
$up = $false
for ($i = 0; $i -lt 60 -and -not $up; $i++) {
    Start-Sleep -Seconds 1
    try { $r = Invoke-WebRequest "http://localhost:8000/health" -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { $up = $true } } catch { }
}
if ($up) { Ok "Backend is running" } else { Warn "The backend did not answer yet. Look at the 'Crescent BACKEND' window for the error." }
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='Crescent WEBSITE'; Set-Location '$Front'; npm run dev"

# ---------------------------------------------------------------- 9. what to do next
Write-Host ""
Write-Host "================ READY ================" -ForegroundColor Yellow
Write-Host "  Open on PC / phone : $FrontendUrl" -ForegroundColor Yellow
Write-Host "  Backend            : $BackendUrl"
Write-Host "  API docs           : $BackendUrl/docs"
Write-Host "======================================="
Write-Host "Give the website about 20 seconds to compile the first time, then press Ctrl+Shift+R."
Write-Host ""
Write-Host "Keep these in step with the links above:" -ForegroundColor Cyan
Write-Host "  Razorpay (Test mode) > Webhooks   : $BackendUrl/api/v1/webhooks/razorpay"
if ($GoogleClientId) {
    Write-Host "  Google Cloud > your WEB client > Authorized JavaScript origins : $FrontendUrl   (and http://localhost:3000)"
    Write-Host "  Google client ID in use           : $GoogleClientId"
} else { Write-Host "  Google sign-in is OFF (no client ID). Run again with -GoogleClientId <id>." }
Write-Host "  Android APK: open CRESCENT-CAFE-ANDROID in Android Studio and build (see GOOGLE-SETUP.md)."
Set-Location $Root

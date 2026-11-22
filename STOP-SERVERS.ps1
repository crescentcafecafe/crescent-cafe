# Stops the Crescent backend (port 8000), website (port 3000) and Cloudflare tunnels started by START-SERVERS.ps1.
# Only python / node / cloudflared processes are stopped (never Docker or WSL).
$ErrorActionPreference = "Continue"
foreach ($port in 8000, 3000) {
    $pids = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($id in $pids) {
        $p = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($p -and @("python", "pythonw", "node") -contains $p.ProcessName.ToLower()) { Stop-Process -Id $id -Force; Write-Host "Stopped $($p.ProcessName) (port $port)" -ForegroundColor Green }
        elseif ($p) { Write-Host "Port $port is held by '$($p.ProcessName)'. Not stopped. If it is Docker run: docker ps ; docker stop <name>" -ForegroundColor Yellow }
    }
}
Get-Process cloudflared -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.Id -Force; Write-Host "Stopped cloudflared" -ForegroundColor Green }
Write-Host "Done."

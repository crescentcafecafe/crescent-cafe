# Builds the customer, admin and rider apps and copies them to .\dist
#   powershell -ExecutionPolicy Bypass -File .\build-all-apks.ps1            debug APKs
#   powershell -ExecutionPolicy Bypass -File .\build-all-apks.ps1 release    release APKs + AABs (needs keystore.properties)
param([string]$Mode = "debug")
$ErrorActionPreference = "Stop"; Set-Location $PSScriptRoot
$gw = if (Test-Path ".\gradlew.bat") { ".\gradlew.bat" } else { "gradle" }
if (Test-Path dist) { Remove-Item dist -Recurse -Force }; New-Item -ItemType Directory dist | Out-Null
if ($Mode -eq "release") { & $gw assembleRelease bundleRelease } else { & $gw assembleDebug }
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed" }
foreach ($app in "customer", "admin", "rider") {
  Get-ChildItem app\build\outputs -Recurse -Include *.apk, *.aab | Where-Object { $_.FullName -match "\\$app" -or $_.Name -match $app } |
    ForEach-Object { Copy-Item $_.FullName ("dist\crescent-$app-$Mode-" + $_.Name) }
}
Get-ChildItem dist

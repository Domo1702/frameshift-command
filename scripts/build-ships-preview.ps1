$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$shipsConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.ships-preview.conf.json" -Raw | ConvertFrom-Json
$previousShipsVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = $shipsConfig.version
    npm exec tauri -- build --features preview --config src-tauri/tauri.ships-preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'Ships preview build failed' }
} finally {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previousShipsVersion
}

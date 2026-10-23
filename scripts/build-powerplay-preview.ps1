$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$powerplayConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.powerplay-preview.conf.json" -Raw | ConvertFrom-Json
$previousPowerplayVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = $powerplayConfig.version
    npm exec tauri -- build --features preview --config src-tauri/tauri.powerplay-preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'Powerplay preview build failed' }
} finally {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previousPowerplayVersion
}

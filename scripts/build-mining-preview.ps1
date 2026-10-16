$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$miningConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.mining-preview.conf.json" -Raw | ConvertFrom-Json
$previousMiningVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = $miningConfig.version
    npm exec tauri -- build --features preview --config src-tauri/tauri.mining-preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'Mining preview build failed' }
} finally {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previousMiningVersion
}

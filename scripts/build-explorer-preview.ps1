$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$explorerConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.explorer-preview.conf.json" -Raw | ConvertFrom-Json
$previousExplorerVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = $explorerConfig.version
    npm exec tauri -- build --features preview --config src-tauri/tauri.explorer-preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'Explorer preview build failed' }
} finally {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previousExplorerVersion
}

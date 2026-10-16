$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$systemConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.system-preview.conf.json" -Raw | ConvertFrom-Json
$previousSystemVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = $systemConfig.version
    npm exec tauri -- build --features preview --config src-tauri/tauri.system-preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'System Search preview build failed' }
} finally {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previousSystemVersion
}

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$tradingConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.trading-preview.conf.json" -Raw | ConvertFrom-Json
$previousTradingVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
  $env:FRAMESHIFT_PREVIEW_VERSION = $tradingConfig.version
  npm exec tauri -- build --features preview --config src-tauri/tauri.trading-preview.conf.json --ci
  if ($LASTEXITCODE -ne 0) { throw 'Trading preview build failed' }
} finally {
  $env:FRAMESHIFT_PREVIEW_VERSION = $previousTradingVersion
}

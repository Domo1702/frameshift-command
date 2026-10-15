$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
$consoleConfig = Get-Content -LiteralPath "$PSScriptRoot/../src-tauri/tauri.console-preview.conf.json" -Raw | ConvertFrom-Json
$previousPreviewVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
  $env:FRAMESHIFT_PREVIEW_VERSION = $consoleConfig.version
  npm exec tauri -- build --features preview --config src-tauri/tauri.console-preview.conf.json --ci
  if ($LASTEXITCODE -ne 0) { throw 'Console preview build failed' }
} finally {
  $env:FRAMESHIFT_PREVIEW_VERSION = $previousPreviewVersion
}

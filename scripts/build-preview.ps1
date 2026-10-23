$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/rust-env.ps1"
Set-Location (Split-Path -Parent $PSScriptRoot)
$previewConfig = Get-Content -LiteralPath 'src-tauri/tauri.preview.conf.json' -Raw | ConvertFrom-Json
$previousPreviewVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previewConfig.version
    npm exec tauri -- build --features preview --config src-tauri/tauri.preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'Combined preview build failed' }
    $previewOutput = '.tools/preview/delivery'
    New-Item -ItemType Directory -Force -Path $previewOutput | Out-Null
    Copy-Item -LiteralPath 'src-tauri/target/release/frameshift-command.exe' -Destination '.tools/preview/FrameShift-Command-Preview.exe'
    $installerName = "$($previewConfig.productName)_$($previewConfig.version)_x64-setup.exe"
    Copy-Item -LiteralPath "src-tauri/target/release/bundle/nsis/$installerName" -Destination $previewOutput
} finally {
    $env:FRAMESHIFT_PREVIEW_VERSION = $previousPreviewVersion
}

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\rust-env.ps1"
Set-Location (Split-Path -Parent $PSScriptRoot)
# Preview has no updater artifacts or signing-key dependency. Do not load production keys.
npm run desktop:preview
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$previewOutput = Join-Path (Get-Location) '.tools\engineering-build'
New-Item -ItemType Directory -Force -Path $previewOutput | Out-Null
Copy-Item -LiteralPath 'src-tauri\target\release\frameshift-command.exe' -Destination (Join-Path $previewOutput 'FrameShift-Command-Engineering-Preview.exe')
Get-ChildItem -LiteralPath 'src-tauri\target\release\bundle\nsis' -Filter '*0.3.0-preview.2*setup.exe' | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $previewOutput
}

# Compatibility entry point: every feature now builds the shared Preview channel.
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot/build-preview.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

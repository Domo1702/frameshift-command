. "$PSScriptRoot\rust-env.ps1"
Set-Location (Split-Path -Parent $PSScriptRoot)
npm run desktop:build
exit $LASTEXITCODE

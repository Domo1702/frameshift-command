$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$env:CARGO_HOME = Join-Path $projectRoot '.tools\cargo'
$toolchain = 'F:\AI Tools\Creator\.tools\rustup\toolchains\stable-x86_64-pc-windows-msvc\bin'
if (Test-Path -LiteralPath $toolchain) { $env:PATH = "$toolchain;$env:PATH" }
$vswhere = 'C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe'
if (Test-Path -LiteralPath $vswhere) {
    $vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if ($vsPath) {
        $devScript = Join-Path $vsPath 'Common7\Tools\VsDevCmd.bat'
        $environmentLines = & cmd.exe /s /c "`"$devScript`" -no_logo -arch=x64 -host_arch=x64 && set"
        foreach ($line in $environmentLines) { if ($line -match '^([^=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }
    }
}
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Install Rust MSVC and Microsoft Desktop development with C++ build tools. See README.' }

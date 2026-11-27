$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path -LiteralPath $env:FRAMESHIFT_SMOKE_BINARY).Path
$processName = [IO.Path]::GetFileNameWithoutExtension($binary)
$instances = @(Get-Process -Name $processName -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $binary })
if ($instances.Count -ne 1) { throw 'Expected one isolated test instance' }

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class SmokeWindows {
    delegate bool Visitor(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visitor visitor, IntPtr data);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int limit);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    public static IntPtr Find(uint pid, string title) {
        IntPtr match = IntPtr.Zero;
        EnumWindows((window, data) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != pid) return true;
            var text = new StringBuilder(300);
            GetWindowText(window, text, text.Capacity);
            if (text.ToString().EndsWith(title, StringComparison.Ordinal)) {
                match = window;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return match;
    }
}
'@
$process = $instances[0]
$window = [SmokeWindows]::Find([uint32]$process.Id, $env:FRAMESHIFT_SMOKE_TITLE)
if ($window -eq [IntPtr]::Zero) { throw 'Test window was not found' }
if (![SmokeWindows]::PostMessage($window, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)) {
    throw 'Could not send the native close message'
}
if ($env:FRAMESHIFT_SMOKE_MODE -eq 'exit') {
    if (!$process.WaitForExit(7000)) { throw 'Main window closed without exiting the process' }
} else {
    if ($process.WaitForExit(300)) { throw 'An overlay close unexpectedly exited the process' }
}

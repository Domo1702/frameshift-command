param(
    [Parameter(Mandatory=$true)][string]$Executable,
    [int]$Width = 0,
    [int]$Height = 0,
    [string]$Screenshot = '',
    [string]$Title = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PreviewWindow {
    private delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr param);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr param);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder text, int max);
    public static IntPtr Find(uint processId, string title) {
        IntPtr found=IntPtr.Zero;
        EnumWindows((hwnd,param)=>{uint owner;GetWindowThreadProcessId(hwnd,out owner);if(owner!=processId)return true;var text=new System.Text.StringBuilder(512);GetWindowText(hwnd,text,512);if(text.ToString()!=title)return true;found=hwnd;return false;},IntPtr.Zero);
        return found;
    }
    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
}
'@
[PreviewWindow]::SetProcessDPIAware() | Out-Null
$resolvedExecutable = (Resolve-Path -LiteralPath $Executable).Path
$previewProcess = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.Path -eq $resolvedExecutable } | Select-Object -First 1
if (-not $previewProcess) { throw 'The specified preview window is not running' }
$handle = $previewProcess.MainWindowHandle
if ($Title) { $handle = [PreviewWindow]::Find([uint32]$previewProcess.Id,$Title); if ($handle -eq [IntPtr]::Zero) { throw 'The requested window title does not belong to the specified preview process' } }
if ($Width -gt 0 -and $Height -gt 0) {
    if (-not [PreviewWindow]::SetWindowPos($handle, [IntPtr]::Zero, 0, 0, $Width, $Height, 0x14)) { throw 'Could not resize preview window' }
}
$outer = New-Object PreviewWindow+Rect
$client = New-Object PreviewWindow+Rect
[PreviewWindow]::GetWindowRect($handle, [ref]$outer) | Out-Null
[PreviewWindow]::GetClientRect($handle, [ref]$client) | Out-Null
if ($Screenshot) {
    Add-Type -AssemblyName System.Drawing
    $bitmap = [System.Drawing.Bitmap]::new(($outer.Right-$outer.Left), ($outer.Bottom-$outer.Top))
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $dc = $graphics.GetHdc()
    try {
        if (-not [PreviewWindow]::PrintWindow($handle,$dc,2)) { throw 'Could not capture preview window' }
    } finally { $graphics.ReleaseHdc($dc); $graphics.Dispose() }
    try { $bitmap.Save($Screenshot,[System.Drawing.Imaging.ImageFormat]::Png) } finally { $bitmap.Dispose() }
}
@{ outer = @{ width = $outer.Right-$outer.Left; height = $outer.Bottom-$outer.Top; x = $outer.Left; y = $outer.Top }; client = @{ width = $client.Right-$client.Left; height = $client.Bottom-$client.Top } } | ConvertTo-Json -Compress

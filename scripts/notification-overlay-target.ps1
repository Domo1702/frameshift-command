param([Parameter(Mandatory=$true)][string]$Output, [Parameter(Mandatory=$true)][string]$Executable)
$resolvedPreviewExecutable = (Resolve-Path -LiteralPath $Executable).Path
$previewProcessName = [IO.Path]::GetFileNameWithoutExtension($resolvedPreviewExecutable)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;using System.Runtime.InteropServices;
public static class OverlayQA {
 [DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool attach);
 [DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")]public static extern bool BringWindowToTop(IntPtr h);
 public static bool FocusSynthetic(IntPtr h){uint ignored;var a=GetCurrentThreadId();var b=GetWindowThreadProcessId(GetForegroundWindow(),out ignored);bool attached=a!=b&&AttachThreadInput(a,b,true);try{ShowWindow(h,9);BringWindowToTop(h);return SetForegroundWindow(h);}finally{if(attached)AttachThreadInput(a,b,false);}}
 public delegate void WinEvent(IntPtr hook,uint evt,IntPtr hwnd,int obj,int child,uint tid,uint time);
 [DllImport("user32.dll")]public static extern IntPtr SetWinEventHook(uint a,uint b,IntPtr module,WinEvent callback,uint process,uint thread,uint flags);
 [DllImport("user32.dll")]public static extern bool UnhookWinEvent(IntPtr hook);
 static WinEvent observer;static IntPtr hook;static IntPtr tracked;
 public static IntPtr Tracked {get{return tracked;}}
 public static IntPtr MainWindow(){if(tracked==IntPtr.Zero)return FindWindow(null,"FrameShift Command v0.10.1 PREVIEW 2");uint pid;GetWindowThreadProcessId(tracked,out pid);IntPtr result=IntPtr.Zero;EnumWindows((w,p)=>{uint candidate;GetWindowThreadProcessId(w,out candidate);if(candidate==pid&&(GetWindowLong(w,-20)&0x08000000)==0){var text=new System.Text.StringBuilder(512);GetWindowText(w,text,512);if(text.ToString().StartsWith("FrameShift")){result=w;return false;}}return true;},IntPtr.Zero);return result;}
 public static long EventShown;public static long EventHidden;public static long EventVisibleMs;
 public static void Observe(){observer=(h,e,w,o,c,t,time)=>{if(o!=0||c!=0)return;var text=new System.Text.StringBuilder(512);GetWindowText(w,text,512);if(!text.ToString().EndsWith("Discovery Notification"))return;tracked=w;if(e==0x8002&&EventShown<=EventHidden){EventShown=time;}else if(e==0x8003&&EventShown>EventHidden){EventHidden=time;EventVisibleMs=unchecked((uint)(time-(uint)EventShown));}};hook=SetWinEventHook(0x8002,0x8003,IntPtr.Zero,observer,0,0,0);}
 public sealed class W {public long H;public string Title;public int Style;}
 public delegate bool EnumProc(IntPtr h,IntPtr p);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc f,IntPtr p);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,System.Text.StringBuilder text,int n);
 public static W[] Windows(int pid){var list=new System.Collections.Generic.List<W>();EnumWindows((h,p)=>{uint id;GetWindowThreadProcessId(h,out id);if(id==pid){var s=new System.Text.StringBuilder(512);GetWindowText(h,s,512);list.Add(new W{H=h.ToInt64(),Title=s.ToString(),Style=GetWindowLong(h,-20)});}return true;},IntPtr.Zero);return list.ToArray();}
 [StructLayout(LayoutKind.Sequential)]public struct R { public int L,T,Rt,B; }
 [StructLayout(LayoutKind.Sequential)]public struct P { public int X,Y; }
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr FindWindow(string c,string t);
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr dc,uint flags);
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);
 [DllImport("user32.dll")]public static extern bool GetClientRect(IntPtr h,out R r);
 [DllImport("user32.dll")]public static extern bool ClientToScreen(IntPtr h,ref P p);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);
}
'@
$form=New-Object Windows.Forms.Form
$form.Text='FrameShift Overlay QA Target'
$form.StartPosition='Manual'
$form.Location=New-Object Drawing.Point(280,180)
$form.Size=New-Object Drawing.Size(1000,700)
$form.BackColor=[Drawing.Color]::FromArgb(6,19,31)
$label=New-Object Windows.Forms.Label
$label.Text='SYNTHETIC GAME SURFACE — FrameShift notification verification'
$label.ForeColor=[Drawing.Color]::Cyan
$label.AutoSize=$true
$label.Location=New-Object Drawing.Point(40,300)
$form.Controls.Add($label)
$form.Add_Shown({[void][OverlayQA]::ShowWindow($form.Handle,1);$form.BringToFront();$form.Activate();[void][OverlayQA]::FocusSynthetic($form.Handle)})
$script:wasVisible=$false
$script:shownAt=0
$script:lastVisibleMs=0
$script:hiddenAt=0
$script:hideForeground=0
$timer=New-Object Windows.Forms.Timer
$timer.Interval=50
$timer.Add_Tick({
 $process=Get-Process -Name $previewProcessName -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $resolvedPreviewExecutable } | Sort-Object StartTime -Descending | Select-Object -First 1
 $exactMain=[OverlayQA]::FindWindow($null,'FrameShift Command v0.10.1 PREVIEW 2')
 $nativePreviewPid=[uint32]0
 if($exactMain -ne [IntPtr]::Zero){[void][OverlayQA]::GetWindowThreadProcessId($exactMain,[ref]$nativePreviewPid)}
 $ownWindows=if($nativePreviewPid -gt 0){[OverlayQA]::Windows($nativePreviewPid)}else{@()}
 $popup=$ownWindows|Where-Object {($_.Style -band 0x08000000) -ne 0 -and $_.Title -like '*Discovery Notification'}|Select-Object -First 1
 $normal=$ownWindows|Where-Object {($_.Style -band 0x08000000) -eq 0 -and $_.Title -like 'FrameShift*'}|Select-Object -First 1
 $overlay=[OverlayQA]::Tracked
 $main=[OverlayQA]::MainWindow()
 if(Test-Path -LiteralPath (Join-Path $Output 'minimize-main')){[void][OverlayQA]::ShowWindow($main,6);Remove-Item -LiteralPath (Join-Path $Output 'minimize-main')}
 foreach($command in @('focus-target','focus-main','minimize-target','restore-target','move-target')){
  $commandPath=Join-Path $Output $command
  if(Test-Path -LiteralPath $commandPath){
   switch($command){
    'focus-target' {[void][OverlayQA]::ShowWindow($form.Handle,9);$form.Activate();[void][OverlayQA]::FocusSynthetic($form.Handle)}
    'focus-main' {[void][OverlayQA]::ShowWindow($main,9);[void][OverlayQA]::FocusSynthetic($main)}
    'minimize-target' {[void][OverlayQA]::ShowWindow($form.Handle,6)}
    'restore-target' {[void][OverlayQA]::ShowWindow($form.Handle,9);$form.Activate();[void][OverlayQA]::FocusSynthetic($form.Handle)}
    'move-target' {$form.Location=New-Object Drawing.Point(120,80);$form.Size=New-Object Drawing.Size(850,600)}
   }
   Remove-Item -LiteralPath $commandPath
  }
 }
 $r=New-Object OverlayQA+R;$game=New-Object OverlayQA+R;$p=New-Object OverlayQA+P
 [void][OverlayQA]::GetWindowRect($overlay,[ref]$r)
 [void][OverlayQA]::GetClientRect($form.Handle,[ref]$game)
 [void][OverlayQA]::ClientToScreen($form.Handle,[ref]$p)
 $info=@{ownWindows=$ownWindows;mainMinimized=[OverlayQA]::IsIconic($main);targetMinimized=[OverlayQA]::IsIconic($form.Handle);visible=[OverlayQA]::IsWindowVisible($overlay);foreground=[OverlayQA]::GetForegroundWindow().ToInt64();target=$form.Handle.ToInt64();overlay=$overlay.ToInt64();style=[OverlayQA]::GetWindowLong($overlay,-20);bounds=@{x=$r.L;y=$r.T;width=$r.Rt-$r.L;height=$r.B-$r.T};game=@{x=$p.X;y=$p.Y;width=$game.Rt;height=$game.B}}
 $timeNow=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
 if($info.visible -and -not $script:wasVisible){$script:shownAt=$timeNow}
 if(-not $info.visible -and $script:wasVisible){$script:lastVisibleMs=$timeNow-$script:shownAt;$script:hiddenAt=$timeNow;$script:hideForeground=[OverlayQA]::GetForegroundWindow().ToInt64()}
 $script:wasVisible=$info.visible
 $info.hideForeground=$script:hideForeground;$info.eventVisibleMs=[OverlayQA]::EventVisibleMs;$info.eventShown=[OverlayQA]::EventShown;$info.eventHidden=[OverlayQA]::EventHidden;
 $info.observedAt=$timeNow;$info.shownAt=$script:shownAt;$info.lastVisibleMs=$script:lastVisibleMs;$info.hiddenAt=$script:hiddenAt
 $json=$info|ConvertTo-Json -Depth 4 -Compress
 [IO.File]::WriteAllText((Join-Path $Output 'os-state.json'),$json)
 Get-ChildItem -LiteralPath $Output -Filter '*.capture' | ForEach-Object {
  if($info.visible -and $r.Rt-$r.L -gt 0){
   $image=New-Object Drawing.Bitmap(($r.Rt-$r.L),($r.B-$r.T));$g=[Drawing.Graphics]::FromImage($image)
   $captureDc=$g.GetHdc()
   try{[void][OverlayQA]::PrintWindow($overlay,$captureDc,2)}finally{$g.ReleaseHdc($captureDc)}
   $image.Save((Join-Path $Output ($_.BaseName+'.png')),[Drawing.Imaging.ImageFormat]::Png)
   $g.Dispose();$image.Dispose()
  }
  Remove-Item -LiteralPath $_.FullName
 }
 if(Test-Path -LiteralPath (Join-Path $Output 'stop-target')){$form.Close()}
})
[OverlayQA]::Observe()
$timer.Start()
[Windows.Forms.Application]::Run($form)
$timer.Dispose()

# MS Printers file helper
#
# Lets the MS Printers portal open the design files linked to an order (PDF, CorelDRAW,
# Illustrator, Photoshop...) in their own programs, and show the Windows file picker.
# A web page cannot open files on the computer by itself, so the portal asks this helper.
#
# - It listens only on this computer (http://localhost:47321), nothing on the network can reach it.
# - It answers only the portal's own addresses (the list below, plus origins.txt next to this file).
# - It never runs programs or scripts (.exe, .bat, .ps1...): it opens documents with their default app.
# - It uploads nothing and changes no files.
#
# Run by hand:  powershell -NoProfile -STA -ExecutionPolicy Bypass -File ms-printers-file-helper.ps1

param([int]$Port = 47321)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms

$Version = 3
$Origins = @('http://localhost:5173', 'http://127.0.0.1:5173', 'https://ms-inventory-dash.vercel.app')
$extra = Join-Path $PSScriptRoot 'origins.txt'
if (Test-Path -LiteralPath $extra) {
  $Origins += Get-Content -LiteralPath $extra | ForEach-Object { $_.Trim().TrimEnd('/') } | Where-Object { $_ }
}

# Files that would run code when "opened": never opened from the portal
$Blocked = @('.exe', '.com', '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.msi', '.msp',
  '.scr', '.hta', '.cpl', '.pif', '.lnk', '.url', '.reg', '.jar', '.appref-ms', '.application', '.gadget', '.msc')

# Only one helper at a time
$mutex = New-Object System.Threading.Mutex($false, 'Local\MSPrintersFileHelper')
if (-not $mutex.WaitOne(0)) { Write-Host 'The MS Printers file helper is already running.'; exit 0 }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch { Write-Host "Port $Port is busy: $($_.Exception.Message)"; exit 1 }
Write-Host "MS Printers file helper is running on http://localhost:$Port"
Write-Host "Portal addresses allowed: $($Origins -join ', ')"

function Send($ctx, [int]$status, $body, [string]$origin) {
  $res = $ctx.Response
  $res.StatusCode = $status
  if ($origin) { $res.Headers['Access-Control-Allow-Origin'] = $origin; $res.Headers['Vary'] = 'Origin' }
  if ($null -ne $body) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress -Depth 5))
    $res.ContentType = 'application/json; charset=utf-8'
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  }
  $res.Close()
}

function Read-Body($req) {
  $reader = New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)
  $text = $reader.ReadToEnd()
  if ($text.Length -gt 200000) { throw 'Too much data' }
  if (-not $text) { return @{} }
  return $text | ConvertFrom-Json
}

# Does each path exist? $true / $false, or $null when the location does not answer in time
# (a network share on a computer that is off can hang for a long while).
function Test-Paths([string[]]$paths, [int]$ms = 2500) {
  $jobs = foreach ($p in $paths) {
    $ps = [powershell]::Create().AddScript({ param($x) Test-Path -LiteralPath $x }).AddArgument($p)
    [pscustomobject]@{ Path = $p; PS = $ps; Handle = $ps.BeginInvoke() }
  }
  $deadline = [DateTime]::UtcNow.AddMilliseconds($ms)
  $found = [ordered]@{}
  foreach ($j in $jobs) {
    $left = [Math]::Max(0, [int]($deadline - [DateTime]::UtcNow).TotalMilliseconds)
    if ($j.Handle.AsyncWaitHandle.WaitOne($left)) {
      $found[$j.Path] = [bool]($j.PS.EndInvoke($j.Handle) | Select-Object -First 1)
      $j.PS.Dispose()
    } else {
      $found[$j.Path] = $null
      $j.PS.BeginStop($null, $null) | Out-Null
    }
  }
  return $found
}

function Get-CheckedPath($p) {
  if (-not $p -or -not "$p".Trim()) { return 'No file path' }
  $file = "$p".Trim().Trim('"')
  if (-not [IO.Path]::IsPathRooted($file)) { return 'Not a full path' }
  if ($Blocked -contains [IO.Path]::GetExtension($file).ToLowerInvariant()) { return 'Programs and scripts are not opened from the portal' }
  $ok = (Test-Paths @($file) 8000)[$file]
  if ($ok -eq $false) { return 'File not found on this computer' }
  if ($null -eq $ok) { return 'That location is not answering. Is the other computer on?' }
  return @{ File = $file }
}

# The file picker runs on its own thread, so the helper keeps answering the portal while it is
# open. Windows keeps a background program's windows behind the browser, so the picker sits on
# a hidden always-on-top owner and is pulled to the front (the Alt key press lets it take focus).
$PickScript = {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -Namespace MSP -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);
[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, System.UIntPtr e);
'@
  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  $owner = New-Object System.Windows.Forms.Form -Property @{
    TopMost = $true; ShowInTaskbar = $false; FormBorderStyle = 'None'; Opacity = 0
    StartPosition = 'Manual'; Size = (New-Object System.Drawing.Size(1, 1))
    Location = (New-Object System.Drawing.Point(($screen.Left + $screen.Width / 2), ($screen.Top + $screen.Height / 3)))
  }
  $owner.Show()
  [MSP.Win]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero) # Alt down
  [MSP.Win]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero) # Alt up
  [void][MSP.Win]::SetForegroundWindow($owner.Handle)
  $owner.Activate()
  $d = New-Object System.Windows.Forms.OpenFileDialog
  $d.Multiselect = $true
  $d.Title = 'Link files to the order'
  $d.Filter = 'Design and print files|*.cdr;*.ai;*.psd;*.pdf;*.eps;*.svg;*.indd;*.jpg;*.jpeg;*.png;*.tif;*.tiff;*.docx;*.doc;*.xlsx;*.pub|All files|*.*'
  try {
    if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { ,@($d.FileNames) } else { ,@() }
  } finally { $owner.Close(); $owner.Dispose(); $d.Dispose() }
}

$Pick = $null # the open picker: its request, thread and result

function Start-Pick($ctx, $origin) {
  $rs = [runspacefactory]::CreateRunspace()
  $rs.ApartmentState = 'STA'
  $rs.Open()
  $ps = [powershell]::Create()
  $ps.Runspace = $rs
  [void]$ps.AddScript($PickScript)
  $script:Pick = @{ Ctx = $ctx; Origin = $origin; PS = $ps; Handle = $ps.BeginInvoke() }
}

function Complete-Pick {
  if (-not $script:Pick -or -not $script:Pick.Handle.IsCompleted) { return }
  $p = $script:Pick
  $script:Pick = $null
  try {
    $out = @($p.PS.EndInvoke($p.Handle) | ForEach-Object { $_ })
    Send $p.Ctx 200 @{ paths = @($out | Where-Object { $_ -is [string] }) } $p.Origin
  } catch {
    try { Send $p.Ctx 500 @{ error = $_.Exception.Message } $p.Origin } catch {}
  } finally { $p.PS.Runspace.Dispose(); $p.PS.Dispose() }
}

while ($listener.IsListening) {
  # Wait for the next request, finishing the file picker's request when it closes
  $next = $listener.BeginGetContext($null, $null)
  while (-not $next.AsyncWaitHandle.WaitOne(150)) { Complete-Pick }
  Complete-Pick
  $ctx = $listener.EndGetContext($next)
  $req = $ctx.Request
  $origin = "$($req.Headers['Origin'])".TrimEnd('/')
  $allowed = $origin -and ($Origins -contains $origin)
  try {
    if ($req.HttpMethod -eq 'OPTIONS') {
      if (-not $allowed) { Send $ctx 403 $null $null; continue }
      $h = $ctx.Response.Headers
      $h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
      $h['Access-Control-Allow-Headers'] = 'Content-Type'
      $h['Access-Control-Allow-Private-Network'] = 'true' # lets the online portal reach this computer
      $h['Access-Control-Max-Age'] = '600'
      Send $ctx 204 $null $origin
      continue
    }
    # Only the portal may ask; other websites get nothing
    if (-not $allowed) { Send $ctx 403 @{ error = 'This address is not allowed to use the file helper' } $null; continue }

    $route = "$($req.HttpMethod) $($req.Url.AbsolutePath)"
    switch ($route) {
      'GET /ping' { Send $ctx 200 @{ ok = $true; version = $Version; platform = 'win32' } $origin }
      'POST /pick' {
        if ($Pick) { Send $ctx 409 @{ error = 'The file picker is already open. Look for the "Link files to the order" window.' } $origin }
        else { Start-Pick $ctx $origin } # answered when the picker closes
      }
      'POST /open' {
        $b = Read-Body $req
        $c = Get-CheckedPath $b.path
        if ($c -is [string]) { Send $ctx ($(if ($c -like 'File not found*') { 404 } else { 400 })) @{ error = $c } $origin; break }
        if ($b.reveal) { Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$($c.File)`"" }
        else { Start-Process -FilePath $c.File } # the file's own program: Acrobat, CorelDRAW, Illustrator...
        Send $ctx 200 @{ ok = $true } $origin
      }
      'POST /check' {
        $b = Read-Body $req
        $paths = @($b.paths | Where-Object { $_ -is [string] -and [IO.Path]::IsPathRooted($_.Trim()) } | Select-Object -First 200)
        Send $ctx 200 @{ found = $(if ($paths.Count) { Test-Paths $paths } else { @{} }) } $origin
      }
      default { Send $ctx 404 @{ error = 'Not found' } $origin }
    }
  } catch {
    try { Send $ctx 500 @{ error = $_.Exception.Message } $(if ($allowed) { $origin } else { $null }) } catch {}
  }
}

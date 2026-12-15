# MS Printers file helper: one-time setup for this Windows computer.
#
# The portal gives a command that downloads and runs this file. It:
#   1. saves the helper to  %LOCALAPPDATA%\MS Printers\
#   2. adds it to Windows startup, so it starts by itself every time the computer starts
#   3. starts it now
# No admin rights are needed and nothing else on the computer is changed.
# Run it with $remove = $true first to take the helper off this computer again.

$ErrorActionPreference = 'Stop'
if (-not $portal) { $portal = 'https://ms-inventory-dash.vercel.app' }
$portal = $portal.TrimEnd('/')

$dir = Join-Path $env:LOCALAPPDATA 'MS Printers'
$script = Join-Path $dir 'ms-printers-file-helper.ps1'
$startup = [Environment]::GetFolderPath('Startup')
$link = Join-Path $startup 'MS Printers file helper.lnk'
$psExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$helperArgs = "-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""

function Stop-Helper {
  Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
    Where-Object { $_.CommandLine -like '*ms-printers-file-helper.ps1*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

if ($remove) {
  Stop-Helper
  Remove-Item -LiteralPath $link -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host 'The MS Printers file helper was removed from this computer.' -ForegroundColor Green
  return
}

Write-Host 'Setting up the MS Printers file helper...'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Invoke-WebRequest -UseBasicParsing -Uri "$portal/file-helper/ms-printers-file-helper.ps1" -OutFile $script
# Allow the portal address this setup came from (the helper answers only the portal)
Set-Content -LiteralPath (Join-Path $dir 'origins.txt') -Value $portal -Encoding ASCII

# Start with Windows: a shortcut in this user's Startup folder
$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($link)
$s.TargetPath = $psExe
$s.Arguments = $helperArgs
$s.WindowStyle = 7 # minimized
$s.Description = 'Opens files linked to MS Printers orders'
$s.Save()

# Restart it now with the new version
Stop-Helper
Start-Process -FilePath $psExe -ArgumentList $helperArgs -WindowStyle Hidden

for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Milliseconds 300
  try {
    $r = Invoke-RestMethod -Uri 'http://localhost:47321/ping' -Headers @{ Origin = $portal } -TimeoutSec 2
    if ($r.ok) {
      Write-Host ''
      Write-Host 'Done. The file helper is running and will start by itself with Windows.' -ForegroundColor Green
      Write-Host 'You can close this window and go back to the portal.'
      return
    }
  } catch {}
}
Write-Host 'The helper was installed but did not answer yet. Restart the computer, or run this setup again.' -ForegroundColor Yellow

$ErrorActionPreference='Stop'
$legacy=Join-Path $env:LOCALAPPDATA 'FocusFlowFloatingChat'
 $root=Join-Path $env:LOCALAPPDATA 'FloatingChat'
 if(Test-Path -LiteralPath $legacy){$root=$legacy}
 $uiLanguage='en'
 try {$savedLanguage=(Get-Content -LiteralPath (Join-Path $root 'language.txt') -Raw -ErrorAction Stop).Trim();if($savedLanguage -in @('pt-BR','en')){$uiLanguage=$savedLanguage}}catch{}
 function L($pt,$en){if($uiLanguage -eq 'en'){$en}else{$pt}}

$ext=Join-Path $root 'Extensao'
New-Item -ItemType Directory -Force -Path $ext | Out-Null
Copy-Item (Join-Path $PSScriptRoot '..\Extensao\*') $ext -Recurse -Force
Copy-Item (Join-Path $PSScriptRoot 'AutoUpdater.ps1') $root -Force
$script=Join-Path $root 'AutoUpdater.ps1'
$startup=[Environment]::GetFolderPath('Startup')
$wsh=New-Object -ComObject WScript.Shell
$link=$wsh.CreateShortcut((Join-Path $startup 'FloatingChat Updater.lnk'))
$link.TargetPath=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$link.Arguments='-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "'+$script+'"'
$link.WindowStyle=7
$link.Save()
Remove-Item -LiteralPath (Join-Path $startup 'FocusFlow Floating Chat Updater.lnk') -ErrorAction SilentlyContinue
Start-Process $link.TargetPath -ArgumentList $link.Arguments -WindowStyle Hidden
Write-Host (L "Carregue esta pasta uma unica vez no Chrome: $ext" "Load this folder in Chrome once: $ext")
Start-Process explorer.exe $ext

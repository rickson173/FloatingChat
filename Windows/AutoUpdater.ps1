$ErrorActionPreference='Stop'
$legacy=Join-Path $env:LOCALAPPDATA 'FocusFlowFloatingChat'
 $root=Join-Path $env:LOCALAPPDATA 'FloatingChat'
 if(Test-Path -LiteralPath $legacy){$root=$legacy}
$ext=Join-Path $root 'Extensao'
$archive=Join-Path $root 'AtualizacoesAplicadas'
$log=Join-Path $root 'updater.log'
$mutex=New-Object Threading.Mutex($false,'Local\FocusFlowFloatingChatUpdater')
if(!$mutex.WaitOne(0)){exit}
function Log($s){Add-Content -LiteralPath $log -Value "$(Get-Date -Format s) $s"}
try {
 New-Item -ItemType Directory -Force -Path $archive | Out-Null
 $downloads=(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' -Name '{374DE290-123F-4565-9164-39C4925E467B}' -ErrorAction SilentlyContinue).'{374DE290-123F-4565-9164-39C4925E467B}'
 if(!$downloads){$downloads=Join-Path $env:USERPROFILE 'Downloads'}
 $downloads=[Environment]::ExpandEnvironmentVariables($downloads)
 $failed=@{}
 while($true){
  try {
   $current=[version](Get-Content (Join-Path $ext 'manifest.json') -Raw | ConvertFrom-Json).version
   $files=@(Get-ChildItem -LiteralPath $downloads -File -Filter '*Floating*Chat-*.zip' | Where-Object {$_.Name -match '^(?:FocusFlow-Floating-Chat|FloatingChat)-(\d+\.\d+\.\d+)(?: \(\d+\)|\(\d+\))?\.zip$'} | Sort-Object { [version]([regex]::Match($_.Name,'\d+\.\d+\.\d+').Value) } -Descending)
   foreach($f in $files){
    $v=[version]([regex]::Match($f.Name,'\d+\.\d+\.\d+').Value)
    if($v -le $current -or $failed[$f.FullName] -eq $f.LastWriteTimeUtc.Ticks -or ((Get-Date)-$f.LastWriteTime).TotalSeconds -lt 5){continue}
    $stage=Join-Path $root ('stage-'+[guid]::NewGuid())
    try {
     Expand-Archive -LiteralPath $f.FullName -DestinationPath $stage
     $src=Join-Path $stage ('FloatingChat-'+$v)
     if(!(Test-Path -LiteralPath $src)){$src=Join-Path $stage ('FocusFlow-Floating-Chat-'+$v)}
     $m=Get-Content (Join-Path $src 'Extensao\manifest.json') -Raw | ConvertFrom-Json
     $old=Get-Content (Join-Path $ext 'manifest.json') -Raw | ConvertFrom-Json
     if([version]$m.version -ne $v -or $m.key -ne $old.key){throw 'Manifesto incompatível'}
     $backup=Join-Path $root 'ExtensaoBackup'
     if(Test-Path $backup){Remove-Item -LiteralPath $backup -Recurse -Force}
     Copy-Item -LiteralPath $ext -Destination $backup -Recurse
     $exe=Join-Path $root 'FloatingChat.exe'
     Copy-Item $exe (Join-Path $root 'FloatingChat.backup.exe') -Force
     $p=Start-Process powershell.exe -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+(Join-Path $src 'Windows\Instalar.ps1')+'"')) -WindowStyle Hidden -Wait -PassThru
     if($p.ExitCode -ne 0){throw 'Instalador retornou erro'}
     try {
      Get-ChildItem (Join-Path $src 'Extensao') | Where-Object {$_.Name -ne 'manifest.json'} | Copy-Item -Destination $ext -Recurse -Force
      Copy-Item (Join-Path $src 'Extensao\manifest.json') $ext -Force
      Copy-Item (Join-Path $src 'Windows\AutoUpdater.ps1') (Join-Path $root 'AutoUpdater.ps1') -Force -ErrorAction SilentlyContinue
      Move-Item -LiteralPath $f.FullName -Destination (Join-Path $archive ($v.ToString()+'-'+[guid]::NewGuid().ToString('N')+'.zip'))
      Log "Instalado $v"; $current=$v
     } catch {Copy-Item (Join-Path $backup '*') $ext -Recurse -Force; throw}
    } catch { $failed[$f.FullName]=$f.LastWriteTimeUtc.Ticks; Log "Falha $($f.Name): $_" }
    finally {if(Test-Path $stage){Remove-Item -LiteralPath $stage -Recurse -Force}}
    break
   }
  } catch {Log $_}
  Start-Sleep -Seconds 5
 }
} finally {$mutex.ReleaseMutex();$mutex.Dispose()}

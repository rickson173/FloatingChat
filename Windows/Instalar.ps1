$ErrorActionPreference='Stop'
try {
 $legacy=Join-Path $env:LOCALAPPDATA 'FocusFlowFloatingChat'
 $root=Join-Path $env:LOCALAPPDATA 'FloatingChat'
 if(Test-Path -LiteralPath $legacy){$root=$legacy}
 $uiLanguage='en'
 try {$savedLanguage=(Get-Content -LiteralPath (Join-Path $root 'language.txt') -Raw -ErrorAction Stop).Trim();if($savedLanguage -in @('pt-BR','en')){$uiLanguage=$savedLanguage}}catch{}
 function L($pt,$en){if($uiLanguage -eq 'en'){$en}else{$pt}}

 New-Item -ItemType Directory -Force -Path $root | Out-Null
 $framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
 if(!(Test-Path (Join-Path $framework 'csc.exe'))){$framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319'}
 $csc=Join-Path $framework 'csc.exe'
 if(!(Test-Path $csc)){throw (L 'Compilador do .NET Framework 4.x nao encontrado.' '.NET Framework 4.x compiler not found.')}
 $wpf=Join-Path $framework 'WPF'
 $refs=@(foreach($name in @('PresentationFramework.dll','PresentationCore.dll','WindowsBase.dll','System.Xaml.dll','System.Web.Extensions.dll','System.Windows.Forms.dll','System.Drawing.dll')){
  $found=@((Join-Path $wpf $name),(Join-Path $framework $name)) | Where-Object {Test-Path -LiteralPath $_ -PathType Leaf} | Select-Object -First 1
  if(!$found){throw (L "Biblioteca ausente: $name" "Missing library: $name")};$found
 })
 # Native WPF renderer only: no WebView2 SDK or download needed.
 $arch=if($framework -match 'Framework64'){'x64'}else{'x86'}
 $tmp=Join-Path $root ('FloatingChat-'+[guid]::NewGuid().ToString('N')+'.exe')
 $compileArgs=@('/nologo','/target:winexe',('/platform:'+$arch),'/optimize+',"/out:$tmp",("/win32icon:"+(Join-Path $PSScriptRoot 'chat.ico'))) + @($refs | ForEach-Object {"/reference:$_"}) + @((Join-Path $PSScriptRoot 'FloatingChat.cs'),(Join-Path $PSScriptRoot 'Language.cs'))
 & $csc @compileArgs
 if($LASTEXITCODE -ne 0 -or !(Test-Path $tmp)){throw (L 'Falha ao compilar a janela.' 'Window compilation failed.')}
 $exe=Join-Path $root 'FloatingChat.exe'
 Get-Process FloatingChat -ErrorAction SilentlyContinue | Where-Object {try{$_.Path -eq $exe}catch{$false}} | Stop-Process -Force -ErrorAction Stop
 Move-Item -LiteralPath $tmp -Destination $exe -Force
 $id=(Get-Content (Join-Path $PSScriptRoot 'extension-id.txt') -Raw).Trim()
 if($id -notmatch '^[a-p]{32}$'){throw (L 'ID de extensao invalido.' 'Invalid extension ID.')}
 $manifest=Join-Path $root 'native-host.json'
 @{name='com.focusflow.floatingchat';description='FloatingChat';path=$exe;type='stdio';allowed_origins=@("chrome-extension://$id/")} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $manifest -Encoding ASCII
 $key='HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.focusflow.floatingchat'
 New-Item -Path $key -Force | Out-Null
 Set-Item -Path $key -Value $manifest
 Write-Host (L "Instalado: $exe" "Installed: $exe") -ForegroundColor Green
 Write-Host ((L "Versao instalada: " "Installed version: ") + (Get-Item -LiteralPath $exe).VersionInfo.FileVersion) -ForegroundColor Green
 Write-Host (L 'Carregue a pasta Extensao no chrome://extensions e recarregue o ChatGPT.' 'Load the Extensao folder at chrome://extensions and reload ChatGPT.')
 exit 0
} catch {Write-Host $_ -ForegroundColor Red;exit 1}

# Memasang Python (bila belum ada) dan komponen TicDrive, hanya untuk pengguna ini.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function Find-Python {
  $c = @(Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "$env:LOCALAPPDATA\Python\pythoncore-3*\python.exe", "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName)
  $c += @(Get-Command python -ErrorAction SilentlyContinue | ForEach-Object Source)
  foreach ($p in $c) { try { $ErrorActionPreference = 'Continue'; & $p -m pip --version 2>$null | Out-Null; if ($LASTEXITCODE -eq 0) { return $p } } catch {} }
}
try {
  $py = Find-Python
  if (-not $py) {
    Write-Output 'Mengunduh Python dari python.org (sekitar 30 MB)...'
    $exe = "$env:TEMP\python-setup.exe"
    Invoke-WebRequest 'https://www.python.org/ftp/python/3.13.7/python-3.13.7-amd64.exe' -OutFile $exe -UseBasicParsing
    $sig = Get-AuthenticodeSignature $exe
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'Python Software Foundation') { throw 'Tanda tangan installer Python tidak valid.' }
    Write-Output 'Memasang Python...'
    Start-Process $exe -ArgumentList '/quiet InstallAllUsers=0 PrependPath=1 Include_test=0' -Wait
    $py = Find-Python
    if (-not $py) { throw 'Python gagal dipasang.' }
  }
  Write-Output 'Memasang komponen TicDrive...'
  $ErrorActionPreference = 'Continue'
  & $py -m pip install --disable-pip-version-check -q telethon wsgidav cheroot pillow 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Komponen gagal dipasang. Periksa koneksi internet.' }
  Write-Output 'Selesai.'
} catch { Write-Output "GAGAL: $($_.Exception.Message)"; exit 1 }

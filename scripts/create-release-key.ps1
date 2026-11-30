# Tworzy wlasny klucz podpisu MotoQuest (jednorazowo).
# Haslo wpisujesz tylko Ty - skrypt go nie wyswietla.
# Klucz trafia do %USERPROFILE%\MotoQuest-klucz (poza repozytorium).
# ZROB KOPIE TEGO FOLDERU (pendrive / dysk w chmurze). Bez klucza nie
# zainstalujesz aktualizacji na telefonie bez utraty danych.

$ErrorActionPreference = "Stop"
$dir = Join-Path $env:USERPROFILE "MotoQuest-klucz"
$jks = Join-Path $dir "motoquest-release.jks"
$props = Join-Path $dir "keystore.properties"

if (Test-Path $jks) {
  Write-Host "Klucz juz istnieje: $jks - nic nie zmieniam." -ForegroundColor Yellow
  exit 0
}

New-Item -ItemType Directory -Force $dir | Out-Null

$p1 = Read-Host "Wymysl haslo do klucza (min. 6 znakow)" -AsSecureString
$p2 = Read-Host "Powtorz haslo" -AsSecureString
$plain1 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p1))
$plain2 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p2))
if ($plain1 -ne $plain2) { throw "Hasla sie roznia." }
if ($plain1.Length -lt 6) { throw "Haslo za krotkie." }

$keytool = Join-Path $env:JAVA_HOME "bin\keytool.exe"
if (-not (Test-Path $keytool)) { $keytool = "keytool" }

& $keytool -genkeypair -v -keystore $jks -alias motoquest -keyalg RSA -keysize 4096 -validity 36500 `
  -storepass $plain1 -keypass $plain1 -dname "CN=MotoQuest, O=MotoQuest, C=PL" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "keytool nie utworzyl klucza." }

@"
storeFile=$($jks -replace '\', '/')
storePassword=$plain1
keyAlias=motoquest
keyPassword=$plain1
"@ | Set-Content -Path $props -Encoding ascii

Write-Host ""
Write-Host "Gotowe. Klucz: $jks" -ForegroundColor Green
Write-Host "Zrob kopie folderu $dir w bezpiecznym miejscu." -ForegroundColor Green

# Tworzy wlasny klucz podpisu MotoQuest (jednorazowo).
# Haslo wpisujesz tylko Ty - skrypt go nie wyswietla.
# Klucz trafia do %USERPROFILE%\MotoQuest-klucz (poza repozytorium).
# ZROB KOPIE TEGO FOLDERU (pendrive / dysk w chmurze). Bez klucza nie
# zainstalujesz aktualizacji na telefonie bez utraty danych.
#
# Jesli klucz juz istnieje, a brakuje keystore.properties, skrypt zapyta
# o haslo, sprawdzi je na kluczu i dopisze brakujacy plik.

$ErrorActionPreference = "Stop"
$dir = Join-Path $env:USERPROFILE "MotoQuest-klucz"
$jks = Join-Path $dir "motoquest-release.jks"
$props = Join-Path $dir "keystore.properties"

$keytool = Join-Path $env:JAVA_HOME "bin\keytool.exe"
if (-not (Test-Path $keytool)) { $keytool = "keytool" }

function Read-Plain([string]$prompt) {
  $secure = Read-Host $prompt -AsSecureString
  return [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

function Write-Props([string]$password) {
  $storeFile = $jks.Replace([string][char]92, "/")
  $lines = @(
    "storeFile=$storeFile",
    "storePassword=$password",
    "keyAlias=motoquest",
    "keyPassword=$password"
  )
  Set-Content -Path $props -Value $lines -Encoding ascii
}

if ((Test-Path $jks) -and (Test-Path $props)) {
  Write-Host "Klucz i ustawienia juz istnieja: $dir - nic nie zmieniam." -ForegroundColor Yellow
  exit 0
}

if (Test-Path $jks) {
  $password = Read-Plain "Klucz juz istnieje. Wpisz jego haslo"
  & $keytool -list -keystore $jks -storepass $password -alias motoquest *> $null
  if ($LASTEXITCODE -ne 0) { throw "Haslo nie pasuje do klucza." }
  Write-Props $password
  Write-Host ""
  Write-Host "Gotowe. Ustawienia zapisane obok klucza: $props" -ForegroundColor Green
  Write-Host "Zrob kopie folderu $dir w bezpiecznym miejscu." -ForegroundColor Green
  exit 0
}

New-Item -ItemType Directory -Force $dir | Out-Null

$plain1 = Read-Plain "Wymysl haslo do klucza (min. 6 znakow)"
$plain2 = Read-Plain "Powtorz haslo"
if ($plain1 -ne $plain2) { throw "Hasla sie roznia." }
if ($plain1.Length -lt 6) { throw "Haslo za krotkie." }

& $keytool -genkeypair -v -keystore $jks -alias motoquest -keyalg RSA -keysize 4096 -validity 36500 `
  -storepass $plain1 -keypass $plain1 -dname "CN=MotoQuest, O=MotoQuest, C=PL" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "keytool nie utworzyl klucza." }

Write-Props $plain1

Write-Host ""
Write-Host "Gotowe. Klucz: $jks" -ForegroundColor Green
Write-Host "Zrob kopie folderu $dir w bezpiecznym miejscu." -ForegroundColor Green

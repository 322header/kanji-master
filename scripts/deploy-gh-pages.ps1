# Build with Pages base and force-push dist/ to origin/gh-pages.
# Requires git credentials for github.com (same as normal push).
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$env:GITHUB_PAGES = '1'
npm run build
Remove-Item Env:GITHUB_PAGES -ErrorAction SilentlyContinue

$deployDir = Join-Path $env:TEMP "kanji-master-gh-pages"
if (Test-Path $deployDir) { Remove-Item -Recurse -Force $deployDir }
New-Item -ItemType Directory -Path $deployDir | Out-Null
Copy-Item -Recurse -Force dist\* $deployDir\
New-Item -ItemType File -Path (Join-Path $deployDir '.nojekyll') -Force | Out-Null

Push-Location $deployDir
try {
  git init -b gh-pages | Out-Null
  git config user.email "322header@gmail.com"
  git config user.name "322header"
  git add -A
  git commit -m "Deploy KANJI MASTER to GitHub Pages" | Out-Null
  git remote add origin https://github.com/322header/kanji-master.git
  git push -u origin gh-pages --force
  Write-Host "Published https://322header.github.io/kanji-master/"
}
finally {
  Pop-Location
}

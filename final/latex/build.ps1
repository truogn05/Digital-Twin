$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    Write-Host "[1/4] xelatex pass 1..."
    xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "xelatex pass 1 failed" }

    Write-Host "[2/4] bibtex main..."
    bibtex --enable-installer main | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "bibtex failed" }

    Write-Host "[3/4] xelatex pass 2..."
    xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "xelatex pass 2 failed" }

    Write-Host "[4/4] xelatex pass 3..."
    xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "xelatex pass 3 failed" }

    $pdf = Get-Item "main.pdf"
    Write-Host "BUILD SUCCESS: $($pdf.FullName) ($([Math]::Round($pdf.Length / 1KB, 1)) KB)"
} finally {
    Pop-Location
}

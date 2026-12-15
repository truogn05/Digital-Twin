$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    Write-Host "[1/4] pdflatex pass 1..."
    pdflatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pdflatex pass 1 failed" }

    Write-Host "[2/4] bibtex main..."
    bibtex --enable-installer main | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "bibtex failed" }

    Write-Host "[3/4] pdflatex pass 2..."
    pdflatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pdflatex pass 2 failed" }

    Write-Host "[4/4] pdflatex pass 3..."
    pdflatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pdflatex pass 3 failed" }

    $pdf = Get-Item "main.pdf"
    Write-Host "BUILD SUCCESS: $($pdf.FullName) ($([Math]::Round($pdf.Length / 1KB, 1)) KB)"
} finally {
    Pop-Location
}

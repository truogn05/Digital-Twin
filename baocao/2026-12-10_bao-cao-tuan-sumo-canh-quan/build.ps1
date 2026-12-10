# Biên dịch báo cáo LaTeX tiếng Việt bằng XeLaTeX (MiKTeX)
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    Write-Host "[1/2] Biên dịch XeLaTeX lượt 1..."
    & xelatex -interaction=nonstopmode -halt-on-error --disable-installer main.tex | Out-Null
    Write-Host "[2/2] Biên dịch XeLaTeX lượt 2 (cập nhật mục lục & tham chiếu)..."
    & xelatex -interaction=nonstopmode -halt-on-error --disable-installer main.tex | Out-Null
    if (Test-Path "main.pdf") {
        $info = Get-Item "main.pdf"
        Write-Host ("Hoàn tất: {0} ({1:N1} KB)" -f $info.FullName, ($info.Length / 1KB))
    } else {
        throw "Không tạo được main.pdf."
    }
} finally {
    Pop-Location
}

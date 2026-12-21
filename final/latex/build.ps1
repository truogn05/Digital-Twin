$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot

function Invoke-BuildStep {
    param(
        [string]$Label,
        [scriptblock]$Command
    )
    Write-Host $Label
    $maxAttempts = 3
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $output = & $Command 2>&1
            $exitCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPref
        }
        if ($exitCode -eq 0) {
            return
        }
        if ($attempt -lt $maxAttempts) {
            Start-Sleep -Seconds 1
        } else {
            if ($output) {
                $output | Select-Object -Last 20 | ForEach-Object { Write-Host $_ }
            }
            throw "$Label failed (exit code $exitCode)"
        }
    }
}

try {
    Invoke-BuildStep "[1/4] xelatex pass 1..." {
        xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex
    }
    Start-Sleep -Milliseconds 600

    Invoke-BuildStep "[2/4] bibtex main..." {
        bibtex --enable-installer main
    }
    Start-Sleep -Milliseconds 600

    Invoke-BuildStep "[3/4] xelatex pass 2..." {
        xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex
    }
    Start-Sleep -Milliseconds 600

    Invoke-BuildStep "[4/4] xelatex pass 3..." {
        xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex
    }

    $pdf = Get-Item "main.pdf"
    Write-Host "BUILD SUCCESS: $($pdf.FullName) ($([Math]::Round($pdf.Length / 1KB, 1)) KB)"
} finally {
    Pop-Location
}

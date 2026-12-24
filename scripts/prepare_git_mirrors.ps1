# Prepares full git clones used by the bench container when GitHub is unreachable from Docker.
# Run from the repository root on the host before `docker compose up`.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $root '.cache\git'
New-Item -ItemType Directory -Force -Path $cache | Out-Null

$repos = @(
    @{ Name = 'frappe';   Url = 'https://github.com/frappe/frappe';   Args = @('--branch', 'version-16', '--depth', '1') },
    @{ Name = 'pypika';   Url = 'https://github.com/frappe/pypika';   Args = @() },
    @{ Name = 'gunicorn'; Url = 'https://github.com/frappe/gunicorn'; Args = @() }
)

foreach ($repo in $repos) {
    $target = Join-Path $cache $repo.Name
    if (Test-Path (Join-Path $target '.git')) {
        Write-Host "$($repo.Name): mirror already present"
        continue
    }
    for ($attempt = 1; $attempt -le 8; $attempt++) {
        Write-Host "$($repo.Name): clone attempt $attempt"
        $null = & git clone @($repo.Args) $repo.Url $target 2>&1
        if (Test-Path (Join-Path $target '.git')) {
            Write-Host "$($repo.Name): OK"
            break
        }
        if (Test-Path $target) { Remove-Item -Recurse -Force $target }
        Start-Sleep -Seconds 3
    }
    if (-not (Test-Path (Join-Path $target '.git'))) {
        throw "Could not clone $($repo.Name) after 8 attempts"
    }
}

# Verify the exact revisions pinned by Frappe v16's pyproject.toml.
$expected = @{
    'pypika'   = '7ef6e40215d46cd531e8c4e58650b84c11abbd04'
    'gunicorn' = '54b59ca884c79dcf04d4882658a32bbaf17e999f'
}
foreach ($name in $expected.Keys) {
    $target = Join-Path $cache $name
    $null = & git -C $target cat-file -t $expected[$name] 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "$name mirror does not contain pinned revision $($expected[$name])"
    }
}

Write-Host 'Git mirrors ready.'

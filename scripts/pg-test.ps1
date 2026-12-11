param(
    [ValidateSet('start', 'stop', 'status')]
    [string]$Action = 'status'
)

# Local, portable PostgreSQL 16 test cluster provisioned for this repo.
# The cluster lives outside the repository so its data and password are never
# committed. Override the location with SANMAR_PGTEST_ROOT if needed.
$ErrorActionPreference = 'Stop'

$root = $env:SANMAR_PGTEST_ROOT
if ([string]::IsNullOrWhiteSpace($root)) {
    $root = Join-Path $env:LOCALAPPDATA 'Temp\opencode\sanmar-pg'
}

$bin = Join-Path $root 'pkg\node_modules\@embedded-postgres\windows-x64\native\bin'
$data = Join-Path $root 'data'
$log = Join-Path $root 'logs\postgres.log'

if (-not (Test-Path (Join-Path $bin 'pg_ctl.exe'))) {
    throw "PostgreSQL test binaries not found under $bin. Re-provision the cluster or set SANMAR_PGTEST_ROOT."
}
if (-not (Test-Path (Join-Path $data 'PG_VERSION'))) {
    throw "PostgreSQL test cluster not found under $data. Re-provision it first."
}

switch ($Action) {
    'start' {
        & (Join-Path $bin 'pg_ctl.exe') -D $data -l $log -w start
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        Write-Host 'PostgreSQL test database is running on 127.0.0.1:55432.'
    }
    'stop' {
        & (Join-Path $bin 'pg_ctl.exe') -D $data -m fast -w stop
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        Write-Host 'PostgreSQL test database stopped.'
    }
    'status' {
        & (Join-Path $bin 'pg_ctl.exe') -D $data status
        exit $LASTEXITCODE
    }
}

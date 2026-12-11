"""
Runs the migrations, seed and RLS test suite on a throw-away LOCAL Postgres (no Supabase project needed).
    pip install pgserver
    python3 supabase/tests/run_local.py
Prints PASS/FAIL for every check and exits non-zero on the first failure.
"""
import glob, os, shutil, subprocess, sys
import pgserver

here = os.path.dirname(os.path.abspath(__file__))
sb = os.path.dirname(here)
data = '/tmp/theeka-sql-test'
shutil.rmtree(data, ignore_errors=True)
srv = pgserver.get_server(data, cleanup_mode='stop')
psql = glob.glob(os.path.join(os.path.dirname(pgserver.__file__), 'pginstall', 'bin', 'psql'))[0]
files = [os.path.join(here, 'local_bootstrap.sql')] + sorted(glob.glob(os.path.join(sb, 'migrations', '*.sql'))) + \
        [os.path.join(sb, 'seed.sql'), os.path.join(here, 'rls.test.sql')]
code = 0
try:
    for f in files:
        r = subprocess.run([psql, srv.get_uri(), '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', f], capture_output=True, text=True)
        out = (r.stderr + r.stdout).strip()
        if f.endswith('rls.test.sql'):
            for line in out.splitlines():
                if 'PASS:' in line or 'FAIL' in line or 'ERROR' in line or 'COMPLETED' in line:
                    print(line.split('NOTICE:  ')[-1].split('psql:')[-1])
        else:
            print(('ok   ' if r.returncode == 0 else 'FAIL ') + os.path.basename(f))
            if r.returncode != 0: print(out)
        if r.returncode != 0: code = 1; break
finally:
    srv.cleanup()
print('ALL PASSED' if code == 0 else 'FAILED')
sys.exit(code)

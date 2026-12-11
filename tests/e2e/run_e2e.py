"""
End-to-end test: the REAL built frontend in headless Chromium -> real supabase-js -> PostgREST -> real Postgres with the
project's migrations and Row Level Security.

NOT covered (no GoTrue / Storage server here): real sign-up, login, email confirmation, password reset, file uploads.
Those endpoints are canned by proxy.mjs so only the UI error paths run. Browser sessions are minted JWTs.

Requirements: pip install pgserver playwright && playwright install chromium; PostgREST binary (POSTGREST_BIN); node.
Run from the repo root:  python3 tests/e2e/run_e2e.py
"""
import base64, glob, hashlib, hmac, json, os, re, shutil, subprocess, sys, time, urllib.parse, urllib.request
import pgserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
POSTGREST = os.environ.get('POSTGREST_BIN', '/tmp/pgrst/postgrest')
DATA = '/tmp/theeka-e2e-pg'
DIST = '/tmp/theeka-e2e-dist'
SECRET = 'e2e-secret-e2e-secret-e2e-secret-1234'
API, BASE = 'http://127.0.0.1:54321', 'http://127.0.0.1:4173'
procs = []

def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def jwt(payload):
    h = b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode()); p = b64(json.dumps(payload).encode())
    sig = b64(hmac.new(SECRET.encode(), f'{h}.{p}'.encode(), hashlib.sha256).digest())
    return f'{h}.{p}.{sig}'
EXP = int(time.time()) + 30 * 86400
ANON = jwt({'role': 'anon', 'iss': 'supabase', 'exp': EXP})

USERS = {
    'cust': ('c0000000-0000-0000-0000-00000000000c', 'sita@e2e.test', 'Sita Customer'),
    'pro1': ('b0000000-0000-0000-0000-000000000001', 'anil@e2e.test', 'Anil Engineer'),
    'pro3': ('b0000000-0000-0000-0000-000000000003', 'bimala@e2e.test', 'Bimala Electrician'),
    'pro2': ('b0000000-0000-0000-0000-000000000002', 'chandra@e2e.test', 'Chandra Pending'),
    'pro4': ('b0000000-0000-0000-0000-000000000004', 'dev@e2e.test', 'Dev Draft'),
    'admin': ('a0000000-0000-0000-0000-00000000000a', 'admin@e2e.test', 'Ada Admin'),
}
PID = {'pro1': 'd0000000-0000-0000-0000-000000000001', 'pro2': 'd0000000-0000-0000-0000-000000000002',
       'pro3': 'd0000000-0000-0000-0000-000000000003', 'pro4': 'd0000000-0000-0000-0000-000000000004'}

def token(key): return jwt({'sub': USERS[key][0], 'role': 'authenticated', 'aud': 'authenticated', 'email': USERS[key][1], 'exp': EXP})

def session_script(key, meta=None):
    uid, email, name = USERS[key]
    user = {'id': uid, 'aud': 'authenticated', 'role': 'authenticated', 'email': email, 'app_metadata': {},
            'user_metadata': {'full_name': name, **(meta or {})}, 'created_at': '2026-01-01T00:00:00Z'}
    sess = {'access_token': token(key), 'refresh_token': 'x', 'token_type': 'bearer', 'expires_in': 2592000, 'expires_at': EXP, 'user': user}
    return f"localStorage.setItem('sb-127-auth-token', {json.dumps(json.dumps(sess))});"

results = []
def check(cond, label):
    results.append((bool(cond), label)); print(('PASS: ' if cond else 'FAIL: ') + label, flush=True)

def sh(cmd, **kw): return subprocess.run(cmd, capture_output=True, text=True, **kw)

# ------------------------------------------------------------------ infrastructure
shutil.rmtree(DATA, ignore_errors=True)
srv = pgserver.get_server(DATA, cleanup_mode='stop')
URI = srv.get_uri()
PSQL = glob.glob(os.path.join(os.path.dirname(pgserver.__file__), 'pginstall', 'bin', 'psql'))[0]

def run_file(path):
    r = sh([PSQL, URI, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', path])
    if r.returncode != 0: print(r.stderr); sys.exit(f'failed: {path}')
def q(sql):
    r = sh([PSQL, URI, '-X', '-At', '-c', sql]); return r.stdout.strip()
def exec_sql(sql):
    r = sh([PSQL, URI, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', sql])
    if r.returncode != 0: raise RuntimeError(r.stderr.strip() or 'local database command failed')

def start(cmd, **kw):
    p = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw); procs.append(p); return p
def wait_http(url, headers=None, tries=60):
    for _ in range(tries):
        try: urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=2); return True
        except Exception: time.sleep(0.5)
    return False

def cleanup():
    for p in procs:
        try: p.terminate()
        except Exception: pass
    try: srv.cleanup()
    except Exception: pass

try:
    for f in [os.path.join(ROOT, 'supabase/tests/local_bootstrap.sql')] + sorted(glob.glob(os.path.join(ROOT, 'supabase/migrations/*.sql'))) + \
             [os.path.join(ROOT, 'supabase/seed.sql'), os.path.join(ROOT, 'tests/e2e/seed.sql')]:
        run_file(f)
    open('/tmp/pgrst-e2e.conf', 'w').write(f'db-uri = "{URI}"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "{SECRET}"\nserver-port = 3001\ndb-pool = 5\n')
    start([POSTGREST, '/tmp/pgrst-e2e.conf'])
    start(['node', os.path.join(ROOT, 'tests/e2e/proxy.mjs')])
    assert wait_http('http://127.0.0.1:3001/professional_categories', {'Authorization': f'Bearer {ANON}'}), 'PostgREST did not start'
    assert wait_http(API + '/rest/v1/professional_categories', {'Authorization': f'Bearer {ANON}'}), 'proxy did not start'

    env = {**os.environ, 'VITE_SUPABASE_URL': API, 'VITE_SUPABASE_PUBLISHABLE_KEY': ANON}
    b = sh(['npx', 'vite', 'build', '--outDir', DIST, '--emptyOutDir'], cwd=ROOT, env=env)
    assert b.returncode == 0, b.stderr + b.stdout
    start(['npx', 'vite', 'preview', '--outDir', DIST, '--port', '4173', '--strictPort', '--host', '127.0.0.1'], cwd=ROOT)
    assert wait_http(BASE + '/'), 'preview did not start'

    console_errors, page_errors = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        def new_page(key=None, meta=None, width=1280, height=900):
            ctx = browser.new_context(viewport={'width': width, 'height': height})
            if key: ctx.add_init_script(session_script(key, meta))
            page = ctx.new_page(); page.set_default_timeout(8000)
            page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            page.on('pageerror', lambda e: page_errors.append(str(e)))
            return ctx, page

        def settle(page, ms=900):
            page.wait_for_timeout(ms); page.wait_for_load_state('networkidle')
        def go(page, path): page.goto(BASE + path); settle(page, 300)
        def names(page): return [t.strip() for t in page.locator('main li a[href^="/professionals/"] h3').all_inner_texts()]
        def vis(page, text): return page.get_by_text(text).first.is_visible()
        def lab(page, text): return page.get_by_label(re.compile('^' + re.escape(text)))
        def flow(name, fn):
            try: fn()
            except Exception as e: check(False, f'{name} crashed: {str(e).splitlines()[0][:160]}')

        # -------------------------------------------------------------- A · public discovery (anonymous)
        def public_discovery():
            ctx, p = new_page(); go(p, '/professionals')
            check(len(names(p)) == 12 and vis(p, 'of 15 professionals'), 'anonymous sees 12 of 15 verified professionals on page 1 (pagination size)')
            check(not any('Chandra' in n or 'Dev Draft' in n for n in names(p)), 'unverified professionals are not listed')
            p.get_by_role('button', name='Next page').click(); settle(p)
            check(len(names(p)) == 3 and vis(p, 'Page 2 of 2'), 'page 2 shows the remaining 3 professionals')
            go(p, '/professionals')
            p.get_by_label('Category').select_option('electricians'); settle(p)
            check(names(p) == ['Bimala Electrician'], 'category filter returns only electricians')
            p.get_by_label('Category').select_option(''); p.get_by_label('Location').select_option('Kathmandu'); settle(p)
            check(names(p) == ['Anil Engineer'], 'location filter returns only professionals serving Kathmandu')
            p.get_by_label('Category').select_option('electricians'); settle(p)
            check(len(names(p)) == 0 and vis(p, 'No professionals match your filters'), 'category + location with no match shows an empty state (no unrelated results)')
            p.get_by_role('button', name='Clear filters').first.click(); settle(p)
            check(len(names(p)) == 12, 'clear filters restores the full list')
            p.get_by_label('Experience').select_option('5'); p.get_by_label('Category').select_option('civil-engineers'); settle(p)
            check(names(p) == ['Anil Engineer'], 'experience (5+ years) combined with category')
            go(p, '/professionals'); p.get_by_label('Availability').select_option('busy'); settle(p)
            check(names(p) == ['Bimala Electrician'], 'availability filter')
            go(p, '/professionals'); p.get_by_label('Search by name, profession, skill or area').fill('structural'); settle(p, 1200)
            check(names(p) == ['Anil Engineer'] and 'q=structural' in p.url, 'search by skill finds the professional and is kept in the URL')
            p.get_by_label('Search by name, profession, skill or area').fill('bimala'); settle(p, 1200)
            check(names(p) == ['Bimala Electrician'], 'search by name')
            p.get_by_label('Search by name, profession, skill or area').fill('Carpenter'); settle(p, 1200)
            check(len(names(p)) == 0, 'search does not reveal a profession whose only holder is unverified')
            p.get_by_label('Search by name, profession, skill or area').fill('x),(role.eq.admin'); settle(p, 1200)
            check(vis(p, 'No professionals match your filters'), 'hostile search text is neutralised (no error, no match)')
            go(p, '/professionals?sort=name'); check(names(p)[0] == 'Anil Engineer' and names(p)[1] == 'Bimala Electrician', 'sort by name A–Z')
            go(p, '/professionals?sort=experience'); check(names(p)[0] == 'Mason 11' and names(p).index('Anil Engineer') < names(p).index('Mason 07'), 'sort by most experienced (11 years first, then 8, then 7)')
            ctx.close()
        flow('public discovery', public_discovery)

        def public_detail():
            ctx, p = new_page(); go(p, '/professionals/' + PID['pro1'])
            body = p.locator('main').text_content()
            check(all(s in body for s in ['Anil Engineer', 'Residential Civil Engineer', 'Structural design', 'Verified', 'Kathmandu', 'Monday · 09:00–17:00']), 'profile page shows name, title, skills, verified badge, area and weekly hours')
            check(p.get_by_role('link', name='Request a service').is_visible(), 'profile page has a Request a service button')
            p.get_by_role('link', name='Request a service').click(); settle(p)
            check('/login' in p.url, 'anonymous request attempt is sent to log in')
            go(p, '/professionals/' + PID['pro2']); check(vis(p, 'Professional not found'), 'a pending (unverified) profile is not publicly viewable')
            go(p, '/professionals/not-a-uuid'); check(vis(p, 'Professional not found'), 'invalid profile id shows not-found, not an error')
            ctx.close()
        flow('public detail', public_detail)

        # -------------------------------------------------------------- B · auth screens (auth API is canned)
        def auth_screens():
            ctx, p = new_page(); go(p, '/login')
            p.get_by_role('button', name='Log in').click()
            check(vis(p, 'Enter a valid email address.') and vis(p, 'Password is required.'), 'login form validates empty fields')
            p.get_by_label('Email').fill('x@example.com'); lab(p, 'Password').fill('wrongpass1'); p.get_by_role('button', name='Log in').click(); settle(p, 600)
            check(vis(p, 'Incorrect email or password.'), 'login shows a friendly message for bad credentials')
            go(p, '/register?role=professional'); p.get_by_role('button', name='Create account').click()
            check(vis(p, 'Full name must be at least 2 characters.') and vis(p, 'Please confirm to continue.'), 'register form validates required fields')
            p.get_by_label('Full name').fill('New Person'); p.get_by_label('Email').fill('new@example.com')
            lab(p, 'Password').fill('short'); lab(p, 'Confirm password').fill('different'); p.get_by_role('button', name='Create account').click()
            check(vis(p, 'Password must be at least 8 characters.') and vis(p, 'Passwords do not match.'), 'register enforces password rules')
            lab(p, 'Password').fill('Passw0rdok'); lab(p, 'Confirm password').fill('Passw0rdok'); p.get_by_label('I understand Theeka is in early development').check()
            p.get_by_role('button', name='Create account').click(); settle(p, 600)
            check(vis(p, 'Check your email'), 'sign-up without a session shows the confirm-your-email screen (mocked auth)')
            go(p, '/forgot-password'); p.get_by_label('Email').fill('x@example.com'); p.get_by_role('button', name='Send reset link').click(); settle(p, 600)
            check(vis(p, 'a reset link is on its way'), 'forgot password shows a neutral confirmation (mocked auth)')
            go(p, '/dashboard'); check('/login' in p.url, 'dashboard redirects anonymous visitors to log in')
            go(p, '/dashboard/admin'); check('/login' in p.url, 'admin area redirects anonymous visitors to log in')
            ctx.close()
        flow('auth screens', auth_screens)

        # -------------------------------------------------------------- C · customer + professional request workflow
        def request_workflow():
            cctx, c = new_page('cust'); go(c, '/dashboard')
            check('/dashboard/customer' in c.url and vis(c, 'Hello, Sita'), 'customer lands on the customer dashboard')
            go(c, '/dashboard/professional'); check(vis(c, 'No access'), 'customer cannot open the professional area')
            go(c, '/dashboard/admin'); check(vis(c, 'No access'), 'customer cannot open the admin area')
            go(c, '/professionals/' + PID['pro1']); c.get_by_role('button', name='Save professional').click(); settle(c, 600)
            check(q(f"select count(*) from saved_professionals where professional_id='{PID['pro1']}'") == '1', 'customer can save a professional (row in database)')
            go(c, '/dashboard/customer/saved'); check(vis(c, 'Anil Engineer'), 'saved professionals page lists the professional')
            go(c, '/professionals/' + PID['pro1']); c.get_by_role('link', name='Request a service').click(); settle(c)
            c.get_by_role('button', name='Send request').click()
            check(vis(c, 'Project title must be at least 3 characters.') and vis(c, 'District is required.'), 'request form validates required fields')
            c.get_by_label('Project title').fill('Two storey house design'); c.get_by_label('Project description').fill('Need structural drawings for a two storey house on a 4 aana plot.')
            c.get_by_label('District').select_option('Kathmandu'); c.get_by_label('Phone number').fill('9812345678')
            check(c.get_by_label('Service category').input_value() != '', 'category is pre-selected from the chosen professional')
            c.get_by_role('button', name='Send request').click(); settle(c, 1000)
            check('/dashboard/customer/requests' in c.url and vis(c, 'Two storey house design'), 'submitting the request opens the requests list')
            check(q("select status from service_requests where title='Two storey house design'") == 'pending', 'new request is stored as pending (never confirmed)')
            check(vis(c, 'not a confirmed booking'), 'customer is told a pending request is not a confirmed booking')
            check(q(f"select count(*) from notifications where type='request_new' and user_id='{USERS['pro1'][0]}'") == '1', 'professional received an in-app notification')

            pctx, p = new_page('pro1'); go(p, '/dashboard')
            check('/dashboard/professional' in p.url and vis(p, 'Awaiting your reply'), 'professional lands on the professional dashboard')
            check(p.get_by_role('link', name='Notifications').inner_text().strip().endswith('1'), 'professional sees an unread notification badge')
            go(p, '/dashboard/notifications'); check(vis(p, 'New service request'), 'notifications page lists the new-request notification')
            go(p, '/dashboard/professional/requests'); check(vis(p, 'Incoming (1)'), 'incoming tab counts the request')
            p.get_by_role('button', name='Ask for more information').click()
            check(vis(p, 'Please write what information you need.'), 'asking for information requires a message')
            p.get_by_label('Message to the customer').fill('What is the plot size?'); p.get_by_role('button', name='Ask for more information').click(); settle(p, 800)
            check(q("select status from service_requests where title='Two storey house design'") == 'more_info_required', 'professional can request more information')

            go(c, '/dashboard/customer/requests'); check(vis(c, 'More information required'), 'customer sees the request status change')
            c.get_by_label('Reply with the requested information').fill('The plot is 4 aana.'); c.get_by_role('button', name='Send reply').click(); settle(c, 800)
            check(q("select status from service_requests where title='Two storey house design'") == 'pending', 'customer reply returns the request to pending')
            go(p, '/dashboard/professional/requests'); p.get_by_role('button', name='Accept', exact=True).click(); settle(p, 800)
            check(q("select status from service_requests where title='Two storey house design'") == 'accepted', 'professional can accept')
            go(c, '/dashboard/customer/requests'); check(vis(c, 'accepted your request'), 'customer sees the accepted state')
            c.get_by_role('button', name='View details and history').click(); settle(c, 500)
            check(c.locator('main').inner_text().count('→') >= 3, 'status history shows every transition')
            check(q(f"select count(*) from request_status_history h join service_requests r on r.id=h.request_id where r.title='Two storey house design'") == '4', 'history rows recorded in the database')

            go(p, '/dashboard/professional/availability'); p.get_by_label('Current availability').select_option('busy'); settle(p, 800)
            check(q(f"select availability from professional_profiles where id='{PID['pro1']}'") == 'busy', 'availability change is saved')
            lab(p, 'Day').select_option('2'); p.get_by_role('button', name='Add hours').click(); settle(p, 800)
            check(q(f"select count(*) from professional_availability where professional_id='{PID['pro1']}'") == '2', 'weekly working hours can be added')
            # an invalid transition via the API is refused by the database
            r = pctx.request.post(f'{API}/rest/v1/rpc/update_request_status', headers={'apikey': ANON, 'Authorization': f'Bearer {token("pro1")}', 'Content-Type': 'application/json'},
                data={'p_request_id': q("select id from service_requests where title='Two storey house design'"), 'p_new_status': 'pending'})
            check(r.status >= 400, 'database refuses an invalid status change even when called directly')
            cctx.close(); pctx.close()
        flow('request workflow', request_workflow)

        # -------------------------------------------------------------- D · security through the real API
        def api_security():
            ctx, p = new_page('pro2'); go(p, '/dashboard')
            r = ctx.request.patch(f"{API}/rest/v1/professional_profiles?user_id=eq.{USERS['pro2'][0]}", headers={'apikey': ANON, 'Authorization': f'Bearer {token("pro2")}', 'Content-Type': 'application/json'}, data={'verification_status': 'verified'})
            check(r.status in (401, 403) and q(f"select verification_status from professional_profiles where id='{PID['pro2']}'") == 'pending_review', 'professional cannot set their own verification status via the API')
            r = ctx.request.post(f'{API}/rest/v1/user_roles', headers={'apikey': ANON, 'Authorization': f'Bearer {token("pro2")}', 'Content-Type': 'application/json'}, data={'user_id': USERS['pro2'][0], 'role': 'admin'})
            check(r.status in (401, 403) and q("select count(*) from user_roles where role='admin'") == '1', 'user cannot grant themselves admin via the API')
            r = ctx.request.get(f'{API}/rest/v1/service_requests?select=id', headers={'apikey': ANON, 'Authorization': f'Bearer {token("pro2")}'})
            check(r.status == 200 and r.json() == [], 'professional cannot read requests that were not sent to them')
            r = ctx.request.get(f'{API}/rest/v1/profiles?select=full_name', headers={'apikey': ANON, 'Authorization': f'Bearer {ANON}'})
            check(r.status in (401, 403), 'anonymous cannot read account profiles')
            go(p, '/dashboard/admin'); check(vis(p, 'No access'), 'professional cannot open the admin area')
            ctx.close()
        flow('api security', api_security)

        # -------------------------------------------------------------- E · admin verification
        def admin_flow():
            ctx, a = new_page('admin'); go(a, '/dashboard')
            check('/dashboard/admin' in a.url and vis(a, '1 profile(s) waiting for review'), 'admin lands on the admin dashboard and sees the pending count')
            check(a.locator('main').inner_text().count('19') >= 1, 'admin statistics come from live data (19 registered accounts)')
            go(a, '/dashboard/admin/verification'); check(vis(a, 'Chandra Pending'), 'verification queue lists the pending profile')
            a.get_by_role('button', name='Review').click(); settle(a, 700)
            check(vis(a, 'Joinery') and vis(a, 'Bhaktapur'), 'reviewer can inspect skills and service areas')
            a.locator('label', has_text='Reject').click(); a.get_by_role('button', name='Record decision').click()
            check(vis(a, 'Feedback is required for this decision.'), 'rejection requires feedback')
            a.locator('label', has_text='Approve').click(); a.get_by_label('Internal note (admins only)').fill('Checked references by phone.'); a.get_by_role('button', name='Record decision').click(); settle(a, 1000)
            check(q(f"select verification_status from professional_profiles where id='{PID['pro2']}'") == 'verified', 'admin approval sets the status to verified')
            check(q(f"select count(*) from notifications where type='verification_verified' and user_id='{USERS['pro2'][0]}'") == '1', 'professional is notified of the decision')
            check(q(f"select count(*) from verification_internal_notes where professional_id='{PID['pro2']}'") == '1', 'internal note stored')
            go(a, '/dashboard/admin/professionals'); check(a.locator('tr', has_text='Chandra Pending').get_by_text('Verified').is_visible(), 'admin professionals list shows the new status')
            go(a, '/dashboard/admin/customers'); check(vis(a, 'Sita Customer'), 'admin accounts list')
            go(a, '/dashboard/admin/requests'); check(vis(a, 'Two storey house design'), 'admin request overview')
            pctx, pp = new_page('pro2'); go(pp, '/dashboard/professional/verification')
            check(vis(pp, 'Verified') and q(f"select count(*) from verification_internal_notes where professional_id='{PID['pro2']}'") == '1', 'professional sees the verified status')
            r = pctx.request.get(f"{API}/rest/v1/verification_internal_notes?select=note", headers={'apikey': ANON, 'Authorization': f'Bearer {token("pro2")}'})
            check(r.status == 200 and r.json() == [], 'professional cannot read internal reviewer notes')
            actx, an = new_page(); go(an, '/professionals'); an.get_by_label('Search by name, profession, skill or area').fill('Carpenter'); settle(an, 1200)
            check(names(an) == ['Chandra Pending'], 'approved professional now appears in the public directory')
            ctx.close(); pctx.close(); actx.close()
        flow('admin verification', admin_flow)

        # -------------------------------------------------------------- F · professional profile wizard
        def wizard():
            ctx, p = new_page('pro4', {'intended_role': 'professional'}); go(p, '/dashboard/professional/profile?step=1')
            check(vis(p, 'My profile') and vis(p, '% complete'), 'wizard opens for a draft professional')
            p.get_by_role('button', name='Save and continue').click(); check(vis(p, 'Enter a valid phone number'), 'step 1 validates the phone number')
            p.get_by_label('Phone number').fill('9811111111'); p.get_by_role('button', name='Save and continue').click(); settle(p, 800)
            check(q(f"select phone from profiles where id='{USERS['pro4'][0]}'") == '9811111111' and 'step=2' in p.url, 'step 1 saves basic information and advances')
            p.get_by_role('button', name='Save and continue').click(); check(vis(p, 'Category is required.') and vis(p, 'Biography must be at least 30 characters.'), 'step 2 validates required fields')
            p.get_by_label('Professional category').select_option(label='Welders'); p.get_by_label('Professional title').fill('Structural Welder')
            p.get_by_label('Years of experience').fill('7'); p.get_by_label('Biography').fill('Seven years of structural steel welding on residential and small industrial projects.')
            lab(p, 'Skills').fill('Arc welding'); p.get_by_role('button', name='Add', exact=True).click(); settle(p, 800)
            check(q(f"select count(*) from professional_skills where professional_id='{PID['pro4']}'") == '1', 'skills are added immediately')
            p.get_by_role('button', name='Save and continue').click(); settle(p, 800)
            check(q(f"select title from professional_profiles where id='{PID['pro4']}'") == 'Structural Welder' and 'step=3' in p.url, 'step 2 saves professional details')
            p.get_by_label('Service district').select_option('Kathmandu'); p.get_by_role('button', name='Add', exact=True).click(); settle(p, 800)
            p.get_by_label('Nepali').check(); p.get_by_role('button', name='Save and continue').click(); settle(p, 800)
            check(q(f"select count(*) from professional_locations where professional_id='{PID['pro4']}'") == '1' and 'Nepali' in q(f"select languages from professional_profiles where id='{PID['pro4']}'"), 'step 3 saves locations and languages')
            p.get_by_role('button', name='Continue').click(); settle(p, 500)
            check(vis(p, 'Current status') and vis(p, 'Draft'), 'review step shows the draft status and checklist')

            uncertain_upload = {'once': True}
            fail_delete_once = {'once': True}
            def storage_mock(route):
                request = route.request
                endpoint = urllib.parse.unquote(request.url.split('/storage/v1/object/', 1)[-1].split('?', 1)[0])
                quote = lambda value: "'" + value.replace("'", "''") + "'"
                if request.method == 'POST' and endpoint.startswith('verification-docs/'):
                    object_path = endpoint.split('/', 1)[1]
                    owner = object_path.split('/', 1)[0]
                    exec_sql(f"insert into storage.objects (bucket_id, name, owner) values ('verification-docs', {quote(object_path)}, {quote(owner)})")
                    if uncertain_upload['once']:
                        uncertain_upload['once'] = False
                        route.fulfill(status=500, content_type='application/json', body=json.dumps({'message': 'Test-only lost upload response'}))
                        return
                    route.fulfill(status=200, content_type='application/json', body=json.dumps({'Key': f'verification-docs/{object_path}'}))
                elif request.method == 'POST' and endpoint == 'list/verification-docs':
                    folder = (request.post_data_json or {}).get('prefix', '').strip('/')
                    rows = q(f"select coalesce(json_agg(json_build_object('name', split_part(name, '/', 2)))::text, '[]') from storage.objects where bucket_id = 'verification-docs' and split_part(name, '/', 1) = {quote(folder)}")
                    route.fulfill(status=200, content_type='application/json', body=rows)
                elif request.method == 'DELETE' and endpoint == 'verification-docs':
                    if fail_delete_once['once']:
                        fail_delete_once['once'] = False
                        route.fulfill(status=500, content_type='application/json', body=json.dumps({'message': 'Test-only simulated delete failure'}))
                        return
                    for object_path in (request.post_data_json or {}).get('prefixes', []):
                        exec_sql(f"delete from storage.objects where bucket_id = 'verification-docs' and name = {quote(object_path)}")
                    route.fulfill(status=200, content_type='application/json', body='{}')
                else:
                    route.continue_()

            p.route('**/storage/v1/object/**', storage_mock)
            file_input = p.locator('input[type=file]')
            file_input.set_input_files({'name': 'license-one.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 one'})
            file_input.set_input_files({'name': 'license-two.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 two'})
            p.get_by_role('button', name='Remove license-one.pdf').wait_for()
            p.get_by_role('button', name='Remove license-two.pdf').wait_for()
            check(p.locator('li:has(button[aria-label="Remove license-one.pdf"]) span').count() == 1, 'each attachment renders its filename and status exactly once')
            check(p.get_by_role('button', name='Submit for review').is_disabled(), 'submission stays disabled until terms are accepted')
            p.get_by_text(re.compile(r'license-one\.pdf.*Upload status uncertain')).wait_for()
            p.get_by_text(re.compile(r'license-two\.pdf.*Attached')).wait_for()
            check(q(f"select count(*) from verification_document_drafts where professional_id='{PID['pro4']}'") == '2', 'concurrent uploads retain both draft references')
            p.get_by_label("I confirm the information in my profile is accurate").check()
            p.reload(); settle(p, 600)
            p.get_by_label("I confirm the information in my profile is accurate").check()
            check(p.get_by_role('button', name='Remove license-one.pdf').is_visible() and p.get_by_role('button', name='Remove license-two.pdf').is_visible(), 'draft document names persist after refresh')
            p.get_by_text(re.compile(r'license-one\.pdf.*Attached')).wait_for()
            check(p.locator('li:has(button[aria-label="Remove license-one.pdf"]) span').count() == 1, 'refresh still renders one filename/status row')
            p.get_by_role('button', name='Remove license-one.pdf').click(); settle(p, 500)
            p.get_by_text(re.compile(r'license-one\.pdf.*Removal pending')).wait_for()
            check(p.get_by_role('button', name='Submit for review').is_disabled(), 'submission is blocked while removal is pending after a failed delete')
            p.get_by_role('button', name='Remove license-one.pdf').click(); settle(p, 500)
            p.get_by_role('button', name='Remove license-one.pdf').wait_for(state='detached')
            check(q(f"select count(*) from verification_document_drafts where professional_id='{PID['pro4']}'") == '1' and q("select count(*) from storage.objects where bucket_id='verification-docs'") == '1', 'removal deletes only the selected draft object and reference')
            for i in range(3, 7):
                file_input.set_input_files({'name': f'license-{i}.pdf', 'mimeType': 'application/pdf', 'buffer': f'%PDF-1.4 {i}'.encode()})
                p.get_by_text(re.compile(fr'license-{i}\.pdf.*Attached')).wait_for()
            check(p.locator('button[aria-label^="Remove "]').count() == 5, 'five attachments can be retained and rendered')
            check(file_input.is_disabled(), 'the UI blocks a sixth attachment')

            submit = p.get_by_role('button', name='Submit for review')
            check(not submit.is_disabled(), 'submission becomes available after all documents are ready and terms are accepted')
            failed_submit = {'done': False}
            def fail_first_submit(route):
                if not failed_submit['done']:
                    failed_submit['done'] = True
                    route.fulfill(status=500, content_type='application/json', body=json.dumps({'code': 'P0001', 'message': 'Test-only simulated submission failure'}))
                else:
                    route.continue_()
            p.route('**/rest/v1/rpc/submit_for_verification', fail_first_submit)
            p.get_by_label("I confirm the information in my profile is accurate").check(); submit.click(); settle(p, 600)
            check(q(f"select count(*) from verification_document_drafts where professional_id='{PID['pro4']}'") == '5' and q("select count(*) from storage.objects where bucket_id='verification-docs'") == '5', 'failed submission retains all draft references and uploaded objects')
            p.reload(); settle(p, 600)
            check(p.locator('button[aria-label^="Remove "]').count() == 5, 'failed submission references recover after refresh')
            submit = p.get_by_role('button', name='Submit for review')
            p.get_by_label("I confirm the information in my profile is accurate").check(); submit.click(); settle(p, 1000)
            check(q(f"select verification_status from professional_profiles where id='{PID['pro4']}'") == 'pending_review', 'submitting moves the profile to pending review')
            check(q(f"select cardinality(document_paths) from verification_submissions where professional_id='{PID['pro4']}' order by submitted_at desc limit 1") == '5', 'successful submission associates all five existing object paths')
            check(q(f"select count(*) from verification_document_drafts where professional_id='{PID['pro4']}'") == '0' and q("select count(*) from storage.objects where bucket_id='verification-docs'") == '5', 'submission consumes drafts without deleting submitted review documents')
            check(q(f"select count(*) from notifications where type='verification_submitted' and user_id='{USERS['admin'][0]}'") >= '1', 'admins are notified of the submission')
            check(q(f"select count(*) from professional_directory where id='{PID['pro4']}'") == '0', 'a submitted-but-unreviewed profile stays out of the public directory')
            ctx.close()
        flow('profile wizard', wizard)

        # -------------------------------------------------------------- G · responsive layout (no horizontal overflow)
        def responsive():
            bad = []
            sets = [(None, ['/', '/professionals', '/professionals/' + PID['pro1'], '/login', '/register', '/forgot-password']),
                    ('cust', ['/dashboard/customer', '/dashboard/customer/requests', '/request-service']),
                    ('pro1', ['/dashboard/professional', '/dashboard/professional/profile?step=2', '/dashboard/professional/requests']),
                    ('admin', ['/dashboard/admin', '/dashboard/admin/verification', '/dashboard/admin/professionals'])]
            for key, paths in sets:
                for w in (360, 390, 768, 1024, 1440, 1920):
                    ctx, pg = new_page(key, width=w, height=900)
                    for path in paths:
                        go(pg, path)
                        if pg.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth'): bad.append(f'{path}@{w}')
                    ctx.close()
            check(not bad, 'no horizontal overflow on public, customer, professional and admin pages at 360–1920px' + (f' (overflow: {bad[:5]})' if bad else ''))
        flow('responsive', responsive)

        browser.close()

    check(not page_errors, f'no uncaught page errors ({page_errors[:2]})')
    check(not console_errors, f'no unexpected browser console errors ({sorted(set(console_errors))[:3]})')
finally:
    cleanup()

failed = [l for ok, l in results if not ok]
print(f'\n{len(results) - len(failed)} passed, {len(failed)} failed')
for l in failed: print('  FAILED:', l)
sys.exit(1 if failed else 0)

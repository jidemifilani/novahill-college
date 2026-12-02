#!/usr/bin/env node
/**
 * Route smoke test against a running server (default http://localhost:3000).
 *
 * Signs in through the real API as three seeded people (super admin, teacher,
 * student), then requests every page and checks the status code each role
 * should get. It exercises the proxy redirects, the server-side permission
 * checks and every page's data loading in one pass.
 *
 *   node scripts/smoke.mjs [baseUrl]
 *
 * Prints one line per check and a final VERDICT line; exits non-zero on any
 * failure, so it is safe to use in CI or a shell pipeline.
 */

const BASE = process.argv[2] ?? process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';
const STUDENT_PASSWORD = process.env.SEED_STUDENT_PASSWORD ?? 'Student!2026';

let failures = 0;
let checks = 0;

const cookieJar = () => {
  const jar = new Map();
  return {
    absorb(response) {
      for (const line of response.headers.getSetCookie?.() ?? []) {
        const [pair] = line.split(';');
        const index = pair.indexOf('=');
        const name = pair.slice(0, index).trim();
        const value = pair.slice(index + 1).trim();
        if (value === '') jar.delete(name);
        else jar.set(name, value);
      }
    },
    header() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    get(name) {
      return jar.get(name);
    },
  };
};

const request = async (jar, path, init = {}) => {
  const response = await fetch(`${BASE}${path}`, {
    redirect: 'manual',
    ...init,
    headers: { cookie: jar.header(), ...(init.headers ?? {}) },
  });
  jar.absorb(response);
  return response;
};

const signIn = async (path, body) => {
  const jar = cookieJar();
  await request(jar, '/privacy');
  const token = jar.get('ecom_csrf');
  const response = await request(jar, path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE, 'x-csrf-token': token ?? '' },
    body: JSON.stringify(body),
  });
  if (response.status !== 200) {
    console.log(`FAIL sign-in ${path} -> ${response.status} ${await response.text()}`);
    failures += 1;
  }
  return jar;
};

const expect = async (label, jar, path, expected) => {
  checks += 1;
  const started = Date.now();
  let status;
  try {
    const response = await request(jar, path);
    status = response.status;
    const body = status === 200 ? await response.text() : '';
    // A rendered error boundary still returns 200 in some cases; catch it too.
    if (status === 200 && /Something went wrong on our side|Unhandled server error/.test(body)) status = 'error-page';
  } catch (error) {
    status = `network: ${error.message}`;
  }
  const ok = Array.isArray(expected) ? expected.includes(status) : status === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} [${label}] ${path} -> ${status}${ok ? '' : ` (expected ${expected})`} ${Date.now() - started}ms`);
};

const PUBLIC = ['/', '/about', '/academics', '/admissions', '/admissions/apply', '/admissions/status', '/student-life', '/news', '/news/waec-2026-results-96-percent-credits', '/events', '/contact', '/contact?topic=VISIT', '/privacy', '/app', '/app/students', '/app/staff', '/app-manifest/parents', '/app-manifest/students', '/app-manifest/staff', '/staff/login', '/staff/forgot-password', '/staff/reset-password', '/portal/login', '/api/health'];
const ADMIN = ['/admin', '/admin/admissions', '/admin/admissions?status=SUBMITTED', '/admin/messages', '/admin/whatsapp', '/admin/whatsapp/try', '/admin/whatsapp/settings', '/admin/privacy', '/admin/students', '/admin/students/new', '/admin/results', '/admin/academics', '/admin/announcements', '/admin/news', '/admin/news/new', '/admin/events', '/admin/events/new', '/admin/fees', '/admin/staff', '/admin/staff/new', '/admin/roles', '/admin/audit', '/admin/settings', '/admin/content', '/admin/content/home', '/admin/content-settings', '/admin/pictures', '/admin/media', '/admin/site-theme', '/admin/account', '/admin/no-access'];

const main = async () => {
  const anonymous = cookieJar();
  for (const path of PUBLIC) await expect('public', anonymous, path, 200);
  await expect('public', anonymous, '/news/no-such-story', 404);
  await expect('public', anonymous, '/admin', 307);
  await expect('public', anonymous, '/portal', 307);

  const admin = await signIn('/api/auth/staff/login', { email: 'admin@novahill.example', password: STAFF_PASSWORD });
  for (const path of ADMIN) await expect('super admin', admin, path, 200);

  // Detail pages reached through ids discovered from the list pages.
  const html = await (await request(admin, '/admin/admissions')).text();
  const applicationId = /\/admin\/admissions\/([0-9a-f-]{36})/.exec(html)?.[1];
  if (applicationId) await expect('super admin', admin, `/admin/admissions/${applicationId}`, 200);
  const studentsHtml = await (await request(admin, '/admin/students')).text();
  const studentId = /\/admin\/students\/([0-9a-f-]{36})/.exec(studentsHtml)?.[1];
  if (studentId) await expect('super admin', admin, `/admin/students/${studentId}`, 200);
  const resultsHtml = await (await request(admin, '/admin/results')).text();
  const sheet = /\/admin\/results\/sheet\?classId=([0-9a-f-]{36})&amp;subjectId=([0-9a-f-]{36})&amp;termId=([0-9a-f-]{36})/.exec(resultsHtml);
  if (sheet) {
    await expect('super admin', admin, `/admin/results/sheet?classId=${sheet[1]}&subjectId=${sheet[2]}&termId=${sheet[3]}`, 200);
    await expect('super admin', admin, `/admin/results/class?classId=${sheet[1]}&termId=${sheet[3]}`, 200);
  } else {
    failures += 1;
    console.log('FAIL could not find a score sheet link on /admin/results');
  }
  const rolesHtml = await (await request(admin, '/admin/roles')).text();
  const roleId = /\/admin\/roles\/([0-9a-f-]{36})/.exec(rolesHtml)?.[1];
  if (roleId) await expect('super admin', admin, `/admin/roles/${roleId}`, 200);
  await expect('super admin', admin, '/admin/admissions/not-a-uuid', 404);
  await expect('super admin', admin, '/api/admin/students/export', 200);

  const teacher = await signIn('/api/auth/staff/login', { email: 'k.adeyemi@novahill.example', password: STAFF_PASSWORD });
  await expect('teacher', teacher, '/admin', 200);
  await expect('teacher', teacher, '/admin/results', 200);
  for (const path of ['/admin/admissions', '/admin/staff', '/admin/roles', '/admin/audit', '/admin/settings', '/admin/fees', '/admin/site-theme', '/admin/content-settings', '/admin/pictures', '/admin/whatsapp', '/admin/whatsapp/settings']) {
    await expect('teacher', teacher, path, 307);
  }
  await expect('teacher', teacher, '/api/admin/students/export', 403);

  const student = await signIn('/api/auth/student/login', { admissionNumber: 'NHC/2026/0001', password: STUDENT_PASSWORD });
  await expect('student', student, '/portal', 200);
  await expect('student', student, '/portal/account', 200);
  const portalHtml = await (await request(student, '/portal')).text();
  const termId = /\/portal\/results\/([0-9a-f-]{36})/.exec(portalHtml)?.[1];
  if (termId) await expect('student', student, `/portal/results/${termId}`, 200);
  else {
    failures += 1;
    console.log('FAIL the student portal lists no published report');
  }
  await expect('student', student, '/admin', 307);

  console.log(`\n${checks} checks, ${failures} failure(s)`);
  console.log(failures === 0 ? '== VERDICT: PASS' : `== VERDICT: FAILED - ${failures} failure(s)`);
  process.exit(failures === 0 ? 0 : 1);
};

main().catch((error) => {
  console.log(`== VERDICT: FAILED - ${error.message}`);
  process.exit(1);
});

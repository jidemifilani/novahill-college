/**
 * Permission catalogue: the single source of truth for authorization.
 *
 * Permissions are declared here, seeded into `permissions`, and granted to
 * roles through `role_permissions`. Keys are `<resource>.<action>` and are
 * stable forever once released: rename the description, never the key.
 *
 * 55 permissions (CLAUDE.md section 6). Every key is enforced by at least one
 * server-side `requirePermission()` call; tests/unit/rbac.test.ts checks the
 * count and that each preset only grants keys that exist.
 *
 * No server-only imports: the admin UI uses this file to hide controls a user
 * cannot use. That is cosmetic. Every mutation is re-checked on the server.
 */

export type PermissionGroup =
  | 'Dashboard'
  | 'Admissions'
  | 'Messages'
  | 'Website'
  | 'Portal'
  | 'Students'
  | 'Academics'
  | 'Results'
  | 'Teaching'
  | 'Fees'
  | 'Operations'
  | 'Staff access'
  | 'System';

type PermissionDefinition = { readonly group: PermissionGroup; readonly description: string };

export const PERMISSIONS = {
  'dashboard.view': { group: 'Dashboard', description: 'See the dashboard and its figures' },

  'application.read': { group: 'Admissions', description: 'View admission applications' },
  'application.update': {
    group: 'Admissions',
    description: 'Move applications through review and add notes',
  },
  'application.delete': { group: 'Admissions', description: 'Archive applications' },
  'application.export': { group: 'Admissions', description: 'Download applications as CSV' },
  'application.enroll': {
    group: 'Admissions',
    description: 'Enrol an admitted applicant as a student',
  },

  'message.read': { group: 'Messages', description: 'Read contact-form messages' },
  'message.update': {
    group: 'Messages',
    description: 'Mark messages read or resolved and add notes',
  },
  'message.delete': { group: 'Messages', description: 'Archive messages' },
  'notification.read': {
    group: 'Messages',
    description: 'See the WhatsApp, SMS and email notifications the school has sent',
  },

  'whatsapp.reply': {
    group: 'Messages',
    description: 'Read and answer WhatsApp chats, and try the WhatsApp bot',
  },
  'whatsapp.configure': {
    group: 'Messages',
    description: 'Connect WhatsApp, enter its keys and change how the bot answers',
  },

  'news.read': { group: 'Website', description: 'View news posts, including drafts' },
  'news.create': { group: 'Website', description: 'Write news posts' },
  'news.update': { group: 'Website', description: 'Edit news posts' },
  'news.publish': { group: 'Website', description: 'Publish and unpublish news posts' },
  'news.delete': { group: 'Website', description: 'Archive news posts' },
  'event.read': { group: 'Website', description: 'View calendar events, including hidden ones' },
  'event.create': { group: 'Website', description: 'Add calendar events' },
  'event.update': { group: 'Website', description: 'Edit calendar events' },
  'event.delete': { group: 'Website', description: 'Remove calendar events' },
  'gallery.manage': {
    group: 'Website',
    description: 'Create photo albums, upload photos and publish them',
  },
  'testimonial.manage': {
    group: 'Website',
    description: 'Add and publish parent and alumni testimonials',
  },
  'exam_result.manage': {
    group: 'Website',
    description: 'Publish yearly WAEC, NECO and BECE results',
  },
  'content.manage': {
    group: 'Website',
    description: 'Edit website pages, slideshows and pictures, and the media library',
  },
  'theme.manage': {
    group: 'Website',
    description: 'Change the site theme: colours, fonts, shape, light or dark, and the logo',
  },
  'newsletter.manage': {
    group: 'Website',
    description: 'Write and send the termly email newsletter, and see subscriber numbers',
  },
  'alumni.manage': {
    group: 'Website',
    description: 'Approve alumni sign-ups, publish their stories and download the alumni list',
  },

  'announcement.read': { group: 'Portal', description: 'View student portal announcements' },
  'announcement.create': {
    group: 'Portal',
    description: 'Post announcements to the student portal',
  },
  'announcement.update': { group: 'Portal', description: 'Edit portal announcements' },
  'announcement.delete': { group: 'Portal', description: 'Remove portal announcements' },

  'student.read': { group: 'Students', description: 'View student records' },
  'student.create': { group: 'Students', description: 'Add students' },
  'student.update': { group: 'Students', description: 'Edit student records and class placement' },
  'student.delete': { group: 'Students', description: 'Archive student records' },
  'student.reset_password': { group: 'Students', description: "Reset a student's portal password" },
  'student.export': { group: 'Students', description: 'Download the student register as CSV' },
  'student.promote': {
    group: 'Students',
    description: 'Move every class up at the end of a session, and undo the last promotion',
  },
  'safeguarding.manage': {
    group: 'Students',
    description:
      'Read and act on confidential safeguarding concerns (the designated safeguarding lead)',
  },
  'guardian.manage': {
    group: 'Students',
    description: 'Invite parents to the parent portal and link them to their children',
  },

  'academic.read': {
    group: 'Academics',
    description: 'View sessions, terms, classes and subjects',
  },
  'class.manage': { group: 'Academics', description: 'Create and edit classes and form teachers' },
  'subject.manage': { group: 'Academics', description: 'Create and edit subjects' },
  'term.manage': {
    group: 'Academics',
    description: 'Create sessions and terms and set the current term',
  },
  'assignment.manage': {
    group: 'Academics',
    description: 'Assign teachers to subjects and classes',
  },

  'result.read': { group: 'Results', description: 'View score sheets and report cards' },
  'result.enter': {
    group: 'Results',
    description: 'Enter scores for the classes and subjects you teach',
  },
  'result.enter_any': { group: 'Results', description: 'Enter scores for any class and subject' },
  'result.publish': {
    group: 'Results',
    description: 'Publish and withdraw term results for a class',
  },
  'result.export': { group: 'Results', description: 'Download score sheets as CSV' },
  'result_pin.manage': {
    group: 'Results',
    description: 'Set the result-checker PIN price, issue PINs for cash payments and revoke PINs',
  },
  'report.comment': {
    group: 'Results',
    description:
      'Write report-card remarks, ratings and attendance (form teachers for their class; the principal remark needs result.publish)',
  },

  'attendance.mark': {
    group: 'Teaching',
    description: 'Take the daily register for your own form class',
  },
  'attendance.manage': {
    group: 'Teaching',
    description: "Take any class's register and see attendance across the school",
  },
  'timetable.manage': { group: 'Teaching', description: 'Build and change class timetables' },
  'homework.manage': {
    group: 'Teaching',
    description: 'Set homework for the classes and subjects you teach',
  },
  'lesson_note.write': { group: 'Teaching', description: 'Write and submit weekly lesson notes' },
  'lesson_note.review': {
    group: 'Teaching',
    description: 'Approve lesson notes, or return them with comments',
  },
  'fee.manage': { group: 'Fees', description: 'Edit the published fee schedule' },
  'invoice.read': {
    group: 'Fees',
    description: 'See invoices, payments, receipts and who owes what',
  },
  'invoice.issue': {
    group: 'Fees',
    description: 'Issue and cancel term invoices, and send fee reminders',
  },
  'payment.record': {
    group: 'Fees',
    description: 'Record bank transfers, cash and POS payments and issue receipts',
  },

  'user.read': { group: 'Staff access', description: 'View staff accounts' },
  'user.create': { group: 'Staff access', description: 'Create staff accounts' },
  'user.update': { group: 'Staff access', description: 'Edit staff details and suspend accounts' },
  'user.delete': { group: 'Staff access', description: 'Archive staff accounts' },
  'user.assign_roles': { group: 'Staff access', description: 'Grant or revoke roles' },
  'user.reset_password': {
    group: 'Staff access',
    description: "Force a reset of a staff member's password",
  },
  'user.revoke_sessions': {
    group: 'Staff access',
    description: 'Sign a staff member out of every device',
  },
  'user.unlock': { group: 'Staff access', description: 'Clear a sign-in lockout early' },
  'user.reset_mfa': {
    group: 'Staff access',
    description: "Clear a staff member's two-factor sign-in after a lost phone",
  },
  'career.manage': {
    group: 'Staff access',
    description: 'Advertise vacancies on the careers page and read job applications and CVs',
  },
  'role.read': { group: 'Staff access', description: 'View roles and their permissions' },
  'role.create': { group: 'Staff access', description: 'Create roles' },
  'role.update': { group: 'Staff access', description: "Change a role's permissions" },
  'role.delete': { group: 'Staff access', description: 'Delete custom roles' },

  'audit.read': { group: 'System', description: 'Read the audit log' },
  'audit.export': { group: 'System', description: 'Download the audit log as CSV' },
  'setting.read': { group: 'System', description: 'View the school profile and website settings' },
  'setting.update': {
    group: 'System',
    description: 'Edit the school profile and website settings',
  },
  'privacy.manage': {
    group: 'System',
    description: 'See what the data-retention clean-up will remove and run it',
  },
  'transport.manage': {
    group: 'Operations',
    description: 'Publish school bus routes, stops and fees, and assign students to stops',
  },
  'pickup.check': {
    group: 'Operations',
    description: 'Look up who may collect a student at the gate (each look-up is logged)',
  },
  'pickup.manage': {
    group: 'Operations',
    description: "Add or remove the adults allowed to collect a student, on a parent's behalf",
  },
  'club.manage': {
    group: 'Operations',
    description: 'Create clubs and societies, open or close sign-up, and see member lists',
  },
  'backup.manage': {
    group: 'System',
    description:
      "Create and download backups of the school's records (every student, result and payment)",
  },
  'payment.configure': {
    group: 'Fees',
    description: 'Switch online payment providers on or off and enter their API keys',
  },
} as const satisfies Record<string, PermissionDefinition>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export const isPermissionKey = (value: string): value is PermissionKey =>
  Object.prototype.hasOwnProperty.call(PERMISSIONS, value);

export const splitPermission = (key: PermissionKey): { resource: string; action: string } => {
  const [resource = key, action = ''] = key.split('.');
  return { resource, action };
};

export const PERMISSION_GROUPS: PermissionGroup[] = [
  'Dashboard',
  'Admissions',
  'Messages',
  'Website',
  'Portal',
  'Students',
  'Academics',
  'Results',
  'Teaching',
  'Fees',
  'Operations',
  'Staff access',
  'System',
];

// ── Built-in roles ──────────────────────────────────────────────────────────

export const SUPER_ADMIN_ROLE_KEY = 'super_admin';

export type RolePreset = {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  /** Lower number = more authority. Blocks privilege escalation. */
  readonly level: number;
  readonly isSystem: boolean;
  readonly permissions: readonly PermissionKey[] | 'all';
};

// Payment keys decide where the school's money goes, and WhatsApp keys let
// their holder speak as the school: Super Admin only.
const PRINCIPAL_PERMISSIONS = ALL_PERMISSION_KEYS.filter(
  (key) =>
    key !== 'role.create' &&
    key !== 'role.update' &&
    key !== 'role.delete' &&
    key !== 'payment.configure' &&
    key !== 'whatsapp.configure',
);

const ADMISSIONS_PERMISSIONS = [
  'dashboard.view',
  'application.read',
  'application.update',
  'application.export',
  'application.enroll',
  'message.read',
  'message.update',
  'whatsapp.reply',
  'student.read',
  'student.create',
  'guardian.manage',
  'academic.read',
  'event.read',
  'notification.read',
] as const satisfies readonly PermissionKey[];

const EXAMS_PERMISSIONS = [
  'dashboard.view',
  'student.read',
  'student.create',
  'student.update',
  'student.reset_password',
  'student.export',
  'guardian.manage',
  'academic.read',
  'class.manage',
  'subject.manage',
  'term.manage',
  'assignment.manage',
  'result.read',
  'result.enter',
  'result.enter_any',
  'result.publish',
  'result.export',
  'report.comment',
  'result_pin.manage',
  'student.promote',
  'attendance.manage',
  'club.manage',
  'pickup.check',
  'pickup.manage',
  'timetable.manage',
  'exam_result.manage',
  'announcement.read',
  'announcement.create',
  'announcement.update',
  'announcement.delete',
] as const satisfies readonly PermissionKey[];

const COMMUNICATIONS_PERMISSIONS = [
  'dashboard.view',
  'message.read',
  'message.update',
  'message.delete',
  'whatsapp.reply',
  'notification.read',
  'news.read',
  'news.create',
  'news.update',
  'news.publish',
  'news.delete',
  'event.read',
  'event.create',
  'event.update',
  'event.delete',
  'gallery.manage',
  'testimonial.manage',
  'content.manage',
  'theme.manage',
  'alumni.manage',
  'newsletter.manage',
  'announcement.read',
  'announcement.create',
  'announcement.update',
] as const satisfies readonly PermissionKey[];

const BURSAR_PERMISSIONS = [
  'dashboard.view',
  'student.read',
  'academic.read',
  'application.read',
  'fee.manage',
  'invoice.read',
  'invoice.issue',
  'payment.record',
  'result_pin.manage',
  'transport.manage',
  'notification.read',
] as const satisfies readonly PermissionKey[];

const TEACHER_PERMISSIONS = [
  'dashboard.view',
  'student.read',
  'academic.read',
  'result.read',
  'result.enter',
  'report.comment',
  'attendance.mark',
  'homework.manage',
  'lesson_note.write',
  'announcement.read',
  'announcement.create',
  // Class teachers often release children at the end of the day.
  'pickup.check',
] as const satisfies readonly PermissionKey[];

// Gate and security staff: the pickup list and nothing else.
const GATE_PERMISSIONS = ['pickup.check'] as const satisfies readonly PermissionKey[];

const HEAD_OF_DEPARTMENT_PERMISSIONS = [
  ...TEACHER_PERMISSIONS,
  'lesson_note.review',
] as const satisfies readonly PermissionKey[];

export const ROLE_PRESETS: readonly RolePreset[] = [
  {
    key: SUPER_ADMIN_ROLE_KEY,
    name: 'Super Admin',
    description: 'Unrestricted access, including role definitions. Cannot be deleted.',
    level: 0,
    isSystem: true,
    permissions: 'all',
  },
  {
    key: 'principal',
    name: 'Principal',
    description: 'Runs the school day to day: everything except changing role definitions.',
    level: 10,
    isSystem: true,
    permissions: PRINCIPAL_PERMISSIONS,
  },
  {
    key: 'exams_officer',
    name: 'Exams & Records Officer',
    description:
      'Owns the academic structure, student records, score entry and result publication.',
    level: 30,
    isSystem: true,
    permissions: EXAMS_PERMISSIONS,
  },
  {
    key: 'admissions_officer',
    name: 'Admissions Officer',
    description: 'Reviews applications, schedules entrance exams and enrols admitted students.',
    level: 30,
    isSystem: true,
    permissions: ADMISSIONS_PERMISSIONS,
  },
  {
    key: 'communications',
    name: 'Communications Officer',
    description: 'Runs the website news and calendar, the contact inbox and portal notices.',
    level: 40,
    isSystem: true,
    permissions: COMMUNICATIONS_PERMISSIONS,
  },
  {
    key: 'bursar',
    name: 'Bursar',
    description: 'Issues invoices, records and checks payments, and chases balances.',
    level: 40,
    isSystem: true,
    permissions: BURSAR_PERMISSIONS,
  },
  {
    key: 'head_of_department',
    name: 'Head of Department',
    description: 'Teaches, and reviews the weekly lesson notes of their department.',
    level: 45,
    isSystem: true,
    permissions: HEAD_OF_DEPARTMENT_PERMISSIONS,
  },
  {
    key: 'gate_security',
    name: 'Gate & Security',
    description: 'Checks who may collect each student at dismissal. Sees nothing else.',
    level: 60,
    isSystem: true,
    permissions: GATE_PERMISSIONS,
  },
  {
    key: 'teacher',
    name: 'Teacher',
    description: 'Enters scores for assigned subjects and posts notices to the portal.',
    level: 50,
    isSystem: true,
    permissions: TEACHER_PERMISSIONS,
  },
];

export const resolvePresetPermissions = (preset: RolePreset): PermissionKey[] =>
  preset.permissions === 'all' ? [...ALL_PERMISSION_KEYS] : [...preset.permissions];

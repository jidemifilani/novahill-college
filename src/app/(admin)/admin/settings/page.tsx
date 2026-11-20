import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { getSchoolProfile } from '@/server/settings-service';

import { SettingsForm } from './settings-form';

export const metadata: Metadata = { title: 'School settings' };

export default async function SettingsPage() {
  const user = await requireStaffPermission('setting.read');
  const profile = await getSchoolProfile();
  return (
    <>
      <AdminPageHeader
        title="School settings"
        description="The details the website shows on every page."
      />
      <SettingsForm defaults={profile} canEdit={can(user, 'setting.update')} />
    </>
  );
}

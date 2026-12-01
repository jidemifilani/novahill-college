import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isProduction } from '@/lib/env';

import { Practice } from './practice';

export const metadata: Metadata = { title: 'Try the WhatsApp bot' };

/** The real bot, answering in the staff area instead of on WhatsApp. */
export default async function TryWhatsAppPage() {
  await requireStaffPermission('whatsapp.reply');
  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/whatsapp', label: 'WhatsApp' }}
        title="Try the bot"
        description="Write to the bot as a parent would. Nothing is sent to WhatsApp, and only you see this chat."
      />
      <Practice allowPhone={!isProduction} />
    </>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert, CircleCheck, CircleX, Info, type LucideIcon } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { cn } from '@/lib/utils';
import { runLaunchChecks, type CheckStatus } from '@/server/launch-service';

export const metadata: Metadata = { title: 'Launch checklist' };

const STATUS: Record<
  CheckStatus,
  {
    icon: LucideIcon;
    label: string;
    tone: 'success' | 'warning' | 'danger' | 'neutral';
    iconClass: string;
  }
> = {
  fail: { icon: CircleX, label: 'Must fix', tone: 'danger', iconClass: 'text-danger' },
  warn: { icon: CircleAlert, label: 'Should fix', tone: 'warning', iconClass: 'text-warning' },
  info: { icon: Info, label: 'Optional', tone: 'neutral', iconClass: 'text-muted' },
  ok: { icon: CircleCheck, label: 'Done', tone: 'success', iconClass: 'text-success' },
};

const ORDER: CheckStatus[] = ['fail', 'warn', 'info', 'ok'];

export default async function LaunchChecklistPage() {
  const user = await requireStaffPermission('setting.read');
  const checks = await runLaunchChecks(actorFromUser(user));
  const sorted = [...checks].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const counts = ORDER.map((status) => ({
    status,
    count: checks.filter((check) => check.status === status).length,
  }));
  const blocking = checks.filter((check) => check.status === 'fail').length;

  return (
    <>
      <AdminPageHeader
        title="Launch checklist"
        description="Live checks of the configuration and data. Work down the list before the site goes public, and come back after any change to the deployment."
      />
      <Card className="mb-4 flex flex-wrap items-center gap-3" aria-live="polite">
        <p className="text-fg font-semibold">
          {blocking > 0
            ? `${blocking} item${blocking === 1 ? '' : 's'} must be fixed before launch.`
            : 'Nothing is blocking launch.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {counts
            .filter((entry) => entry.count > 0)
            .map((entry) => (
              <Badge key={entry.status} tone={STATUS[entry.status].tone}>
                {entry.count} {STATUS[entry.status].label.toLowerCase()}
              </Badge>
            ))}
        </div>
      </Card>
      <ul className="flex flex-col gap-3">
        {sorted.map((check) => {
          const meta = STATUS[check.status];
          const Icon = meta.icon;
          return (
            <li key={check.id}>
              <Card className="flex gap-4">
                <Icon
                  aria-hidden
                  size={24}
                  strokeWidth={1.75}
                  className={cn('mt-0.5 shrink-0', meta.iconClass)}
                />
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-fg font-semibold">{check.title}</h2>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </div>
                  <p className="text-muted text-sm">{check.detail}</p>
                  {check.status !== 'ok' && check.fix ? (
                    <p className="text-fg text-sm">
                      <span className="font-semibold">How to fix: </span>
                      {check.fix}{' '}
                      {check.href ? (
                        <Link href={check.href} className="text-accent-text underline">
                          Open
                        </Link>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

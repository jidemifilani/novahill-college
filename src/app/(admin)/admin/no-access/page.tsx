import Link from 'next/link';
import { Lock } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';

export const metadata = { title: 'No access' };

export default function NoAccessPage() {
  return (
    <Card className="mx-auto mt-10 max-w-xl">
      <h1 className="sr-only">No access</h1>
      <EmptyState
        icon={Lock}
        title="Your account does not include this area"
        action={
          <Link href="/admin" className={buttonClasses('secondary', 'md')}>
            Back to the dashboard
          </Link>
        }
      >
        Access is set by your role. If you need this for your work, ask the principal or the ICT
        administrator to update your role.
      </EmptyState>
    </Card>
  );
}

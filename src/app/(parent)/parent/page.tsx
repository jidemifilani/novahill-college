import type { Metadata } from 'next';
import { ArrowRight, UsersRound } from 'lucide-react';

import { InstallCard } from '@/components/site/install-card';
import { IntentLink } from '@/components/site/intent-link';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow } from '@/components/ui/surface';
import { APP_AREAS, appName } from '@/lib/app-areas';
import { requireParentPage } from '@/lib/auth/guards';
import { TERM_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { getCurrentTerm } from '@/server/academic-service';
import { balancesForStudents } from '@/server/billing-service';
import { listChildrenForParent } from '@/server/parent-service';
import { listPublishedTermsForStudent } from '@/server/result-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Parent portal' };

export default async function ParentHome() {
  const guardian = await requireParentPage();
  const [children, current, school] = await Promise.all([
    listChildrenForParent(guardian),
    getCurrentTerm(),
    getSchoolProfile(),
  ]);
  const [latest, balances] = await Promise.all([
    Promise.all(
      children.map(async (child) => (await listPublishedTermsForStudent(child.id))[0] ?? null),
    ),
    balancesForStudents(children.map((child) => child.id)),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <div className="rise-in flex flex-col gap-3">
        <Eyebrow>
          {current ? `${TERM_LABEL[current.name]}, ${current.session.name}` : 'Parent portal'}
        </Eyebrow>
        <h1 className="text-headline text-fg">Hello, {guardian.firstName}</h1>
        <p className="text-muted">
          {children.length === 1
            ? 'Everything about your child at school, in one place.'
            : 'Choose a child to see their report cards and school notices.'}
        </p>
      </div>

      {children.length === 0 ? (
        <Card>
          <EmptyState icon={UsersRound} title="No children linked yet">
            Your account is ready, but no child is linked to it. Please ask the school office to
            link your child, quoting their admission number.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {children.map((child, index) => {
            const report = latest[index];
            return (
              <li key={child.id}>
                <IntentLink
                  href={`/parent/children/${child.id}`}
                  className="group focus-visible:ring-accent block h-full rounded-lg outline-none focus-visible:ring-2"
                >
                  <Card
                    holo
                    className="press group-hover:border-line-strong flex h-full flex-col gap-3 transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{child.relationship}</Badge>
                      {child.status !== 'ACTIVE' ? (
                        <Badge tone="warning">{child.status.toLowerCase()}</Badge>
                      ) : null}
                      {(balances.get(child.id) ?? 0) > 0 ? (
                        <Badge tone="warning">{formatNaira(balances.get(child.id) ?? 0)} due</Badge>
                      ) : null}
                    </div>
                    <h2 className="text-title text-fg">
                      {child.firstName} {child.lastName}
                    </h2>
                    <p className="text-muted text-sm">
                      {child.class?.name ?? 'No class yet'} · {child.admissionNumber}
                    </p>
                    <p className="text-fg mt-auto flex items-center justify-between gap-2 text-sm font-medium">
                      {report ? `Latest report: ${report.label}` : 'No published report yet'}
                      <ArrowRight
                        aria-hidden
                        size={20}
                        strokeWidth={1.75}
                        className="text-accent-text transition-transform group-hover:translate-x-1"
                      />
                    </p>
                  </Card>
                </IntentLink>
              </li>
            );
          })}
        </ul>
      )}
      <InstallCard name={appName(school.shortName, 'parents')} page={APP_AREAS.parents.page} />
    </div>
  );
}

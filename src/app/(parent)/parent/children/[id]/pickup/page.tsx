import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Bus, UserCheck } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow } from '@/components/ui/surface';
import { requireParentOfPage } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { formatDate } from '@/lib/utils';
import { listChildrenForParent } from '@/server/parent-service';
import { MAX_PICKUP_CONTACTS, listPickupForParent } from '@/server/pickup-service';
import { busForStudent } from '@/server/transport-service';

import { PickupForm } from '@/components/pickup/pickup-form';

export const metadata: Metadata = { title: 'Pickup list' };

/** Who may collect this child from school, as the gate staff will see it. */
export default async function PickupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const guardian = await requireParentOfPage(id);
  const child = (await listChildrenForParent(guardian)).find((entry) => entry.id === id);
  if (!child) notFound();
  const [contacts, bus] = await Promise.all([
    listPickupForParent(guardian, child.id),
    busForStudent(child.id),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link
          href={`/parent/children/${child.id}`}
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> {child.firstName}
        </Link>
        <Eyebrow>Pickup list</Eyebrow>
        <h1 className="text-headline text-fg">Who may collect {child.firstName}</h1>
        <p className="text-muted max-w-2xl">
          Gate staff check this list before letting {child.firstName} leave with anyone other than
          you. Add relatives, drivers or friends who sometimes do the school run. A photo helps the
          gate recognise them; only school staff can see it.
        </p>
      </div>

      {bus ? (
        <Card className="flex items-start gap-3">
          <Bus
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="text-accent-text mt-0.5 shrink-0"
          />
          <p className="text-fg">
            {child.firstName} rides bus <span className="font-semibold">{bus.route.code}</span> (
            {bus.route.name}) from <span className="font-semibold">{bus.name}</span>: picked up at{' '}
            {bus.pickupTime}, dropped off at {bus.dropoffTime}.
          </p>
        </Card>
      ) : null}

      <section aria-labelledby="list-heading" className="flex flex-col gap-3">
        <h2 id="list-heading" className="text-title text-fg">
          On the list ({contacts.length} of {MAX_PICKUP_CONTACTS})
        </h2>
        {contacts.length === 0 ? (
          <Card>
            <EmptyState icon={UserCheck} title="Only you and the school's records">
              Right now the gate will only release {child.firstName} to the parents on the school
              record. Add anyone else who may collect them.
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {contacts.map((contact) => (
              <li key={contact.id}>
                <Card className="flex h-full flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-fg font-semibold">{contact.fullName}</span>
                    <Badge tone="neutral">{contact.relationship}</Badge>
                    {contact.photoFileId ? <Badge tone="success">Photo added</Badge> : null}
                  </div>
                  <p className="text-muted text-sm">
                    {contact.phone}
                    {contact.idNote ? ` · ${contact.idNote}` : ''}
                  </p>
                  <p className="text-muted text-sm">
                    {contact.validUntil ? `Until ${formatDate(contact.validUntil)}` : 'No end date'}
                  </p>
                  <div>
                    <ApiAction
                      endpoint={`/api/parent/pickup/contacts/${contact.id}`}
                      method="DELETE"
                      success="Removed from the list"
                      variant="ghost"
                      confirm={{
                        title: `Remove ${contact.fullName}?`,
                        description: `The gate will no longer release ${child.firstName} to them.`,
                        confirmLabel: 'Remove',
                        tone: 'danger',
                      }}
                    >
                      Remove
                    </ApiAction>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {contacts.length < MAX_PICKUP_CONTACTS ? (
        <Card as="section" aria-labelledby="add-heading" className="flex max-w-2xl flex-col gap-4">
          <h2 id="add-heading" className="text-title text-fg">
            Add someone
          </h2>
          <PickupForm studentId={child.id} />
        </Card>
      ) : null}
    </div>
  );
}

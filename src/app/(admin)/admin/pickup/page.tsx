import type { Metadata } from 'next';
import Link from 'next/link';
import { Phone, Search, ShieldAlert, UserCheck } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { StudentPhoto } from '@/components/admin/student-photo';
import { Button } from '@/components/ui/button';
import { EmptyState, InlineAlert } from '@/components/ui/feedback';
import { Input } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { can } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import { pickupListForStaff, searchStudentsForPickup } from '@/server/pickup-service';

import { PickupForm } from '@/components/pickup/pickup-form';

export const metadata: Metadata = { title: 'Pickup check' };

/**
 * The gate: find a student, see everyone who may collect them, with photos.
 * Each list opened is recorded in the audit log.
 */
export default async function PickupCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; student?: string }>;
}) {
  const user = await requireStaffPermission('pickup.check');
  const actor = actorFromUser(user);
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 60) ?? '';
  const [matches, list] = await Promise.all([
    q && !params.student ? searchStudentsForPickup(actor, q) : [],
    isUuid(params.student) ? pickupListForStaff(actor, params.student) : null,
  ]);
  const canManage = can(user, 'pickup.manage');

  return (
    <>
      <AdminPageHeader
        title="Pickup check"
        description="Find the student, then check the adult in front of you against this list. If they are not on it, keep the student inside and call a parent."
      />
      <form role="search" action="/admin/pickup" className="mb-6 flex max-w-xl gap-2">
        <label htmlFor="pickup-q" className="sr-only">
          Student name or admission number
        </label>
        <Input
          id="pickup-q"
          name="q"
          defaultValue={q}
          placeholder="Student name or admission number"
          autoFocus={!list}
        />
        <Button type="submit">
          <Search aria-hidden size={16} strokeWidth={1.75} /> Find
        </Button>
      </form>

      {matches.length > 0 ? (
        <ul
          className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Matching students"
        >
          {matches.map((match) => (
            <li key={match.id}>
              <Link
                href={`/admin/pickup?student=${match.id}&q=${encodeURIComponent(q)}`}
                className="glass press flex min-h-11 items-center gap-3 rounded-xl p-3"
              >
                <StudentPhoto src={match.photoUrl} name={match.name} />
                <span>
                  <span className="text-fg block font-semibold">{match.name}</span>
                  <span className="text-muted text-sm">
                    {match.className ?? 'No class'} · {match.admissionNumber}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : q && !list ? (
        <Card className="mb-6">
          <EmptyState icon={Search} title="No current student matches">
            Try the surname only, or the admission number from the student&apos;s ID card.
          </EmptyState>
        </Card>
      ) : null}

      {list ? (
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <StudentPhoto src={list.student.photoUrl} name={list.student.name} size="md" />
            <div className="flex flex-col gap-1">
              <h2 className="text-headline text-fg">{list.student.name}</h2>
              <p className="text-muted">
                {list.student.className ?? 'No class'} · {list.student.admissionNumber}
              </p>
              {list.student.bus ? (
                <Badge tone="accent" className="self-start">
                  Bus {list.student.bus}
                </Badge>
              ) : null}
            </div>
          </Card>

          <section aria-labelledby="parents-heading" className="flex flex-col gap-3">
            <h2 id="parents-heading" className="text-title text-fg">
              Parents
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {list.parents.map((parent) => (
                <li key={`${parent.name}-${parent.relationship}`}>
                  <Card className="flex flex-col gap-1">
                    <span className="text-fg font-semibold">{parent.name}</span>
                    <span className="text-muted text-sm">{parent.relationship}</span>
                    {parent.phone ? (
                      <a
                        href={`tel:${parent.phone.replace(/[^+0-9]/g, '')}`}
                        className="text-accent-text inline-flex min-h-11 items-center gap-2 text-sm"
                      >
                        <Phone aria-hidden size={16} strokeWidth={1.75} /> {parent.phone}
                      </a>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="authorised-heading" className="flex flex-col gap-3">
            <h2 id="authorised-heading" className="text-title text-fg">
              Also allowed to collect ({list.contacts.length})
            </h2>
            {list.contacts.length === 0 ? (
              <InlineAlert tone="warning" title="Nobody else is on the list" live={false}>
                Release the student only to a parent above. Call a parent before letting anyone else
                take them.
              </InlineAlert>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {list.contacts.map((contact) => (
                  <li key={contact.id}>
                    <Card className="flex gap-4">
                      <StudentPhoto src={contact.photoUrl} name={contact.fullName} size="md" />
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-fg text-lg font-semibold">{contact.fullName}</span>
                        <span className="flex flex-wrap gap-1">
                          <Badge tone="neutral">{contact.relationship}</Badge>
                          <Badge tone={contact.addedBy === 'parent' ? 'success' : 'accent'}>
                            Added by {contact.addedBy}
                          </Badge>
                        </span>
                        <a
                          href={`tel:${contact.phone.replace(/[^+0-9]/g, '')}`}
                          className="text-accent-text inline-flex min-h-11 items-center gap-2 text-sm"
                        >
                          <Phone aria-hidden size={16} strokeWidth={1.75} /> {contact.phone}
                        </a>
                        {contact.idNote ? (
                          <span className="text-muted text-sm">{contact.idNote}</span>
                        ) : null}
                        {contact.validUntil ? (
                          <span className="text-muted text-sm">
                            Until {formatDate(contact.validUntil)}
                          </span>
                        ) : null}
                        {canManage ? (
                          <div>
                            <ApiAction
                              endpoint={`/api/admin/pickup/contacts/${contact.id}`}
                              method="DELETE"
                              success="Removed from the list"
                              variant="ghost"
                              confirm={{
                                title: `Remove ${contact.fullName}?`,
                                description: 'Tell the parents why: they added this person.',
                                confirmLabel: 'Remove',
                                tone: 'danger',
                              }}
                            >
                              Remove
                            </ApiAction>
                          </div>
                        ) : null}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canManage ? (
            <Card
              as="section"
              aria-labelledby="staff-add-heading"
              className="flex max-w-2xl flex-col gap-4"
            >
              <h2 id="staff-add-heading" className="text-fg text-lg font-semibold">
                Add someone for the parents
              </h2>
              <p className="text-muted text-sm">
                Only with a parent&apos;s written or phoned instruction. Parents can do this
                themselves in the parent portal.
              </p>
              <PickupForm
                studentId={list.student.id}
                endpoint={`/api/admin/pickup/${list.student.id}`}
              />
            </Card>
          ) : null}
        </div>
      ) : !q ? (
        <Card>
          <EmptyState icon={UserCheck} title="Find a student">
            Type part of the student&apos;s name or their admission number.
          </EmptyState>
        </Card>
      ) : null}

      <p className="text-subtle mt-8 inline-flex items-center gap-2 text-xs">
        <ShieldAlert aria-hidden size={16} strokeWidth={1.75} /> Every list you open is recorded in
        the audit log.
      </p>
    </>
  );
}

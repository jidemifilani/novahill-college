import type { Metadata } from 'next';
import Link from 'next/link';
import { MessageSquareQuote, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { listTestimonials } from '@/server/showcase-service';

export const metadata: Metadata = { title: 'Testimonials' };

export default async function AdminTestimonialsPage() {
  const user = await requireStaffPermission('testimonial.manage');
  const rows = await listTestimonials(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Testimonials"
        description="Words from parents, students and alumni on the home and admissions pages. Publish only with the person's agreement."
        actions={
          <Link href="/admin/testimonials/new" className={buttonClasses('primary', 'sm')}>
            <Plus aria-hidden size={16} strokeWidth={1.75} /> Add testimonial
          </Link>
        }
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={MessageSquareQuote} title="No testimonials yet">
            Ask two or three parents at the next PTA meeting if they would share a sentence about
            the school.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Testimonials">
          <thead>
            <tr>
              <Th>Quote</Th>
              <Th>From</Th>
              <Th>Order</Th>
              <Th>Visibility</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td className="max-w-md">
                  <Link
                    href={`/admin/testimonials/${row.id}`}
                    className="text-accent-text line-clamp-2 underline-offset-2 hover:underline"
                  >
                    “{row.quote}”
                  </Link>
                </Td>
                <Td className="text-muted">
                  {row.name}
                  <span className="text-subtle block text-xs">{row.role}</span>
                </Td>
                <Td className="text-muted tabular-nums">{row.sortOrder}</Td>
                <Td>
                  {row.isPublished ? (
                    <Badge tone="success">Public</Badge>
                  ) : (
                    <Badge tone="neutral">Hidden</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}

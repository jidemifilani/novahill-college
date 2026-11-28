import { ApplyForm } from '@/components/careers/apply-form';
import { InlineAlert } from '@/components/ui/feedback';
import { RoutePanel } from '@/components/ui/route-panel';
import { Badge } from '@/components/ui/surface';
import { paragraphsOf } from '@/lib/content/fields';
import { JOB_TYPE_LABEL } from '@/lib/labels';
import { formatDate } from '@/lib/utils';
import { getJobForPublic } from '@/server/careers-service';

/** A vacancy opened from the careers list, with its application form, in a panel. */
export default async function VacancyPanel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const job = /^[a-z0-9-]{1,120}$/.test(slug) ? await getJobForPublic(slug) : null;
  if (!job) return null;

  return (
    <RoutePanel path={`/careers/${job.slug}`} title={job.title} description={job.department} wide>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Badge tone="accent">{JOB_TYPE_LABEL[job.type]}</Badge>
            <Badge tone={job.open ? 'success' : 'neutral'}>
              {job.open
                ? job.closesOn
                  ? `Closes ${formatDate(job.closesOn)}`
                  : 'Open until filled'
                : 'Closed'}
            </Badge>
            {job.salaryNote ? <Badge tone="gold">{job.salaryNote}</Badge> : null}
          </div>
          <p className="text-muted text-lg">{job.summary}</p>
          <h3 className="text-fg text-lg font-semibold">The role</h3>
          {paragraphsOf(job.description).map((text) => (
            <p key={text.slice(0, 40)} className="text-fg leading-relaxed">
              {text}
            </p>
          ))}
          <h3 className="text-fg text-lg font-semibold">What you need</h3>
          <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5">
            {job.requirements
              .split('\n')
              .map((line) => line.replace(/^[-*•]\s*/, '').trim())
              .filter(Boolean)
              .map((line) => (
                <li key={line.slice(0, 40)}>{line}</li>
              ))}
          </ul>
        </div>
        <section aria-labelledby="panel-apply" className="flex flex-col gap-3">
          <h3 id="panel-apply" className="text-fg text-lg font-semibold">
            Apply for this post
          </h3>
          {job.open ? (
            <ApplyForm slug={job.slug} jobTitle={job.title} />
          ) : (
            <InlineAlert tone="info" title="This vacancy has closed" live={false}>
              It no longer takes applications.
            </InlineAlert>
          )}
        </section>
      </div>
    </RoutePanel>
  );
}

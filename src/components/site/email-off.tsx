import { InlineAlert } from '@/components/ui/feedback';
import { getSchoolProfile } from '@/server/settings-service';

/** Takes the place of a form that can only answer by email, while the site cannot send any. */
export const EmailOff = async ({ children }: { children: string }) => {
  const school = await getSchoolProfile();
  return (
    <InlineAlert tone="info" title="Email is not switched on yet" live={false}>
      {children} Please call the school office on {school.phone}.
    </InlineAlert>
  );
};

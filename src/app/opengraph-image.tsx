import { OG_SIZE, renderOgCard } from '@/lib/og/card';
import { getSchoolProfile } from '@/server/settings-service';

export const alt = 'School crest and name';
export const size = OG_SIZE;
export const contentType = 'image/png';
// Reads the school profile, so it follows edits in School settings.
export const dynamic = 'force-dynamic';

export default async function OpenGraphImage() {
  const school = await getSchoolProfile();
  return renderOgCard({
    schoolName: school.schoolName,
    eyebrow: school.admissionsOpen
      ? `Admissions open for ${school.admissionsSession}`
      : 'Secondary school · JSS 1 to SSS 3',
    title: school.motto,
    footer: school.address,
  });
}

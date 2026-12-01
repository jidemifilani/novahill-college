import { OG_SIZE, renderOgCard } from '@/lib/og/card';
import { themeHex } from '@/lib/site-theme/theme';
import { getSchoolProfile } from '@/server/settings-service';
import { logoForCard, shareImage } from '@/server/site-images';
import { getSiteTheme } from '@/server/site-settings';

export const alt = 'The school';
export const size = OG_SIZE;
export const contentType = 'image/png';
// Reads the school profile, so it follows edits in School settings.
export const dynamic = 'force-dynamic';

export default async function OpenGraphImage() {
  // A photo chosen under Content settings, or else the drawn card.
  const photo = await shareImage(OG_SIZE);
  if (photo) {
    return new Response(new Uint8Array(photo), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' },
    });
  }
  const [school, theme, logo] = await Promise.all([
    getSchoolProfile(),
    getSiteTheme(),
    logoForCard({ width: 260, height: 84 }),
  ]);
  return renderOgCard({
    schoolName: school.schoolName,
    eyebrow: school.admissionsOpen
      ? `Admissions open for ${school.admissionsSession}`
      : 'Secondary school · JSS 1 to SSS 3',
    title: school.motto,
    footer: school.address,
    colours: themeHex(theme),
    logo,
  });
}

import { AdmissionsGuide, guideMetadata } from '@/components/site/admissions-guide';

export const generateMetadata = () => guideMetadata('admissionsHausa', 'ha');

export default function GuidePage() {
  return <AdmissionsGuide pageKey="admissionsHausa" lang="ha" />;
}

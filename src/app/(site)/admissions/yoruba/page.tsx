import { AdmissionsGuide, guideMetadata } from '@/components/site/admissions-guide';

export const generateMetadata = () => guideMetadata('admissionsYoruba', 'yo');

export default function GuidePage() {
  return <AdmissionsGuide pageKey="admissionsYoruba" lang="yo" />;
}

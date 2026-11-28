import { AdmissionsGuide, guideMetadata } from '@/components/site/admissions-guide';

export const generateMetadata = () => guideMetadata('admissionsIgbo', 'ig');

export default function GuidePage() {
  return <AdmissionsGuide pageKey="admissionsIgbo" lang="ig" />;
}

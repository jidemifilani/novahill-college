import { Badge, type BadgeTone } from '@/components/ui/surface';
import { APPLICATION_STATUS_LABEL, MESSAGE_STATUS_LABEL } from '@/lib/labels';
import type { ApplicationStatus, MessageStatus, StudentStatus } from '@/generated/prisma/enums';

/** Status is always shown as text; colour only reinforces it. */

const APPLICATION_TONE: Record<ApplicationStatus, BadgeTone> = {
  SUBMITTED: 'accent',
  UNDER_REVIEW: 'accent',
  EXAM_SCHEDULED: 'gold',
  OFFERED: 'success',
  ADMITTED: 'success',
  DECLINED: 'danger',
  WITHDRAWN: 'neutral',
};

export const ApplicationStatusBadge = ({ status }: { status: ApplicationStatus }) => (
  <Badge tone={APPLICATION_TONE[status]}>{APPLICATION_STATUS_LABEL[status]}</Badge>
);

const MESSAGE_TONE: Record<MessageStatus, BadgeTone> = {
  NEW: 'gold',
  READ: 'accent',
  RESOLVED: 'neutral',
};

export const MessageStatusBadge = ({ status }: { status: MessageStatus }) => (
  <Badge tone={MESSAGE_TONE[status]}>{MESSAGE_STATUS_LABEL[status]}</Badge>
);

const STUDENT_TONE: Record<StudentStatus, BadgeTone> = {
  ACTIVE: 'success',
  SUSPENDED: 'danger',
  GRADUATED: 'accent',
  WITHDRAWN: 'neutral',
};
const STUDENT_LABEL: Record<StudentStatus, string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  GRADUATED: 'Graduated',
  WITHDRAWN: 'Withdrawn',
};

export const StudentStatusBadge = ({ status }: { status: StudentStatus }) => (
  <Badge tone={STUDENT_TONE[status]}>{STUDENT_LABEL[status]}</Badge>
);

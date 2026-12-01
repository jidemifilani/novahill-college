import { toE164 } from '@/lib/phone';
import { getOperations } from '@/server/operations-service';
import { getSchoolProfile } from '@/server/settings-service';
import { connectedNumber } from '@/server/whatsapp/config';

import { FloatingChat } from './floating-chat';

/**
 * "Chat on WhatsApp" for the admissions and contact pages (recommendation
 * 51). Many parents would rather send a message than fill in a form. It opens
 * WhatsApp with a greeting already typed; nothing is sent until the parent
 * presses send. Hidden until a number is set in settings.
 */
export const WhatsAppButton = async ({ topic = 'admission' }: { topic?: string }) => {
  const [operations, school, connected] = await Promise.all([
    getOperations(),
    getSchoolProfile(),
    connectedNumber(),
  ]);
  // The bot's number once WhatsApp is connected; until then the one in School settings.
  const e164 = toE164(connected) ?? toE164(operations.whatsappNumber);
  if (!e164) return null;
  const text = `Hello ${school.schoolName}, I would like to ask about ${topic}.`;
  return (
    <FloatingChat
      href={`https://wa.me/${e164.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`}
    />
  );
};

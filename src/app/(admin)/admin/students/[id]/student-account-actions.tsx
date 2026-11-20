'use client';

import { KeyRound } from 'lucide-react';
import { useState } from 'react';

import { ApiAction, SecretReveal } from '@/components/admin/api-action';

export const StudentPasswordReset = ({ studentId }: { studentId: string }) => {
  const [password, setPassword] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {password ? (
        <SecretReveal
          label="New temporary password"
          value={password}
          note="Shown once only. The student is signed out everywhere and must choose a new password at the next sign-in."
        />
      ) : null}
      <div>
        <ApiAction<{ temporaryPassword: string }>
          endpoint={`/api/admin/students/${studentId}/reset-password`}
          success="Temporary password issued"
          onDone={(result) => setPassword(result.temporaryPassword)}
          confirm={{
            title: 'Reset this student’s portal password?',
            description:
              'Their current password stops working immediately and they are signed out on every device.',
            confirmLabel: 'Reset password',
            tone: 'primary',
          }}
        >
          <KeyRound aria-hidden size={16} strokeWidth={1.75} /> Reset portal password
        </ApiAction>
      </div>
    </div>
  );
};

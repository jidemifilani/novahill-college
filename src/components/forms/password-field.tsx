'use client';

import { Check, Eye, EyeOff, X } from 'lucide-react';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';

import { Input } from '@/components/ui/form';
import { evaluatePassword } from '@/lib/auth/password-policy';
import { cn } from '@/lib/utils';

/** Password input with a show/hide toggle that keeps focus in the field. */
export const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={cn('pr-12', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="text-muted hover:text-fg focus-visible:ring-accent absolute top-1/2 right-1 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-md outline-none focus-visible:ring-2"
        >
          {visible ? (
            <EyeOff aria-hidden size={20} strokeWidth={1.75} />
          ) : (
            <Eye aria-hidden size={20} strokeWidth={1.75} />
          )}
        </button>
      </div>
    );
  },
);

/** Live checklist driven by the same rules the server enforces. */
export const PasswordChecklist = ({
  password,
  minLength,
  personal = [],
}: {
  password: string;
  minLength: number;
  personal?: string[];
}) => {
  const requirements = evaluatePassword(password, minLength, personal);
  return (
    <ul aria-label="Password requirements" className="grid gap-1.5 text-sm sm:grid-cols-2">
      {requirements.map((requirement) => (
        <li
          key={requirement.id}
          className={cn(
            'flex items-center gap-2',
            requirement.met ? 'text-success' : 'text-subtle',
          )}
        >
          {requirement.met ? (
            <Check aria-hidden size={16} strokeWidth={1.75} />
          ) : (
            <X aria-hidden size={16} strokeWidth={1.75} />
          )}
          <span>
            {requirement.label}
            <span className="sr-only">{requirement.met ? ' (met)' : ' (not met yet)'}</span>
          </span>
        </li>
      ))}
    </ul>
  );
};

import { LoaderCircle } from 'lucide-react';

/** Shown inside a dialog while the code for what it holds arrives. */
export const PanelLoading = ({ label }: { label: string }) => (
  <p
    role="status"
    aria-label={label}
    className="text-muted flex min-h-40 items-center justify-center gap-2 text-sm"
  >
    <LoaderCircle aria-hidden size={20} strokeWidth={1.75} className="animate-spin" />
    {label}…
  </p>
);

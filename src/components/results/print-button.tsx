'use client';

import { Printer } from 'lucide-react';

import { Button } from '@/components/ui/button';

export const PrintButton = () => (
  <Button variant="secondary" size="sm" onClick={() => window.print()}>
    <Printer aria-hidden size={16} strokeWidth={1.75} /> Print or save as PDF
  </Button>
);

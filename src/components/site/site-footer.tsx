import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';

import { FRAME } from '@/components/ui/surface';
import { PUBLIC_NAV } from '@/content/site';
import { cn } from '@/lib/utils';
import type { SchoolProfile } from '@/server/settings-service';

import { Crest } from './crest';
import { LowDataToggle } from './low-data-toggle';

export const SiteFooter = ({ school, lite }: { school: SchoolProfile; lite: boolean }) => (
  <footer className="bg-ink mt-24 scheme-dark">
    <div className={cn(FRAME, 'py-14 sm:py-16')}>
      <div className="grid gap-10 md:grid-cols-[1.3fr_0.8fr_1.4fr]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <Crest />
            <p className="text-fg font-display text-xl font-extrabold tracking-tight">
              {school.schoolName}
            </p>
          </div>
          <p className="text-gold text-sm font-semibold">{school.motto}</p>
          <ul className="text-muted flex flex-col gap-2 text-sm">
            <li className="flex gap-2">
              <MapPin aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              {school.address}
            </li>
            <li className="flex gap-2">
              <Phone aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              <a
                className="hover:text-fg underline-offset-2 hover:underline"
                href={`tel:${school.phone.replace(/\s/g, '')}`}
              >
                {school.phone}
              </a>
            </li>
            <li className="flex gap-2">
              <Mail aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              <a
                className="hover:text-fg underline-offset-2 hover:underline"
                href={`mailto:${school.email}`}
              >
                {school.email}
              </a>
            </li>
          </ul>
        </div>
        <nav aria-label="Footer">
          <h2 className="text-fg mb-3 text-sm font-semibold">Explore</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm md:grid-cols-1">
            {PUBLIC_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-muted hover:text-fg inline-flex min-h-9 items-center"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="text-fg mb-3 text-sm font-semibold">Quick links</h2>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            {[
              { href: '/admissions/apply', label: 'Apply online' },
              { href: '/admissions/status', label: 'Check application status' },
              { href: '/academics/results', label: 'Exam results' },
              { href: '/results/check', label: 'Result checker' },
              { href: '/transport', label: 'School bus' },
              { href: '/newsletter', label: 'Newsletter' },
              { href: '/careers', label: 'Careers' },
              { href: '/alumni', label: 'Alumni' },
              { href: '/safeguarding', label: 'Safeguarding' },
              { href: '/gallery', label: 'Photo gallery' },
              { href: '/credits', label: 'Photo credits' },
              { href: '/portal/login', label: 'Student portal' },
              { href: '/staff/login', label: 'Staff sign in' },
              { href: '/privacy', label: 'Privacy notice' },
            ].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-muted hover:text-fg inline-flex min-h-9 items-center"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-line mt-8 max-w-sm border-t pt-6">
        <LowDataToggle initial={lite} />
      </div>
      <p className="border-line text-subtle mt-6 border-t pt-6 text-xs">
        © {new Date().getFullYear()} {school.schoolName}. Founded {school.foundedYear}. Sample
        website: names, figures and stories are illustrative.
      </p>
    </div>
  </footer>
);

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, ClipboardCheck, FileQuestion, Megaphone, Route } from 'lucide-react';
import { cn } from '@/lib/utils';

const links = [
  { href: '/regulator-dashboard', label: 'Overview', icon: BarChart3 },
  { href: '/regulator-dashboard/questions', label: 'Questions', icon: FileQuestion },
  { href: '/regulator-dashboard/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/regulator-dashboard/pathways', label: 'Pathways', icon: Route },
  { href: '/regulator-dashboard/faqs', label: 'FAQs', icon: ClipboardCheck },
];

export function RegulatorWorkspaceNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Regulator workspace" className="mb-8 flex gap-2 overflow-x-auto border-b border-border pb-3">
      {links.map(({ href, label, icon: Icon }) => {
        const active = href === '/regulator-dashboard' ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <Icon aria-hidden="true" className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

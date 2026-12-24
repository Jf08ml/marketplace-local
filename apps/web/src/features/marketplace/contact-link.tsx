'use client';

import type { ReactNode } from 'react';
import type { EventOf } from '@marketplace/contracts';
import { recordEvent } from './record-event';

/** Enlace normal: funciona sin JavaScript y sin la API. Solo añade el registro del clic. */
export function ContactLink({
  href,
  contact,
  className,
  children,
}: {
  href: string;
  contact: Omit<EventOf<'CONTACT'>, 'type'>;
  className?: string;
  children: ReactNode;
}) {
  const external = contact.channel === 'WHATSAPP';
  return (
    <a
      href={href}
      className={className}
      onClick={() => recordEvent({ type: 'CONTACT', ...contact })}
      {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
    >
      {children}
    </a>
  );
}

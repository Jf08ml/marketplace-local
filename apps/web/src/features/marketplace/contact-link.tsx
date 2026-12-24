'use client';

import type { ReactNode } from 'react';
import type { PublicEvent } from '@marketplace/contracts';
import { recordContact } from './contact';

/** Enlace normal: funciona sin JavaScript y sin la API. Solo añade el registro del clic. */
export function ContactLink({
  href,
  contact,
  className,
  children,
}: {
  href: string;
  contact: Omit<PublicEvent, 'type'>;
  className?: string;
  children: ReactNode;
}) {
  const external = contact.channel === 'WHATSAPP';
  return (
    <a
      href={href}
      className={className}
      onClick={() => recordContact(contact)}
      {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
    >
      {children}
    </a>
  );
}

'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, problemMessage } from '@/lib/api';

export function SessionActions() {
  const router = useRouter();
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function logout() {
    const result = await api('auth/logout', {});
    if (!result.ok) return setMessage({ tone: 'error', text: problemMessage(result.problem) });
    router.push('/ingresar');
    router.refresh();
  }

  async function logoutOthers() {
    const result = await api<{ closed: number }>('auth/logout-others', {});
    if (!result.ok) return setMessage({ tone: 'error', text: problemMessage(result.problem) });
    const { closed } = result.data;
    setMessage({
      tone: 'success',
      text:
        closed === 0
          ? 'No había otras sesiones abiertas.'
          : `Cerramos ${closed} ${closed === 1 ? 'sesión' : 'sesiones'} en otros dispositivos.`,
    });
  }

  return (
    <div className="grid gap-3">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={logoutOthers}>
          Cerrar sesión en otros dispositivos
        </Button>
        <Button variant="ghost" onClick={logout}>
          Cerrar sesión
        </Button>
      </div>
    </div>
  );
}

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { problemMessage, type ApiResult } from './api';

/** Acción que no cambia de página: al terminar bien, la actualiza. */
export function useAction() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<string[]>([]);
  const [refreshing, startTransition] = useTransition();

  async function run<T>(request: Promise<ApiResult<T>>, done?: (data: T) => void) {
    setSending(true);
    setMessage(null);
    setFields([]);
    const result = await request;
    setSending(false);
    if (!result.ok) {
      setFields(result.problem.fields ?? []);
      setMessage(problemMessage(result.problem));
      return;
    }
    done?.(result.data);
    startTransition(() => router.refresh());
  }
  return { run, message, fields, busy: sending || refreshing };
}

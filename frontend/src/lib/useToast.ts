import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastState<K extends string = string> {
  message: string;
  visible: boolean;
  kind: K;
}

export function useToast<K extends string = string>(duration = 2500, defaultKind = '' as K) {
  const [toast, setToast] = useState<ToastState<K>>({ message: '', visible: false, kind: defaultKind });
  const timer = useRef<number>(undefined);
  const show = useCallback(
    (message: string, kind: K = defaultKind) => {
      window.clearTimeout(timer.current);
      setToast({ message, visible: true, kind });
      timer.current = window.setTimeout(() => setToast((t) => ({ ...t, visible: false })), duration);
    },
    [duration, defaultKind],
  );
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [toast, show] as const;
}

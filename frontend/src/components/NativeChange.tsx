/* A field that reports only when typing is finished (the browser's "change", not every key). */
import { useEffect, useRef, type InputHTMLAttributes } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & { onCommit: (field: HTMLInputElement) => void };

export function NativeChange({ onCommit, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;
  useEffect(() => {
    const field = ref.current!;
    const commit = () => latest.current(field);
    field.addEventListener('change', commit);
    return () => field.removeEventListener('change', commit);
  }, []);
  return <input {...props} ref={ref} />;
}

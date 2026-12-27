/* Start, end and the other options are read once: give it a new key to start it over. */
import { useLayoutEffect, useRef } from 'react';
import { mountDateField, type DateFieldOptions } from '../lib/calendar';

export function DateField(props: DateFieldOptions) {
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  useLayoutEffect(
    () => mountDateField(root.current!, { ...latest.current, onChange: (a, b) => latest.current.onChange(a, b) }),
    [],
  );
  return <div className="when" ref={root} />;
}

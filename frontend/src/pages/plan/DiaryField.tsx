/* What was written about one day. It saves itself. */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { flushDiary, stateOf, textOf, whyNot, write } from '../../lib/planner/diary';
import { nice } from '../../lib/format';
import type { Trip } from '../../lib/types';

interface Props {
  trip: Trip;
  day: string;
  hint: string;
  /** While someone is writing. */
  onWriting?: (on: boolean) => void;
}

const grows = CSS.supports('field-sizing', 'content');

export function DiaryField({ trip: t, day, hint, onWriting }: Props) {
  const text = textOf(t, day);
  const state = stateOf(t, day);
  const field = useRef<HTMLTextAreaElement>(null);
  const writing = useRef(onWriting);
  writing.current = onWriting;
  useLayoutEffect(() => {
    if (grows) return;
    field.current!.style.height = '';
    field.current!.style.height = `${field.current!.scrollHeight + 2}px`;
  }, [text]);
  useEffect(() => () => writing.current?.(false), []);
  return (
    <div className="diary-field">
      <textarea
        ref={field}
        className={text ? 'field' : 'field blank'}
        aria-label={`Diary, ${nice(day)}`}
        data-focus={`diary-${day}`}
        maxLength={10000}
        rows={2}
        placeholder={hint}
        value={text}
        onChange={e => write(t, day, e.target.value)}
        onFocus={() => onWriting?.(true)}
        onBlur={() => {
          flushDiary();
          onWriting?.(false);
        }}
      />
      <p className={state === 'failed' ? 'bad' : 'muted'} role="status">
        {state === 'failed'
          ? `Not saved yet: ${whyNot()}`
          : state === 'saving'
            ? 'Saving'
            : state === 'saved' && 'Saved'}
        {state === 'failed' && (
          <button type="button" className="link" onClick={flushDiary}>
            Try again
          </button>
        )}
      </p>
    </div>
  );
}

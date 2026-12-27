/* One choice out of a few. onPick(null) when the chosen one is pressed again and `optional`. */
import { Icon } from './Icon';

interface Props<K extends string> {
  options: (readonly [key: K, text: string, icon?: string])[];
  value: string | null | undefined;
  onPick: (key: K | null) => void;
  optional?: boolean;
}

export function Chips<K extends string>({ options, value, onPick, optional }: Props<K>) {
  return (
    <div className="chips">
      {options.map(([key, text, pic]) => (
        <button
          key={key}
          type="button"
          className="chip"
          aria-pressed={value === key}
          onClick={() => onPick(optional && value === key ? null : key)}
        >
          {pic && <Icon name={pic} />}
          {text}
        </button>
      ))}
    </div>
  );
}

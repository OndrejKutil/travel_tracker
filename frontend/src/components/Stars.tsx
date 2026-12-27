import { Icon } from './Icon';

export function Stars({ n }: { n: number }) {
  return (
    <span className="stars" role="img" aria-label={`${n} out of 5`}>
      {[0, 1, 2, 3, 4].map(i => (
        <Icon key={i} name="star" className={i < n ? 'on' : undefined} />
      ))}
    </span>
  );
}

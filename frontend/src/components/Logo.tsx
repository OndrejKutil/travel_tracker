/* A folded map: two parts seen, one still to go. The same shapes are in public/icon.svg. */
export const Mark = ({ size }: { size: number }) => (
  <svg className="mark" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
    <path d="M4 13.5Q4 11.5 6 10.7L15.5 7V36.5L6 40.3Q4 41 4 39Z" />
    <path d="M18 7 30 11.5V41L18 36.5Z" />
    <path d="M32.5 11.5 42 7.7Q44 7 44 9V34.5Q44 36.5 42 37.3L32.5 41Z" />
  </svg>
);

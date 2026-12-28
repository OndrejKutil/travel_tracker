/** For the keyboard: jumps over what is the same on every page. */
export const Skip = ({ to, children }: { to: string; children: string }) => (
  <button type="button" className="pill skip" onClick={() => document.getElementById(to)!.focus()}>
    {children}
  </button>
);

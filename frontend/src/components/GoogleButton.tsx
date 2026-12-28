import { withGoogle } from '../lib/google';

export const GoogleButton = () => (
  <div>
    <button type="button" className="pill google" onClick={withGoogle}>
      Continue with Google
    </button>
  </div>
);

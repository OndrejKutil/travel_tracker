/* A password with an eye at its end that shows what was typed. */
import { useState, type ComponentProps } from 'react';
import { Icon } from './Icon';

export function PasswordField(props: ComponentProps<'input'>) {
  const [shown, setShown] = useState(false);
  const label = shown ? 'Hide password' : 'Show password';
  return (
    <div className="secret">
      <input {...props} className="field" type={shown ? 'text' : 'password'} />
      <button type="button" aria-label={label} title={label} aria-controls={props.id} onClick={() => setShown(!shown)}>
        <Icon name={shown ? 'eyeoff' : 'eye'} />
      </button>
    </div>
  );
}

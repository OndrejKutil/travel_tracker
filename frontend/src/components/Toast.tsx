import { current, hideToast, holdToast, letToastGo, toastSignal } from '../lib/toast';

export function Toast() {
  toastSignal.use();
  return (
    <div role="status">
      <div
        id="toast"
        hidden={!current.shown}
        onPointerEnter={holdToast}
        onPointerLeave={letToastGo}
        onFocus={holdToast}
        onBlur={letToastGo}
      >
        <span>{current.text}</span>
        <button
          hidden={!current.act}
          onClick={() => {
            const { act } = current;
            hideToast();
            act?.();
          }}
        >
          {current.label}
        </button>
      </div>
    </div>
  );
}

import { current, hideToast, toastSignal } from '../lib/toast';

export function Toast() {
  toastSignal.use();
  return (
    <div id="toast" role="status" hidden={!current.shown}>
      <span>{current.text}</span>
      <button
        hidden={!current.undo}
        onClick={() => {
          const undo = current.undo;
          hideToast();
          undo?.();
        }}
      >
        Undo
      </button>
    </div>
  );
}

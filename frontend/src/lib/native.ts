/* The iPhone app shows this same page and adds what a page cannot do. In a browser `native` is null. */
interface Bridge {
  postMessage(message: { do: string; with?: unknown }): Promise<unknown>;
}
const bridge = (window as { webkit?: { messageHandlers?: { travel?: Bridge } } }).webkit?.messageHandlers?.travel;

export const native = bridge
  ? <T = void>(what: string, data?: unknown) => bridge.postMessage({ do: what, with: data }) as Promise<T>
  : null;

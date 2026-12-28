/* The links that show a trip to anyone who has them. Kept only while the page is open. */
import { rpc, signInTurn } from './api';
import { createSignal } from './store';

type Links = Record<string, string>;
export const shareSignal = createSignal();
let links: Links | null = null;
let whose = -1;
let asking: Promise<void> | null = null;

/** The trip's token, null when it is not shared, undefined when that is not known. */
export const tokenOf = (trip: number) => (links && whose === signInTurn() ? (links[trip] ?? null) : undefined);
export const linkOf = (token: string) => `${location.origin}/shared/${token}`;

export function loadLinks() {
  const who = signInTurn();
  asking ??= rpc<Links>('travel_shares')
    .then(all => {
      if (who !== signInTurn()) return;
      links = all;
      whose = who;
      shareSignal.emit();
    })
    .finally(() => {
      asking = null;
    });
  return asking;
}

export async function setSharing(trip: number, on: boolean) {
  const token = await rpc<string | null>('travel_share', { p_trip: trip, p_on: on });
  if (!links) await loadLinks();
  const { [trip]: _, ...others } = links ?? {};
  links = token ? { ...others, [trip]: token } : others;
  shareSignal.emit();
}

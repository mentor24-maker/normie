"use client";

import { useEffect, useState } from "react";

export type NewDraftId = {
  /** The one name this not-yet-saved draft is filed under, however its words change. */
  current: () => string;
  /** Start a fresh name: the draft was saved, or a different one was opened. */
  renew: () => void;
};

/**
 * Gives a not-yet-saved item (a new post, product, poll…) one name for its
 * result messages, kept from the moment its form opens until it is saved or
 * a different form opens. Correcting the draft's words never changes the name,
 * so a refused try is cleared by the corrected try, and a different draft's
 * error is never wiped by this one.
 *
 * `openKey` names which form is open; when it changes, the name renews.
 */
export function useNewDraftId(openKey = ""): NewDraftId {
  const [handle] = useState(() => {
    let id = `new-${crypto.randomUUID()}`;
    let seenKey = openKey;
    return {
      current: () => id,
      renew: () => {
        id = `new-${crypto.randomUUID()}`;
      },
      /** Called after each draw: a different form is open now, so start a new name. */
      see: (key: string) => {
        if (key !== seenKey) {
          seenKey = key;
          id = `new-${crypto.randomUUID()}`;
        }
      }
    };
  });

  useEffect(() => {
    handle.see(openKey);
  }, [openKey, handle]);

  return handle;
}

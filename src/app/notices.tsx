import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * The ephemeral notice layer: an abstracted, non-blocking confirmation surface
 * usable from either scene. A module-level bus holds the live notices so any
 * component — the Export Palette posting an export-success line, for one — can
 * `postNotice` without threading a callback down the tree, while a single
 * `<NoticeLayer />` rendered at the app level subscribes and renders them above
 * both scenes. Notices post politely to screen readers and expire on their own.
 */

export type Notice = { id: number; text: string };

/** How long a notice holds before it expires and fades out. */
export const NOTICE_TTL_MS = 4000;

// A stable reference between mutations: getSnapshot returns this array, and it
// is only reassigned when the list actually changes, so useSyncExternalStore
// never loops.
let notices: Notice[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Notice[] {
  return notices;
}

/** Post an ephemeral notice; it appears newest-last and expires on its own. */
export function postNotice(text: string): number {
  const id = ++nextId;
  notices = [...notices, { id, text }];
  emit();

  return id;
}

/** Drop a notice by id once its hold elapses (the layer schedules this). */
export function dismissNotice(id: number): void {
  const next = notices.filter((notice) => notice.id !== id);

  if (next.length !== notices.length) {
    notices = next;
    emit();
  }
}

export function NoticeLayer() {
  const live = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  // id -> expiry timer, so each notice is scheduled to fade exactly once and
  // every outstanding timer is cleared on unmount (jsdom-safe).
  const timersRef = useRef(new Map<number, number>());

  useEffect(() => {
    const timers = timersRef.current;

    for (const notice of live) {
      if (timers.has(notice.id)) {
        continue;
      }

      const handle = window.setTimeout(() => {
        timers.delete(notice.id);
        dismissNotice(notice.id);
      }, NOTICE_TTL_MS);
      timers.set(notice.id, handle);
    }
  }, [live]);

  useEffect(() => {
    const timers = timersRef.current;

    return () => {
      for (const handle of timers.values()) {
        window.clearTimeout(handle);
      }
      timers.clear();
    };
  }, []);

  return (
    <div className="notice-layer" aria-live="polite">
      {live.map((notice) => (
        <div key={notice.id} className="notice-card" role="status">
          {notice.text}
        </div>
      ))}
    </div>
  );
}

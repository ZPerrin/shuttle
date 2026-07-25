import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type CommittedDiagramSvgChannel = {
  byDeckId: ReadonlyMap<string, string>;
  publish: (deckId: string, svg: string) => void;
};

const CommittedDiagramSvgContext = createContext<CommittedDiagramSvgChannel | null>(null);

/**
 * CanvasScene's browser-session handoff for committed diagram SVGs.
 *
 * This is intentionally narrow: it carries only the last successfully
 * committed SVG for each deck. Editor mode, camera, theme, and other
 * slide-local controls remain owned by each DiagramSlide instance.
 */
export function CommittedDiagramSvgProvider({ children }: { children: ReactNode }) {
  const [byDeckId, setByDeckId] = useState<ReadonlyMap<string, string>>(() => new Map());
  const publish = useCallback((deckId: string, svg: string) => {
    if (!svg) return;
    setByDeckId((current) => {
      if (current.get(deckId) === svg) return current;
      const next = new Map(current);
      next.set(deckId, svg);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ byDeckId, publish }), [byDeckId, publish]);

  return (
    <CommittedDiagramSvgContext.Provider value={value}>
      {children}
    </CommittedDiagramSvgContext.Provider>
  );
}

/**
 * Outside CanvasScene there is no shared channel. The no-op publisher lets
 * DiagramSlide keep its existing component-local handoff as the fallback.
 */
export function useCommittedDiagramSvg(deckId?: string) {
  const channel = useContext(CommittedDiagramSvgContext);
  const publishCommittedSvg = useCallback(
    (svg: string) => {
      if (deckId) channel?.publish(deckId, svg);
    },
    [channel, deckId],
  );

  return {
    committedSvg: deckId ? (channel?.byDeckId.get(deckId) ?? null) : null,
    publishCommittedSvg,
  };
}

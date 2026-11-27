import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type Slots = { actions: ReactNode; tabs: ReactNode };
type Setters = {
  setActions: (n: ReactNode) => void;
  setTabs: (n: ReactNode) => void;
};

const SlotsContext = createContext<Slots>({ actions: null, tabs: null });
const SettersContext = createContext<Setters>({
  setActions: () => undefined,
  setTabs: () => undefined,
});

/**
 * Holds the page-header slots. The provider's children are created by the caller,
 * so a slot update re-renders only slot readers (PageHeader), never the page.
 */
export function PageActionsProvider({ children }: { children: ReactNode }) {
  const [actions, setActions] = useState<ReactNode>(null);
  const [tabs, setTabs] = useState<ReactNode>(null);
  const setters = useMemo(() => ({ setActions, setTabs }), []);
  const slots = useMemo(() => ({ actions, tabs }), [actions, tabs]);
  return (
    <SettersContext.Provider value={setters}>
      <SlotsContext.Provider value={slots}>{children}</SlotsContext.Provider>
    </SettersContext.Provider>
  );
}

export function usePageSlots(): Slots {
  return useContext(SlotsContext);
}

/** Puts `node` in the page header's right-hand actions slot while the page is mounted. Memoize `node`. */
export function usePageActions(node: ReactNode) {
  const { setActions } = useContext(SettersContext);
  useEffect(() => {
    setActions(node);
    return () => setActions(null);
  }, [node, setActions]);
}

/** Puts `node` in the page header's sub-navigation row (e.g. Studio page tabs). Memoize `node`. */
export function usePageTabs(node: ReactNode) {
  const { setTabs } = useContext(SettersContext);
  useEffect(() => {
    setTabs(node);
    return () => setTabs(null);
  }, [node, setTabs]);
}

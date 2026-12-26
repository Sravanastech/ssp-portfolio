import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { prefersReducedMotion } from "@/lib/motion";
import { useParadigm } from "@/theme/ParadigmContext";
import { useLookModule } from "./lookModules";

/** Plays the active look's signature animation on each page's main heading. */
export default function LookSignature() {
  const { paradigm } = useParadigm();
  const { signature } = useLookModule(paradigm);
  const { pathname } = useLocation();

  useEffect(() => {
    if (!signature || prefersReducedMotion()) return;
    const main = document.getElementById("main-content");
    if (!main) return;
    let stop: (() => void) | undefined;
    const attach = () => {
      const heading = main.querySelector<HTMLElement>("h1");
      if (!heading?.textContent?.trim()) return false;
      stop = signature(heading);
      return true;
    };
    if (attach()) return () => stop?.();
    // The page chunk is still loading: wait for its heading.
    const observer = new MutationObserver(() => {
      if (attach()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      stop?.();
    };
  }, [signature, pathname]);

  return null;
}

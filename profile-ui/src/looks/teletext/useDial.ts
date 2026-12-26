import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

const TYPING =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const OVERLAY =
  '[role="dialog"], [role="menu"], [aria-modal="true"], dialog[open]';

/** Whether a key press is meant for page dialling and nothing else. */
export function isDialKey(event: KeyboardEvent): boolean {
  if (!/^[0-9]$/.test(event.key)) return false;
  if (event.defaultPrevented || event.repeat) return false;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
    return false;
  const target = event.target;
  if (target instanceof Element && target.closest(TYPING)) return false;
  return !document.querySelector(OVERLAY);
}

/**
 * Type a listed three-digit page number to open it. Returns the digits typed so far;
 * they clear after 1.5 seconds.
 */
export function useDial(pages: Map<number, string>): string {
  const [digits, setDigits] = useState("");
  const navigate = useNavigate();
  const latest = useRef(pages);
  latest.current = pages;

  useEffect(() => {
    let typed = "";
    let timer = 0;
    const onKey = (event: KeyboardEvent) => {
      if (!isDialKey(event)) return;
      window.clearTimeout(timer);
      typed = typed.length >= 3 ? event.key : typed + event.key;
      setDigits(typed);
      timer = window.setTimeout(() => {
        typed = "";
        setDigits("");
      }, 1500);
      const to = typed.length === 3 && latest.current.get(Number(typed));
      if (to) navigate(to);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [navigate]);

  return digits;
}

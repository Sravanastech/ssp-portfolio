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

const STORAGE_KEY = "portfolio-teletext-dial";

/** Plain-key shortcuts need an off switch (WCAG 2.1.4); the choice is remembered. */
export function useDialSwitch(): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOn(!on);
    try {
      if (on) localStorage.setItem(STORAGE_KEY, "off");
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* Storage unavailable: the choice lasts for this page. */
    }
  };
  return [on, toggle];
}

/**
 * Type a listed three-digit page number to open it. Returns the digits typed so far;
 * they clear after 1.5 seconds.
 */
export function useDial(pages: Map<number, string>, enabled: boolean): string {
  const [digits, setDigits] = useState("");
  const navigate = useNavigate();
  const latest = useRef(pages);
  latest.current = pages;

  useEffect(() => {
    if (!enabled) return;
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
      setDigits("");
    };
  }, [navigate, enabled]);

  return digits;
}

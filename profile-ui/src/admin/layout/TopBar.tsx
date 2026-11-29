import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/auth/auth";
import type { AdminMe } from "@/api/adminApi";
import type { NavGroup, NavItem } from "../permissions";

type Props = {
  nav: NavGroup[];
  me: AdminMe;
  inboxCount: number;
  onPalette: () => void;
};

function useDismiss(
  open: boolean,
  close: () => void,
  ref: RefObject<HTMLElement | null>,
  returnFocus: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        returnFocus.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref, returnFocus]);
}

/** Button that toggles a small popover; closes on outside click, Escape, and route change. */
function Popover({
  label,
  active,
  children,
  triggerClass,
  panelClass,
  align = "start",
}: {
  label: ReactNode;
  active?: boolean;
  children: (close: () => void) => ReactNode;
  triggerClass: string;
  panelClass?: string;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const close = () => setOpen(false);
  useDismiss(open, close, wrap, trigger);
  return (
    <div className="admin-pop" ref={wrap}>
      <button
        ref={trigger}
        type="button"
        className={triggerClass}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="true"
        data-active={active ? "" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={id}
          className={`admin-pop-panel admin-pop-panel--${align} ${panelClass ?? ""}`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="admin-badge admin-mono">
      {count}
      <span className="sr-only"> open</span>
    </span>
  );
}

function usePartition(nav: NavGroup[]) {
  const settings = nav.find((g) => g.group === "Settings")?.items ?? [];
  const primary = nav
    .filter((g) => g.group !== "Settings")
    .flatMap((g) => g.items);
  return { primary, settings };
}

/** Sticky 56px application header: brand, primary tabs, tools, account. */
export default function TopBar({ nav, me, inboxCount, onPalette }: Props) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const { primary, settings } = usePartition(nav);
  const [sheet, setSheet] = useState(false);
  const name = user?.name || user?.email || "Account";
  const roleText = `${me.role}${me.role === "editor" && me.canPublish ? " (can publish)" : ""}`;
  const settingsActive = pathname.startsWith("/admin/settings");
  const signOut = () =>
    void logout({ logoutParams: { returnTo: window.location.origin } });

  const link = (item: NavItem, onNavigate?: () => void) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.to === "/admin"}
      className="admin-topnav-link"
      onClick={onNavigate}
    >
      {item.label}
      {item.to === "/admin/inbox" && <Badge count={inboxCount} />}
    </NavLink>
  );

  return (
    <div className="admin-topbar">
      <div className="admin-topbar-inner">
        <Dialog.Root open={sheet} onOpenChange={setSheet}>
          <Dialog.Trigger
            className="admin-icon-btn admin-menu-btn"
            aria-label="Open menu"
          >
            <Menu size={20} aria-hidden="true" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="ops-dialog-overlay" />
            <Dialog.Content
              className="admin-sheet"
              aria-describedby={undefined}
            >
              <div className="admin-sheet-head">
                <Dialog.Title className="admin-brand">sp. Admin</Dialog.Title>
                <Dialog.Close
                  className="admin-icon-btn"
                  aria-label="Close menu"
                >
                  <X size={20} aria-hidden="true" />
                </Dialog.Close>
              </div>
              <nav aria-label="Admin menu" className="admin-sheet-nav">
                {primary.map((i) => link(i, () => setSheet(false)))}
                {settings.length > 0 && (
                  <>
                    <p className="admin-nav-heading">Settings</p>
                    {settings.map((i) => link(i, () => setSheet(false)))}
                  </>
                )}
              </nav>
              <div className="admin-sheet-foot">
                <button
                  type="button"
                  className="admin-tool"
                  onClick={() => {
                    setSheet(false);
                    onPalette();
                  }}
                >
                  <Search size={16} aria-hidden="true" /> Jump to…
                </button>
                <a
                  className="admin-tool"
                  href="/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View site <ExternalLink size={14} aria-hidden="true" />
                </a>
                <p className="admin-role">
                  {name} · {roleText}
                </p>
                <button type="button" className="admin-tool" onClick={signOut}>
                  <LogOut size={16} aria-hidden="true" /> Sign out
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <Link to="/admin" className="admin-brand" aria-label="sp. Admin home">
          sp. <span>Admin</span>
        </Link>

        <nav aria-label="Admin" className="admin-topnav">
          {primary.map((i) => link(i))}
          {settings.length > 0 && (
            <Popover
              label="Settings"
              active={settingsActive}
              triggerClass="admin-topnav-link"
              panelClass="admin-menu"
            >
              {() =>
                settings.map((i) => (
                  <NavLink key={i.to} to={i.to} className="admin-menu-item">
                    {i.label}
                  </NavLink>
                ))
              }
            </Popover>
          )}
        </nav>

        <div className="admin-topbar-tools">
          <button type="button" className="admin-tool" onClick={onPalette}>
            <Search size={16} aria-hidden="true" />
            <span className="admin-tool-label">Jump to…</span>
            <kbd className="admin-mono">⌘K</kbd>
          </button>
          <a
            className="admin-tool admin-tool--site"
            href="/"
            target="_blank"
            rel="noopener noreferrer"
          >
            View site <span aria-hidden="true">↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <Popover
            label={<span className="admin-account-name">{name}</span>}
            triggerClass="admin-tool admin-account"
            panelClass="admin-menu"
            align="end"
          >
            {() => (
              <>
                <p className="admin-menu-who">
                  <strong>{name}</strong>
                  <span className="admin-role">{roleText}</span>
                </p>
                <button
                  type="button"
                  className="admin-menu-item"
                  onClick={signOut}
                >
                  <LogOut size={16} aria-hidden="true" /> Sign out
                </button>
              </>
            )}
          </Popover>
        </div>
      </div>
    </div>
  );
}

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { useAuth } from "@/auth/auth";
import {
  adminFetch,
  AdminApiError,
  type AdminMe,
  type AdminSummary,
} from "@/api/adminApi";
import {
  AdminContext,
  type AdminContextValue,
  type SummaryState,
} from "./AdminContext";
import CommandPalette from "./CommandPalette";
import { PageActionsProvider } from "./layout/PageActions";
import PageHeader from "./layout/PageHeader";
import TopBar from "./layout/TopBar";
import { ParadigmProvider } from "@/theme/ParadigmContext";
import { adminLoginOptions } from "./adminLogin";
import { visibleItems, visibleNav } from "./permissions";
import "@/styles/pages.css";
import "@/styles/admin.css";
import "@/styles/admin-console.css";

type State =
  | { phase: "loading" }
  | { phase: "ready"; value: Pick<AdminContextValue, "me" | "getToken"> }
  | { phase: "error"; error: AdminApiError | Error };

const SUMMARY_TTL_MS = 30_000;

/** Layout route for /admin: resolves the caller's role once, gates access, renders the nav. */
export default function AdminShell() {
  const { getAccessTokenSilently, loginWithRedirect } = useAuth();
  const location = useLocation();
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const getToken = useCallback(
    async (): Promise<string> => getAccessTokenSilently(),
    [getAccessTokenSilently],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const me = await adminFetch<AdminMe>(token, "/me");
        if (!cancelled) setState({ phase: "ready", value: { me, getToken } });
      } catch (error) {
        if (!cancelled)
          setState({
            phase: "error",
            error: error instanceof Error ? error : new Error("Failed"),
          });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, attempt]);

  const [summary, setSummary] = useState<SummaryState>({ status: "loading" });
  const lastSummaryAt = useRef(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const ready = state.phase === "ready" ? state.value : null;

  const loadSummary = useCallback(
    async (force: boolean) => {
      const now = Date.now();
      if (!force && now - lastSummaryAt.current < SUMMARY_TTL_MS) return;
      lastSummaryAt.current = now;
      try {
        const token = await getToken();
        const data = await adminFetch<AdminSummary>(token, "/summary");
        setSummary({ status: "ready", data });
      } catch {
        lastSummaryAt.current = 0;
        setSummary({ status: "error" });
      }
    },
    [getToken],
  );

  // Refetch on route change, at most once per 30 s.
  useEffect(() => {
    if (ready) void loadSummary(false);
  }, [ready, location.pathname, loadSummary]);

  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready]);

  const nav = useMemo(
    () => (ready ? visibleNav(ready.me.permissions) : []),
    [ready],
  );
  const paletteItems = useMemo(
    () => (ready ? visibleItems(ready.me.permissions) : []),
    [ready],
  );
  const context = useMemo<AdminContextValue | null>(
    () =>
      ready
        ? {
            ...ready,
            summary,
            refreshSummary: () => void loadSummary(true),
          }
        : null,
    [ready, summary, loadSummary],
  );

  if (state.phase === "loading") {
    return (
      <div className="admin-shell admin-app">
        <div className="admin-gate">
          <p role="status" className="ops-loading">
            <Loader2 className="ops-spinner" size={18} aria-hidden="true" />
            Checking admin access…
          </p>
        </div>
      </div>
    );
  }

  if (state.phase === "error") {
    const { error } = state;
    const code = error instanceof AdminApiError ? error.code : undefined;
    // Auth0 token failures (expired refresh token, consent, MFA) never succeed on retry.
    const authCode =
      error && typeof (error as { error?: unknown }).error === "string"
        ? (error as unknown as { error: string }).error
        : "";
    const needsSignIn = [
      "login_required",
      "consent_required",
      "mfa_required",
      "invalid_grant",
    ].includes(authCode);
    return (
      <div className="admin-shell admin-app">
        <div className="admin-gate">
          <div role="alert" className="page-notice page-notice--error">
            <AlertCircle size={20} aria-hidden="true" />
            <span>
              {error instanceof AdminApiError
                ? error.message
                : "Could not check admin access. Please retry."}
            </span>
          </div>
          <div className="page-actions">
            {code === "mfa_required" && (
              <button
                type="button"
                className="studio-button"
                onClick={() =>
                  void loginWithRedirect(adminLoginOptions(location.pathname))
                }
              >
                Sign in again with MFA
              </button>
            )}
            {code === "account_not_provisioned" && (
              <Link className="studio-button" to="/account">
                Open your account page
              </Link>
            )}
            {code === undefined && needsSignIn && (
              <button
                type="button"
                className="studio-button"
                onClick={() =>
                  void loginWithRedirect(adminLoginOptions(location.pathname))
                }
              >
                Sign in again
              </button>
            )}
            {code === undefined && (
              <button
                type="button"
                className="studio-button-secondary"
                onClick={() => {
                  setState({ phase: "loading" });
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const inboxCount =
    summary.status === "ready" ? (summary.data.openInquiries ?? 0) : 0;
  const { me } = state.value;
  return (
    <ParadigmProvider>
      <AdminContext.Provider value={context!}>
        <div className="admin-shell admin-app">
          <a className="skip-link" href="#admin-main">
            Skip to content
          </a>
          <PageActionsProvider>
            <TopBar
              nav={nav}
              me={me}
              inboxCount={inboxCount}
              onPalette={() => setPaletteOpen(true)}
            />
            <PageHeader />
            <main id="admin-main" tabIndex={-1} className="admin-main">
              <Suspense
                fallback={
                  <p role="status" className="ops-loading">
                    Loading…
                  </p>
                }
              >
                <Outlet />
              </Suspense>
            </main>
          </PageActionsProvider>
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            items={paletteItems}
          />
        </div>
      </AdminContext.Provider>
    </ParadigmProvider>
  );
}

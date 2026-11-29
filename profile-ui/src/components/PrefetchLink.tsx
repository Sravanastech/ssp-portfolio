import { forwardRef } from "react";
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  type LinkProps,
  type NavLinkProps,
} from "react-router-dom";
import { prefetchRoute } from "@/lib/routePrefetch";
import { runRouteTransition } from "@/lib/viewTransition";

function pathOf(to: LinkProps["to"]): string {
  if (typeof to === "string") return to;
  return `${to.pathname ?? ""}${to.search ?? ""}${to.hash ?? ""}`;
}

/** Shared handlers: prefetch on intent, animate plain left-clicks as a route transition. */
function useIntent(
  to: LinkProps["to"],
  props: Pick<
    LinkProps,
    | "onPointerEnter"
    | "onFocus"
    | "onTouchStart"
    | "onClick"
    | "target"
    | "replace"
    | "state"
    | "reloadDocument"
  >,
) {
  const navigate = useNavigate();
  const warm = () => void prefetchRoute(pathOf(to));
  return {
    onPointerEnter: (e: React.PointerEvent<HTMLAnchorElement>) => {
      props.onPointerEnter?.(e);
      warm();
    },
    onFocus: (e: React.FocusEvent<HTMLAnchorElement>) => {
      props.onFocus?.(e);
      warm();
    },
    onTouchStart: (e: React.TouchEvent<HTMLAnchorElement>) => {
      props.onTouchStart?.(e);
      warm();
    },
    onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
      props.onClick?.(e);
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        (props.target && props.target !== "_self") ||
        props.reloadDocument ||
        (typeof to === "string" && /^[a-z][a-z0-9+.-]*:/i.test(to))
      )
        return;
      e.preventDefault();
      // Load the chunk first (bounded) so the transition lands on content, not a skeleton.
      const ready = Promise.race([
        prefetchRoute(pathOf(to)),
        new Promise<void>((r) => setTimeout(r, 250)),
      ]);
      void ready.then(() =>
        runRouteTransition(
          () =>
            void navigate(to, { replace: props.replace, state: props.state }),
        ),
      );
    },
  };
}

const PrefetchLink = forwardRef<HTMLAnchorElement, LinkProps>(
  function PrefetchLink({ to, ...rest }, ref) {
    const intent = useIntent(to, rest);
    return <Link ref={ref} to={to} {...rest} {...intent} />;
  },
);

const trimSlash = (path: string) => path.replace(/\/+$/, "") || "/";

/**
 * Pages are linked in their trailing-slash form (/work/), but a visitor can still land on the
 * bare form (/work). React Router treats those as different paths, so decide "current page"
 * on slash-insensitive paths and only fall back to NavLink's own matching otherwise.
 */
function useSlashInsensitiveActive(to: LinkProps["to"], end?: boolean) {
  const { pathname } = useLocation();
  const target = trimSlash(
    typeof to === "string" ? to.split(/[?#]/)[0] : (to.pathname ?? ""),
  );
  const here = trimSlash(pathname);
  if (here === target) return true;
  return !end && target !== "/" && here.startsWith(`${target}/`);
}

export const PrefetchNavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(
  function PrefetchNavLink({ to, ...rest }, ref) {
    const intent = useIntent(to, rest);
    const active = useSlashInsensitiveActive(to, rest.end);
    if (!active) return <NavLink ref={ref} to={to} {...rest} {...intent} />;
    const state = { isActive: true, isPending: false, isTransitioning: false };
    const { className, style, children, ...others } = rest;
    // NavLink-only props are not valid on a plain Link.
    const linkProps: Record<string, unknown> = { ...others };
    for (const key of ["end", "caseSensitive", "viewTransition"])
      delete linkProps[key];
    return (
      <Link
        ref={ref}
        to={to}
        {...(linkProps as Omit<LinkProps, "to">)}
        {...intent}
        aria-current={rest["aria-current"] ?? "page"}
        className={
          typeof className === "function"
            ? className(state)
            : [className, "active"].filter(Boolean).join(" ")
        }
        style={typeof style === "function" ? style(state) : style}
      >
        {typeof children === "function" ? children(state) : children}
      </Link>
    );
  },
);

export default PrefetchLink;

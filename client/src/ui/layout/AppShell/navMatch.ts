import type { ReactNode } from 'react';
import { matchPath } from 'react-router-dom';

export type ShellNavLocation = { pathname: string; search: string };

export type ShellNavItem = {
  label: string;
  to: string;
  icon?: ReactNode;
  /** Feature flag off: the link stays (it resolves to the Coming soon page) and is badged. */
  comingSoon?: boolean;
  /** Drawer and rail only — keeps the horizontal top bar to the primary destinations. */
  secondary?: boolean;
  /** Exact-path matching; defaults to `true` for `/` and `false` otherwise. */
  end?: boolean;
  /** Custom active check for items that share a pathname (e.g. `?tab=` dashboards). */
  isActive?: (location: ShellNavLocation) => boolean;
  /** Turns the item into a dropdown: the bar shows one entry, the menu shows these. */
  children?: ShellNavItem[];
};

export function isShellItemActive(item: ShellNavItem, location: ShellNavLocation): boolean {
  if (item.isActive) return item.isActive(location);
  // A dropdown is current when anything inside it is.
  if (item.children?.some((child) => isShellItemActive(child, location))) return true;
  const path = item.to.split('?')[0] || '/';
  return Boolean(matchPath({ path, end: item.end ?? path === '/' }, location.pathname));
}

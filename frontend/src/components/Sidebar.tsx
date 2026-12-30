"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  PanelLeft,
  LogOut,
  Coins,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "@/i18n/routing";
import { useSidebarUser } from "@/hooks/useSidebarUser";
import { NavButton } from "./NavButton";
import { baseLinks, supportLinks, adminOtherLinks } from "./sidebarLinks";
import { RankBadge, UserAvatar } from "@/components/ui";
import { SidebarAd } from "@/components/ads";
import { resolveCdnUrl } from "@/utils/cdn";
import { formatCoins } from "@/utils/billing";
import { isAdminRole, isStaffOrAdmin } from "@/utils/roles";


const subscribeSidebar = (onStoreChange: () => void) => {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("sidebar-toggle", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("sidebar-toggle", onStoreChange);
  };
};
const getSidebarSnapshot = () => localStorage.getItem("sidebar_collapsed") === "true";
const getSidebarServerSnapshot = () => false;

interface SidebarProps {
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
}

export default function Sidebar({ isMobileOpen = false, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const tNav = useTranslations("Nav");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const effectiveCollapsed = collapsed && !isMobileOpen;
  const { user, loading, brand, logout } = useSidebarUser();

  useEffect(() => {
    if (!isMobileOpen || !onMobileClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onMobileClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen, onMobileClose]);

  const toggleCollapsed = (newCollapsed: boolean) => {
    localStorage.setItem("sidebar_collapsed", newCollapsed.toString());
    window.dispatchEvent(new Event("sidebar-toggle"));
  };

  const isAdmin = isAdminRole(user?.role);
  const canAccessStaffPanel = isStaffOrAdmin(user?.role);
  const visibleAdminLinks = isAdmin
    ? adminOtherLinks
    : adminOtherLinks.filter((item) => item.minRole === "staff");

  const checkIsActive = (href: string) => {
    if (href === "/admin" && pathname === "/admin") return true;
    if (href === "/admin" && pathname !== "/admin") return false;
    return pathname === href || pathname.startsWith(href + "/");
  };

  const handleLogout = async (e: React.MouseEvent) => {
    e.stopPropagation();
    onMobileClose?.();
    await logout();
    router.push("/login");
  };

  return (
    <aside
      id="app-sidebar"
      className={`fixed inset-y-0 start-0 h-[100dvh] max-h-[100dvh] shrink-0 flex-col bg-background transition-[width,transform,translate,visibility] duration-200 ease-out will-change-transform motion-reduce:transition-none border-e border-foreground/5 z-50 flex w-64 max-w-[85vw] ${
        collapsed ? "md:w-20" : "md:w-64"
      } ${
        isMobileOpen
          ? "translate-x-0 visible pointer-events-auto"
          : "max-md:-translate-x-full max-md:rtl:translate-x-full max-md:invisible max-md:pointer-events-none md:translate-x-0 md:visible md:pointer-events-auto"
      }`}
    >
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-4 pb-5 sm:pt-5 sm:pb-7">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={resolveCdnUrl(brand.icon) || "/logo.svg"}
            alt={brand.name}
            className="w-7 h-7 rounded-md object-contain shrink-0"
          />
          {!effectiveCollapsed && (
            <span className="truncate text-sm font-semibold tracking-tight text-foreground">
              {brand.name}
            </span>
          )}
        </div>
        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            aria-label={tCommon("close")}
            className="flex md:hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-dim transition-colors hover:bg-foreground/5 hover:text-fg-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        )}
        {!collapsed && (
          <button
            type="button"
            onClick={() => toggleCollapsed(true)}
            aria-label={tNav('collapseSidebar')}
            className="hidden md:flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-dim transition-colors hover:bg-foreground/5 hover:text-fg-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
          >
            <PanelLeft size={16} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {collapsed && (
        <button
          type="button"
          onClick={() => toggleCollapsed(false)}
          aria-label={tNav('expandSidebar')}
          className="hidden md:flex mx-auto -mt-4 mb-4 h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-dim transition-colors hover:bg-foreground/5 hover:text-fg-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
        >
          <PanelLeft size={16} strokeWidth={1.75} />
        </button>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3 flex flex-col gap-6">
        <div>
          {!effectiveCollapsed && (
            <p className="mb-2 px-2.5 text-xs font-medium uppercase tracking-wider text-fg-subtle">
              {tNav("mainNav")}
            </p>
          )}
          <nav className="flex flex-col gap-0.5" onClick={() => onMobileClose?.()}>
            {baseLinks
              .filter((item) => item.href !== "/earn" || brand.earnEnabled)
              .map((item) => (
                <NavButton
                  key={item.href}
                  item={item}
                  label={tNav(item.labelKey)}
                  collapsed={effectiveCollapsed}
                  isActive={checkIsActive(item.href)}
                />
              ))}
          </nav>
        </div>

        {!effectiveCollapsed && !canAccessStaffPanel && <SidebarAd />}

        {!effectiveCollapsed && canAccessStaffPanel && (
          <div>
            <p className="mb-2 px-2.5 text-xs font-medium uppercase tracking-wider text-fg-subtle">
              {isAdmin ? tNav("admin") : tNav("staff")}
            </p>
            <nav className="flex flex-col gap-0.5" onClick={() => onMobileClose?.()}>
              {visibleAdminLinks.map((item) => (
                <NavButton
                  key={item.href}
                  item={item}
                  label={tNav(item.labelKey)}
                  collapsed={effectiveCollapsed}
                  isActive={checkIsActive(item.href)}
                />
              ))}
            </nav>
          </div>
        )}
      </div>

      <div className="shrink-0 px-3 pt-4 border-t border-foreground/5">
        {!effectiveCollapsed && (
          <p className="mb-2 px-2.5 text-xs font-medium uppercase tracking-wider text-fg-subtle">
            {tNav("support")}
          </p>
        )}
        <nav className="flex flex-col gap-0.5" onClick={() => onMobileClose?.()}>
          {supportLinks.map((item) => (
            <NavButton
              key={item.href}
              item={item}
              label={tNav(item.labelKey)}
              collapsed={effectiveCollapsed}
              isActive={checkIsActive(item.href)}
            />
          ))}
        </nav>
      </div>

      <div className="shrink-0 p-3">
        <div
          onClick={() => {
            onMobileClose?.();
            router.push('/profile');
          }}
          className={`flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface-4 p-2 text-start transition-colors hover:bg-surface-5 cursor-pointer ${
            effectiveCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              src={user?.profilePicture}
              username={user?.username}
              email={user?.email}
              size={34}
              rounded="full"
              className="w-[34px] h-[34px] border-none ring-0 outline-none shrink-0"
            />
            {!effectiveCollapsed && (
              <div className="min-w-0 flex flex-col justify-center">
                {loading ? (
                  <div className="space-y-1.5">
                    <div className="h-3 bg-surface-card rounded w-24 animate-pulse"></div>
                    <div className="h-2 bg-surface-4 rounded w-16 animate-pulse"></div>
                  </div>
                ) : (
                  <>
                    <span className="truncate text-[13px] font-medium text-foreground leading-tight">
                      {user?.name || (user?.firstName ? `${user.firstName} ${user.lastName || ""}`.trim() : "User")}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 min-w-0">
                      <div className="flex items-center gap-1 text-[11px] font-normal leading-tight text-fg-secondary whitespace-nowrap shrink-0 tabular-nums">
                        <Coins size={11} strokeWidth={1.5} className="shrink-0 text-foreground" />
                        <span className="whitespace-nowrap">{tNav("coins", { count: formatCoins(user?.coins ?? 0, locale) })}</span>
                      </div>
                      {user?.role && (
                        <RankBadge rank={user.role} size="sm" className="shrink-0" />
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          {!effectiveCollapsed && (
            <button
              className="p-1.5 text-fg-dim hover:text-fg-body transition-colors rounded-md hover:bg-foreground/5 shrink-0"
              onClick={handleLogout}
              title={tNav("signOut")}
            >
              <LogOut size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

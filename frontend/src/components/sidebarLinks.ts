import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Store,
  Coins,
  Gift,
  Users,
  Key,
  Ticket,
  Settings,
  Headphones,
  Shield,
  Server,
  Package,
  MapPin,
  List,
  Sliders,
  CreditCard,
} from "lucide-react";

export type NavLink = { href: string; labelKey: string; icon: LucideIcon; minRole?: "staff" | "admin" };

export const baseLinks: NavLink[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboard },
  { href: "/shop", labelKey: "store", icon: Store },
  { href: "/earn", labelKey: "earn", icon: Coins },
  { href: "/gift", labelKey: "gift", icon: Gift },
  { href: "/referrals", labelKey: "affiliates", icon: Users },
];

export const supportLinks: NavLink[] = [
  { href: "/panel", labelKey: "panelCredentials", icon: Key },
  { href: "/tickets", labelKey: "helpSupport", icon: Headphones },
  { href: "/profile", labelKey: "settings", icon: Settings },
];

export const adminOtherLinks: NavLink[] = [
  { href: "/admin", labelKey: "admin", icon: Shield, minRole: "staff" },
  { href: "/admin/users", labelKey: "users", icon: Users, minRole: "staff" },
  { href: "/admin/servers", labelKey: "servers", icon: Server, minRole: "staff" },
  { href: "/admin/billing", labelKey: "adminBilling", icon: CreditCard, minRole: "admin" },
  { href: "/admin/eggs", labelKey: "eggs", icon: Package, minRole: "admin" },
  { href: "/admin/locations", labelKey: "locations", icon: MapPin, minRole: "admin" },
  { href: "/admin/earn", labelKey: "adminEarn", icon: Coins, minRole: "admin" },
  { href: "/admin/gift", labelKey: "gifts", icon: Gift, minRole: "admin" },
  { href: "/admin/tickets", labelKey: "tickets", icon: Ticket, minRole: "staff" },
  { href: "/admin/logs", labelKey: "logs", icon: List, minRole: "staff" },
  { href: "/admin/settings", labelKey: "adminSettings", icon: Sliders, minRole: "admin" },
];

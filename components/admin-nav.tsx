"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminLogoutButton } from "@/components/admin-logout-button";

export const ADMIN_NAV_LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: "/admin/dashboard", label: "Home" },
  { href: "/admin/polls", label: "Polls" },
  { href: "/admin/builder", label: "Builder" },
  { href: "/admin/gallery", label: "Gallery" },
  { href: "/admin/shop", label: "Shop" },
  { href: "/admin/game", label: "Game" },
  { href: "/admin/blog", label: "Blog" },
  { href: "/admin/crypto", label: "Crypto" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/team", label: "Team" }
];

export function isAdminNavLinkOpen(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav(): React.JSX.Element {
  const pathname = usePathname() ?? "";

  return (
    <nav className="alphire-admin-nav" aria-label="Admin navigation">
      {ADMIN_NAV_LINKS.map((link) => (
        <Link
          aria-current={isAdminNavLinkOpen(pathname, link.href) ? "page" : undefined}
          className="alphire-admin-nav-link"
          href={link.href}
          key={link.href}
        >
          {link.label}
        </Link>
      ))}
      <AdminLogoutButton />
    </nav>
  );
}

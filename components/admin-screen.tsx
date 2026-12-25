"use client";

import { usePathname } from "next/navigation";

/**
 * Wraps every protected admin screen. The page builder keeps the look it has,
 * so its screen is marked and left out of the frame's type rules.
 */
export function AdminScreen({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  const pathname = usePathname() ?? "";
  const isBuilder = pathname === "/admin/builder" || pathname.startsWith("/admin/builder/");

  return (
    <div className={`alphire-admin-screen${isBuilder ? " alphire-admin-builder" : ""}`}>{children}</div>
  );
}

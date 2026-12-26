"use client";

import { usePathname } from "next/navigation";

/** The screens whose forms take the Alphire UX box rules; the others keep theirs. */
const CONTENT_FORM_SCREENS = ["/admin/polls", "/admin/blog", "/admin/gallery", "/admin/shop", "/admin/game", "/admin/users", "/admin/team", "/admin/crypto"];

/**
 * Wraps every protected admin screen. The page builder keeps the look it has,
 * so its screen is marked and left out of the frame's type rules.
 */
export function AdminScreen({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  const pathname = usePathname() ?? "";
  const isBuilder = pathname === "/admin/builder" || pathname.startsWith("/admin/builder/");
  const hasContentForms = CONTENT_FORM_SCREENS.some(
    (screen) => pathname === screen || pathname.startsWith(`${screen}/`)
  );
  const classes = ["alphire-admin-screen", isBuilder ? "alphire-admin-builder" : "", hasContentForms ? "alphire-admin-forms" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes}>{children}</div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { signOutAdminSession } from "@/lib/admin-session-client";

export function AdminLogoutButton() {
  const router = useRouter();

  async function handleLogout() {
    await signOutAdminSession();
    router.push("/admin");
    router.refresh();
  }

  return (
    <button className="alphire-admin-nav-link alphire-admin-logout" onClick={() => void handleLogout()} type="button">
      Log Out
    </button>
  );
}

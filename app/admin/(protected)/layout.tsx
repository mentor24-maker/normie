import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminMessageProvider } from "@/components/admin-message-strip";
import { AdminNav } from "@/components/admin-nav";
import { AdminScreen } from "@/components/admin-screen";
import { AdminSessionGuard } from "@/components/admin-session-guard";
import { getAuthorizedAdminFromCookieStore } from "@/lib/admin-auth";
import logoSquare from "@/images/logo_normie_3_1000x1000.png";

export default async function ProtectedAdminLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const admin = await getAuthorizedAdminFromCookieStore(cookieStore);

  if (!admin) {
    redirect("/admin?expired=1");
  }

  return (
    <main className="admin-page alphire-admin">
      <AdminSessionGuard />
      <header className="alphire-admin-bar">
        <Link className="alphire-admin-logo-link" href="https://normie.one" rel="noopener noreferrer">
          <Image src={logoSquare} alt="Normie home" className="alphire-admin-logo" priority />
        </Link>
        <AdminNav />
      </header>
      <AdminMessageProvider>
        <section className="admin-shell admin-shell-wide">
          <AdminScreen>{children}</AdminScreen>
        </section>
      </AdminMessageProvider>
    </main>
  );
}

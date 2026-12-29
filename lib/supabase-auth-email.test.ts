import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAuthEmailMergeContext } from "@/lib/supabase-auth-email";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("buildAuthEmailMergeContext", () => {
  it("uses Normie's own address for the logo, not the auth server address Supabase sends", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.normie.one");
    vi.stubEnv("AUTH_EMAIL_SITE_URL", "");

    const context = buildAuthEmailMergeContext({
      user: { email: "person@example.com" },
      email_data: {
        token_hash: "hash",
        redirect_to: "https://www.normie.one/admin/auth/callback",
        email_action_type: "magiclink",
        site_url: "https://project.supabase.co/auth/v1"
      }
    });

    expect(context.siteUrl).toBe("https://www.normie.one");
    expect(context.confirmationUrl).toContain("https://project.supabase.co/auth/v1/verify?token=hash");
  });
});

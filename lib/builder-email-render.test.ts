import { describe, expect, it } from "vitest";
import { createDefaultBackgroundSettings, createEmptyModule, createEmptySection } from "@/lib/builder-template";
import type { BuilderTemplateRecord } from "@/lib/builder-template";
import { renderBuilderEmailHtml, renderBuilderEmailHtmlWithFallback } from "@/lib/builder-email-render";
import { applyAuthEmailMergeFields } from "@/lib/supabase-auth-email";

describe("renderBuilderEmailHtml", () => {
  it("renders button href merge tokens and replaces them at send time", () => {
    const section = createEmptySection("single");
    section.modules = [
      {
        ...createEmptyModule("button", "main"),
        text: "Confirm Your Email",
        settings: {
          ...createEmptyModule("button", "main").settings,
          href: "{{ .ConfirmationURL }}",
          buttonColor: "#4cbb17",
          textColor: "#fff700"
        }
      }
    ];

    const template: BuilderTemplateRecord = {
      id: "template-1",
      name: "Signup Confirmation Email",
      templateKind: "email",
      emailFunction: "signup_confirmation",
      pageBackground: createDefaultBackgroundSettings(),
      layoutSections: [section],
      createdAt: "",
      updatedAt: ""
    };

    const html = renderBuilderEmailHtml(template, {
      confirmationUrl: "https://example.supabase.co/auth/v1/verify?token=abc&type=signup",
      email: "player@example.com",
      siteUrl: "https://normie.one"
    });

    expect(html).toContain("Confirm Your Email");
    expect(html).toContain("https://example.supabase.co/auth/v1/verify?token=abc&type=signup");
    expect(html).not.toContain("{{ .ConfirmationURL }}");
  });

  it("renders a styled password reset fallback when no builder template exists", () => {
    const html = renderBuilderEmailHtmlWithFallback(
      null,
      {
        confirmationUrl: "https://example.supabase.co/auth/v1/verify?token=abc&type=recovery",
        email: "player@example.com",
        siteUrl: "https://normie.one"
      },
      "password_reset"
    );

    expect(html).toContain("Reset your password");
    expect(html).toContain("Reset Password");
    expect(html).toContain("https://example.supabase.co/auth/v1/verify?token=abc&type=recovery");
    expect(html).toContain("https://normie.one/api/brand/normie-logo");
    expect(html).not.toContain("{{ .ConfirmationURL }}");
  });

  const fallbackContext = {
    confirmationUrl: "https://example.supabase.co/auth/v1/verify?token=abc&type=x",
    email: "admin@example.com",
    siteUrl: "https://normie.one"
  };

  it.each([
    ["admin_invite", "invited", "Accept Invitation"],
    ["magic_link", "sign-in link", "Sign In"]
  ] as const)("renders its own %s fallback when no builder template exists", (fn, phrase, button) => {
    const html = renderBuilderEmailHtmlWithFallback(null, fallbackContext, fn);

    expect(html).toContain(phrase);
    expect(html).toContain(button);
    expect(html).toContain("https://example.supabase.co/auth/v1/verify?token=abc&type=x");
    expect(html).toContain("admin@example.com");
    expect(html).toContain("https://normie.one/api/brand/normie-logo");
    expect(html).not.toContain("Thanks for signing up");
    expect(html).not.toContain("Confirm Your Email");
    expect(html).not.toContain("as an admin");
    expect(html).not.toMatch(/\{\{.*?\}\}/);
  });

  it("keeps the signup fallback wording", () => {
    const html = renderBuilderEmailHtmlWithFallback(null, fallbackContext, "signup_confirmation");

    expect(html).toContain("Thanks for signing up");
    expect(html).toContain("Confirm Your Email");
  });

  it("prefers a saved template over the built-in email", () => {
    const section = createEmptySection("single");
    section.modules = [{ ...createEmptyModule("heading", "main"), text: "Custom Invite Heading" }];
    const template: BuilderTemplateRecord = {
      id: "t-2",
      name: "Invite",
      templateKind: "email",
      emailFunction: "admin_invite",
      pageBackground: createDefaultBackgroundSettings(),
      layoutSections: [section],
      createdAt: "",
      updatedAt: ""
    };
    const html = renderBuilderEmailHtmlWithFallback(template, fallbackContext, "admin_invite");

    expect(html).toContain("Custom Invite Heading");
    expect(html).not.toContain("Accept Invitation");
  });
});

describe("applyAuthEmailMergeFields", () => {
  it("replaces Supabase merge tokens", () => {
    const html = applyAuthEmailMergeFields(
      "<a href=\"{{ .ConfirmationURL }}\">{{ .Email }}</a> {{ .SiteURL }}",
      {
        confirmationUrl: "https://confirm.test/link",
        email: "player@example.com",
        siteUrl: "https://normie.one"
      }
    );

    expect(html).toContain("https://confirm.test/link");
    expect(html).toContain("player@example.com");
    expect(html).toContain("https://normie.one");
  });
});

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Input } from "../src/ui/Input";
import { PasswordInput } from "../src/features/auth/components/PasswordInput";
import { AuthProvider } from "../src/features/auth/components/AuthProvider";
import { Shell } from "../src/App";
import { textFieldError } from "../src/lib/form-validation";

describe("form requirements and validation", () => {
  test("required fields have a visible marker and native requirement, optional fields do not", () => {
    const required = renderToStaticMarkup(
      <Input label="First name" required />,
    );
    const optional = renderToStaticMarkup(<Input label="Phone" type="tel" />);
    expect(required).toContain('class="required-mark"');
    expect(required).toContain('required=""');
    expect(optional).not.toContain('class="required-mark"');
    expect(optional).not.toContain('required=""');
  });

  test("password controls have an associated label, eye toggle and disabled state", () => {
    const html = renderToStaticMarkup(
      <PasswordInput
        id="current-password"
        label="Current password"
        autoComplete="current-password"
        required
        disabled
      />,
    );
    expect(html).toContain('for="current-password"');
    expect(html).toContain('type="password"');
    expect(html).toContain('aria-controls="current-password"');
    expect(html).toContain('aria-label="Show password"');
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });

  test("whitespace cannot satisfy required names but optional contact fields can stay empty", () => {
    expect(textFieldError({ value: "   ", type: "text", required: true })).toBe(
      "This field is required.",
    );
    expect(textFieldError({ value: "", type: "tel", required: false })).toBe(
      "",
    );
    expect(
      textFieldError({
        value: " A ",
        type: "text",
        required: true,
        minLength: 2,
      }),
    ).toContain("at least 2");
    expect(
      textFieldError({
        value: "Agency",
        type: "text",
        required: true,
        minLength: 2,
      }),
    ).toBe("");
  });

  test("phone validation supports international formatting and rejects letters or unreasonable lengths", () => {
    for (const value of ["+91 98765 43210", "(212) 555-1234", "12345"]) {
      expect(textFieldError({ value, type: "tel", required: false })).toBe("");
    }
    for (const value of ["hello", "12-34", "+1234567890123456"]) {
      expect(textFieldError({ value, type: "tel", required: false })).toContain(
        "valid phone number",
      );
    }
  });

  test("password length uses the entered value without trimming it", () => {
    expect(
      textFieldError({
        value: " abcdef ",
        type: "password",
        required: true,
        minLength: 8,
      }),
    ).toBe("");
    expect(
      textFieldError({
        value: "short",
        type: "password",
        required: false,
        minLength: 8,
      }),
    ).toContain("at least 8");
    expect(
      textFieldError({
        value: "",
        type: "password",
        required: false,
        minLength: 8,
      }),
    ).toBe("");
  });

  test("sidebar account navigation exposes settings and logout for signed-in staff", () => {
    const noop = () => {};
    const router: AppRouterInstance = {
      back: noop,
      forward: noop,
      refresh: noop,
      push: noop,
      replace: noop,
      prefetch: noop,
      bfcacheId: "test",
    };
    const html = renderToStaticMarkup(
      <AppRouterContext.Provider value={router}>
        <PathnameContext.Provider value="/dashboard/settings">
          <AuthProvider
            initialUser={{
              id: "synthetic-staff",
              email: "staff@example.invalid",
              firstName: "Test",
              lastName: "Staff",
              role: "AGENT",
              agencyId: "agency",
              branchId: "branch",
              permissions: [],
              onboardingCompleted: true,
              emailVerified: true,
              billingAccess: "TRIAL",
            }}
          >
            <Shell>
              <p>Workspace</p>
            </Shell>
          </AuthProvider>
        </PathnameContext.Provider>
      </AppRouterContext.Provider>,
    );
    const footer =
      html.split('class="sidebar-footer"')[1]?.split("</nav>")[0] ?? "";
    expect(footer).toContain('href="/dashboard/settings"');
    expect(footer).toContain('aria-current="page"');
    expect(footer).toContain('aria-label="Log out"');
    expect(footer).toContain('type="button"');
  });
});

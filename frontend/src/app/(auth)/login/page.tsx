"use client";

import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { validateFrontendEnv } from "@/lib/env";
import { useTranslateError, useTranslateZodIssue } from "@/lib/i18n-helpers";
import { useAuthStore } from "@/stores/auth.store";
import { type AuthTokenResponse, LoginRequestSchema } from "@spectrace/shared";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@spectrace.dev", role: "ADMIN" },
  { label: "BA", email: "ba@spectrace.dev", role: "BA" },
  { label: "QA", email: "qa@spectrace.dev", role: "QA" },
  { label: "Dev", email: "dev@spectrace.dev", role: "DEV" },
] as const;

const DEMO_PASSWORD = "Demo@123456";

export default function LoginPage() {
  const t = useTranslations("auth");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const translateZodIssue = useTranslateZodIssue();
  const router = useRouter();
  const { user, setAuth } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const enableDemoLogin = validateFrontendEnv().NEXT_PUBLIC_ENABLE_DEMO_LOGIN;

  useEffect(() => {
    if (user) {
      router.replace("/projects");
    }
  }, [user, router]);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setError(null);
    const parsed = LoginRequestSchema.safeParse({ email: loginEmail, password: loginPassword });
    if (!parsed.success) {
      setError(translateZodIssue(parsed.error.issues[0]));
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await apiClient.post<AuthTokenResponse>("/auth/login", parsed.data);
      setAuth(data.accessToken, data.user);
      router.replace("/projects");
    } catch (err) {
      setError(translateError(err, t("unableToSignIn")));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLogin(email, password);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded bg-accent font-mono text-xs font-semibold text-white">
                ST
              </span>
              <span className="text-sm font-semibold tracking-tight text-primary">
                {tCommon("appName")}
              </span>
            </div>
            <LanguageSwitcher />
          </div>
          <CardTitle className="text-xl">{t("signInTitle")}</CardTitle>
          <CardDescription>{t("signInDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-medium text-secondary">
                {t("email")}
              </label>
              <Input
                id="email"
                type="email"
                placeholder={t("emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-medium text-secondary">
                {t("password")}
              </label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? t("signingIn") : t("signIn")}
            </Button>
          </form>

          {enableDemoLogin && (
            <div className="mt-5 border-t border-border-subtle pt-4">
              <p className="mb-2.5 text-xs font-medium text-secondary">{t("quickDemoLogin")}</p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((demo) => (
                  <Button
                    key={demo.role}
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => void performLogin(demo.email, DEMO_PASSWORD)}
                  >
                    {t("demoLabel", { role: demo.label })}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <p className="mt-5 text-center text-xs text-secondary">
            {t("noAccount")}{" "}
            <Link href="/register" className="font-medium text-accent hover:underline">
              {t("createAccountLink")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}

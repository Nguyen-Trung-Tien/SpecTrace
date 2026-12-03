"use client";

import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { useTranslateError, useTranslateZodIssue } from "@/lib/i18n-helpers";
import { useAuthStore } from "@/stores/auth.store";
import { type AuthTokenResponse, RegisterRequestSchema } from "@spectrace/shared";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

export default function RegisterPage() {
  const t = useTranslations("auth");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const translateZodIssue = useTranslateZodIssue();
  const router = useRouter();
  const { user, setAuth } = useAuthStore();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      router.replace("/projects");
    }
  }, [user, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = RegisterRequestSchema.safeParse({ fullName, email, password });
    if (!parsed.success) {
      setError(translateZodIssue(parsed.error.issues[0]));
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await apiClient.post<AuthTokenResponse>("/auth/register", parsed.data);
      setAuth(data.accessToken, data.user);
      router.replace("/projects");
    } catch (err) {
      setError(translateError(err, t("registrationFailed")));
    } finally {
      setIsSubmitting(false);
    }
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
          <CardTitle className="text-xl">{t("registerTitle")}</CardTitle>
          <CardDescription>{t("registerDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="fullName" className="text-xs font-medium text-secondary">
                {t("fullName")}
              </label>
              <Input
                id="fullName"
                type="text"
                placeholder={t("fullNamePlaceholder")}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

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
                {t("passwordMin")}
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
              {isSubmitting ? t("creatingAccount") : t("createAccount")}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-secondary">
            {t("haveAccount")}{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              {t("signInLink")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}

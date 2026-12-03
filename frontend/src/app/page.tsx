"use client";

import { useAuthStore } from "@/stores/auth.store";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function HomePage() {
  const router = useRouter();
  const { user, isInitialized } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) return;
    if (user) {
      router.replace("/projects");
    } else {
      router.replace("/login");
    }
  }, [isInitialized, user, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="h-8 w-40 animate-pulse rounded-md bg-elevated" />
    </main>
  );
}

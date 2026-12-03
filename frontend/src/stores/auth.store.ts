import type { UserProfile } from "@spectrace/shared";
import { create } from "zustand";

interface AuthState {
  accessToken: string | null;
  user: UserProfile | null;
  isInitialized: boolean;
  setAuth: (accessToken: string, user: UserProfile) => void;
  clearAuth: () => void;
  setInitialized: (initialized: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isInitialized: false,
  setAuth: (accessToken, user) => set({ accessToken, user, isInitialized: true }),
  clearAuth: () => set({ accessToken: null, user: null, isInitialized: true }),
  setInitialized: (isInitialized) => set({ isInitialized }),
}));

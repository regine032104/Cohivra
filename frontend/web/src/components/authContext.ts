import { createContext, useContext } from "react";

export interface Account { userId: string; email: string; name: string; picture?: string }
export interface Auth {
  /** Online mode: people have accounts and the work is kept on the server. */
  online: boolean;
  /** A Supabase URL and publishable key are configured. */
  available: boolean;
  /** undefined while the saved session is being checked. */
  account: Account | null | undefined;
  /** Why the last sign-in or session ended, in words a person can act on. */
  notice: string;
  clearNotice(): void;
  signInWithGoogle(next?: string): Promise<void>;
  signOut(): Promise<void>;
  /** Switches this device to online mode (and back). Reloads. */
  goOnline(): void;
  goPersonal(): void;
}

export const AuthContext = createContext<Auth | null>(null);
export const useAuth = () => {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
};

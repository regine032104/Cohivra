"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "./auth";
import { Icon } from "./icons";
import { useSpaces } from "./spaces";
import { Avatar } from "./ui";

/** Desktop profile control for signing in or opening the account menu. */
export function AccountMenu({ subtitle }: { subtitle: string }) {
  const { account, online, signOut } = useAuth();
  const spaces = useSpaces();
  const [shown, setShown] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shown) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setShown(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setShown(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [shown]);

  if (!account) {
    return <Link href="/login" className="btn-quiet whitespace-nowrap" title="Log in" aria-label="Log in"><Icon name="user" /></Link>;
  }
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={`Account menu, ${account.name}`} aria-expanded={shown} aria-haspopup="menu" className="pressable flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[0.9375rem] font-medium hover:bg-sunken" onClick={() => setShown(!shown)}>
        <Avatar name={account.name} />
        <span className="studio-identity"><span>{account.name}</span><small>{subtitle}</small></span><Icon name="down" className="size-4 text-muted" />
      </button>
      {shown && (
        <div role="menu" aria-label="Account" className="material absolute top-full right-0 z-40 mt-2 max-h-[min(23rem,70dvh)] w-72 overflow-y-auto overscroll-contain rounded-2xl border border-line p-2 shadow-xl">
          <div className="px-3 py-2">
            <p className="truncate text-[0.9375rem] font-semibold">{account.name}</p>
            <p className="truncate text-[0.8125rem] text-muted">{account.email}</p>
          </div>
          {spaces && (
            <div className="border-t border-line py-1">
              <p className="px-3 pb-1 pt-2 text-[0.75rem] font-semibold uppercase tracking-wide text-muted">Workspace</p>
              {spaces.spaces.map((w) => (
                <button key={w.id} role="menuitemradio" aria-checked={w.id === spaces.current.id} type="button" className="pressable flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[0.9375rem] hover:bg-sunken" onClick={() => { spaces.choose(w.id); setShown(false); }}>
                  <span className="min-w-0 flex-1 truncate">{w.name}</span>
                  {w.id === spaces.current.id && <Icon name="check" className="size-4 text-accent" />}
                </button>
              ))}
            </div>
          )}
          <div className="border-t border-line pt-1">
            <Link role="menuitem" href="/settings" className="pressable flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] hover:bg-sunken" onClick={() => setShown(false)}><Icon name="settings" className="size-5" />Settings</Link>
            {online && <button role="menuitem" type="button" className="pressable flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] hover:bg-sunken" onClick={() => void signOut()}><Icon name="signOut" className="size-5" />Sign out</button>}
          </div>
        </div>
      )}
    </div>
  );
}

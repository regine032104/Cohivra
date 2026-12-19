import { syncLabel } from "@cohivra/shared";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "./auth";
import { Icon } from "./icons";
import { useSpaces } from "./spaces";
import { Avatar } from "./ui";
import { useWorkspace } from "@cohivra/shared/react";
import { pictureOf } from "@/lib/profiles";
import { MemberAvatar } from "./MemberAvatar";

/** Desktop profile control for signing in or opening the account menu. */
export function AccountMenu({ subtitle }: { subtitle: string }) {
  const { account, online, signOut } = useAuth();
  const { data, sync } = useWorkspace();
  const me = data.members.find(m => m.user_id === data.userId);
  const name = me?.full_name || account?.name || "Me";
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
    return <>
      <Link to="/settings#profile" aria-label="My profile"><MemberAvatar userId={data.userId} large /></Link>
      <Link to="/login" className="btn-quiet whitespace-nowrap" title="Log in" aria-label="Log in"><Icon name="user" /></Link>
    </>;
  }
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={`Account menu, ${name}`} aria-expanded={shown} aria-haspopup="menu" className="pressable flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[0.9375rem] font-medium hover:bg-sunken" onClick={() => setShown(!shown)}>
        <MemberAvatar userId={data.userId} />
        <span className="studio-identity"><span>{name}</span><small>{subtitle}</small></span><Icon name="down" className="size-4 text-muted" />
      </button>
      {shown && (
        <div role="menu" aria-label="Account" className="material absolute top-full right-0 z-40 mt-2 max-h-[min(23rem,70dvh)] w-72 overflow-y-auto overscroll-contain rounded-2xl border border-line p-2 shadow-xl">
          <Link role="menuitem" to="/settings#profile" onClick={() => setShown(false)} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-sunken">
            <MemberAvatar userId={data.userId} large />
            <span className="min-w-0">
              <span className="block truncate text-[0.9375rem] font-semibold">{name}</span>
              <span className="block truncate text-[0.8125rem] text-muted">{account.email}</span>
              <span className="block text-xs text-muted">{syncLabel[sync]}</span>
              <span className="text-sm underline">Edit profile</span>
            </span>
          </Link>
          {spaces && (
            <div className="border-t border-line py-1">
              <p className="px-3 pb-1 pt-2 text-[0.75rem] font-semibold uppercase tracking-wide text-muted">Workspace</p>
              {spaces.spaces.map((w) => (
                <button key={w.id} role="menuitemradio" aria-checked={w.id === spaces.current.id} type="button" className="pressable flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[0.9375rem] hover:bg-sunken" onClick={() => { spaces.choose(w.id); setShown(false); }}>
                  <Avatar name={w.name} picture={pictureOf(w.id === data.workspace.id ? data.workspace : w)} />
                  <span className="min-w-0 flex-1 truncate">{w.id === data.workspace.id ? data.workspace.name : w.name}</span>
                  {w.id === spaces.current.id && <Icon name="check" className="size-4 text-accent" />}
                </button>
              ))}
            </div>
          )}
          <div className="border-t border-line pt-1">
            <Link role="menuitem" to="/settings" className="pressable flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] hover:bg-sunken" onClick={() => setShown(false)}><Icon name="settings" className="size-5" />Settings</Link>
            {online && <button role="menuitem" type="button" className="pressable flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] hover:bg-sunken" onClick={() => void signOut()}><Icon name="signOut" className="size-5" />Sign out</button>}
          </div>
        </div>
      )}
    </div>
  );
}

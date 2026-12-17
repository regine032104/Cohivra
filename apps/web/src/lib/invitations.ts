import type { InviteDetails } from "@cohivra/shared";

export const inviteLink = (token: string) => `${window.location.origin}/invite/${encodeURIComponent(token)}`;
export const inviteUsesLocalAddress = () => /^(localhost$|127\.|\[::1\]$)/.test(window.location.hostname);

/** Opens an addressed draft in the sender's own email app. */
export function inviteMail(email: string, workspace: string, token: string, details?: InviteDetails) {
  const recipient = encodeURIComponent(email).replace(/%40/g, "@");
  const body = [
    details?.display_name && `Hi ${details.display_name},`,
    `I invited you to join "${workspace}" on Cohivra.${details?.position ? ` Your position in this workspace is ${details.position}.` : ""}`,
    `Open this link and log in with ${email} to accept:\n${inviteLink(token)}`,
    "The invitation expires after 14 days.",
  ].filter(Boolean).join("\n\n");
  return `mailto:${recipient}?subject=${encodeURIComponent("Join me on Cohivra")}&body=${encodeURIComponent(body)}`;
}

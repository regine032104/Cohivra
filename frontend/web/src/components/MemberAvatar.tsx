import { memberName } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { pictureOf } from "@/lib/profiles";
import { useAuth } from "./auth";
import { Avatar } from "./ui";

export function MemberAvatar({ userId, large }: { userId: string | null; large?: boolean }) {
  const { data } = useWorkspace();
  const { account } = useAuth();
  const member = data.members.find(m => m.user_id === userId);
  const picture = pictureOf(member) ?? (userId === account?.userId ? account.picture : undefined);
  return <Avatar large={large} name={member?.full_name || memberName(data, userId)} picture={picture} />;
}

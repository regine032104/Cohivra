import { redirect } from "next/navigation";

export default async function PreviousMeetingMinutes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/meetings/${encodeURIComponent(id)}/minutes`);
}

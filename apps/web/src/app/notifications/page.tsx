"use client";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { NotificationList } from "@/components/Notifications";
import { PageHeader, PageTools, PageTransition } from "@/components/ui";

export default function NotificationsPage() {
  return (
    <PageTransition>
      <PageTools><PageHeader title="Notifications" note="Reminders and updates about your tasks, meetings and team.">
        <Link href="/settings#notifications" aria-label="Notification settings" title="Notification settings" className="btn-quiet px-3!"><Icon name="settings" /></Link>
      </PageHeader></PageTools>
      <div className="mx-auto max-w-2xl"><NotificationList /></div>
    </PageTransition>
  );
}

import { Link } from "react-router-dom";
import { Icon } from "@/components/icons";
import { NotificationList } from "@/components/Notifications";
import { PageHeader, PageTools, PageTransition } from "@/components/ui";
import { usePhone } from "@/lib/usePhone";

export default function NotificationsPage() {
  const phone = usePhone();
  const heading = phone ? <PageHeader title="Notifications" /> : (
    <PageHeader title="Notifications" note="Reminders and updates about your tasks, meetings and team.">
      <Link to="/settings#notifications" aria-label="Notification settings" title="Notification settings" className="btn-quiet px-3!"><Icon name="settings" /></Link>
    </PageHeader>
  );
  return (
    <PageTransition>
      {!phone && <PageTools>{heading}</PageTools>}
      <div className="notifications-page mx-auto md:max-w-2xl">
        <NotificationList header={phone ? heading : undefined} />
      </div>
    </PageTransition>
  );
}

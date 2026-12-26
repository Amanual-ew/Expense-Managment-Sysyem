import { apiGet, apiPatch } from "../api/client";
import { useApi } from "../api/hooks";
import { formatDateTime } from "../api/format";
import type { Notification } from "../api/types";
import { useToast } from "../store/toast";
import { Button, Card, PageHeader } from "../components/ui";

export default function Notifications() {
  const toast = useToast();
  const { data, loading, refresh } = useApi(() => apiGet<{ notifications: Notification[]; unread: number }>("/notifications"));

  async function markRead(id: number) {
    try {
      await apiPatch(`/notifications/${id}/read`);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function markAll() {
    try {
      await apiPatch("/notifications/read-all");
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  if (loading) return <PageHeader title="Notifications" />;

  const notifications = data?.notifications ?? [];

  return (
    <>
      <PageHeader title="Notifications" description={`${data?.unread ?? 0} unread`} actions={data?.unread ? <Button onClick={markAll}>Mark all read</Button> : undefined} />
      <Card>
        {notifications.length === 0 ? (
          <p className="py-8 text-center text-sm text-navy-400">No notifications.</p>
        ) : (
          <ul className="divide-y divide-navy-50">
            {notifications.map((n) => (
              <li key={n.id} className={`flex items-start justify-between gap-3 py-3 ${n.isRead ? "" : "bg-teal-50/30"}`}>
                <div className="min-w-0">
                  <p className="text-sm text-navy-700">{n.message}</p>
                  <p className="mt-0.5 text-xs text-navy-400">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.isRead && <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>Mark read</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

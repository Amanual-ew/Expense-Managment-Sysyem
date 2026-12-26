import { useState, type FormEvent } from "react";
import { apiPost } from "../api/client";
import { useToast } from "../store/toast";
import { Button, Card, Field, Input, PageHeader } from "../components/ui";

export default function Account() {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiPost("/auth/change-password", { currentPassword: current, newPassword: next });
      toast.success("Password changed");
      setCurrent("");
      setNext("");
    } catch (err) { toast.error((err as Error).message); } finally { setLoading(false); }
  }

  return (
    <>
      <PageHeader title="Account" description="Manage your password" />
      <Card title="Change Password" className="max-w-md">
        <form onSubmit={submit} className="space-y-3">
          <Field label="Current Password" required><Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" /></Field>
          <Field label="New Password" required hint="8 to 72 characters"><Input type="password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} maxLength={72} autoComplete="new-password" /></Field>
          <Button type="submit" loading={loading}>Change Password</Button>
        </form>
      </Card>
    </>
  );
}

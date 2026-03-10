import { redirect } from "next/navigation";

export default function AdminWaitlistPage() {
  redirect("/admin/users?view=waitlist");
}

import { redirect } from "next/navigation";
import { UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/layout/LogoutButton";

export async function UserSessionControls() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex items-center gap-2.5">
      <div
        title={user.email ?? "SPV Aktif"}
        className="inline-flex items-center gap-1.5 rounded-lg bg-sunken px-2 py-1 text-[11.5px] font-medium text-ink-secondary sm:px-2.5 sm:text-[12px]"
      >
        <UserCheck className="h-3.5 w-3.5 shrink-0 text-brand" />
        <span className="max-w-[140px] truncate sm:max-w-[220px]">
          {user.email}
        </span>
      </div>
      <LogoutButton />
    </div>
  );
}

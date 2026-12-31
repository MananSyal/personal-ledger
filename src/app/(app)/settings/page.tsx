import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { hasDemoData } from "@/lib/data";
import { PageHeader } from "@/components/ui/card";
import { SettingsForms } from "@/components/features/settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const demo = await hasDemoData(user.id);
  return (<><PageHeader title="Settings" subtitle="Profile, currency, appearance and data." /><SettingsForms hasDemo={demo} /></>);
}

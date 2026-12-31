import { cookies } from "next/headers";
import { todayDay } from "./dates";

/** The user's local calendar day and hour, from the UTC offset their browser stores in the `tzo` cookie (UTC fallback). */
export async function userToday(): Promise<{ today: string; month: string; hour: number }> {
  const raw = Number((await cookies()).get("tzo")?.value);
  const off = Number.isFinite(raw) && Math.abs(raw) <= 14 * 60 ? raw : 0;
  const today = todayDay(off);
  return { today, month: today.slice(0, 7), hour: new Date(Date.now() - off * 60_000).getUTCHours() };
}

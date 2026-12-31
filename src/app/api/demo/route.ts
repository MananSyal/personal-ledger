import { route } from "@/lib/api";
import { userToday } from "@/lib/today";
import { loadDemoData, removeDemoData } from "@/lib/demo";

export const POST = route(async ({ userId }) => loadDemoData(userId, (await userToday()).today));
export const DELETE = route(async ({ userId }) => removeDemoData(userId));

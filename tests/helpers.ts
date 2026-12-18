import type { Brief, User } from "@shared/domain";
import { db } from "../server/db";
import { toUser } from "../server/repository";

async function userWithRole(role: User["role"]): Promise<User> {
  return toUser(await db()("users").where({ role }).orderBy("email").first());
}

export const marketer = await userWithRole("marketing");
export const advisor = await userWithRole("advisor");

function futureDate(days = 30) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export function brief(overrides: Partial<Brief> = {}): Brief {
  return {
    title: "Online MBA Webinar",
    eventType: "webinar",
    program: "Online MBA",
    eventDate: futureDate(),
    eventTime: "18:00",
    audience: "working_professionals",
    registrationGoal: 80,
    paidBudget: 4000,
    ...overrides,
  };
}

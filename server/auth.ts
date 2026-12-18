import type { NextFunction, Request, Response } from "express";
import type { User } from "@shared/domain";
import { logAudit } from "./audit";
import { config } from "./config";
import { forbidden, notFound, unauthorized } from "./errors";
import { findUser } from "./repository";

const SESSION_COOKIE = "planner_session";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

declare module "express-serve-static-core" {
  interface Request {
    user?: User;
  }
}

export function canUsePlanner(user: Pick<User, "role">): boolean {
  return user.role === "marketing";
}

export async function signIn(res: Response, userId: string): Promise<User> {
  const user = await findUser(userId);
  if (!user) throw notFound("User");
  res.cookie(SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: config().production,
    signed: true,
    maxAge: SESSION_MAX_AGE,
  });
  return user;
}

export function signOut(res: Response) {
  res.clearCookie(SESSION_COOKIE);
}

async function currentUser(req: Request): Promise<User | null> {
  const id = req.signedCookies?.[SESSION_COOKIE];
  return typeof id === "string" ? findUser(id) : null;
}

export async function requireSession(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await currentUser(req);
    if (!user) throw unauthorized();
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export async function requirePlanner(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = req.user ?? (await currentUser(req));
    if (!user) throw unauthorized();
    if (!canUsePlanner(user)) {
      await logAudit({
        userId: user.id,
        action: "access.denied",
        item: `${req.method} ${req.originalUrl.split("?")[0]}`,
      });
      throw forbidden();
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function assertPlanner(user: User) {
  if (!canUsePlanner(user)) throw forbidden();
}

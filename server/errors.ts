import type { CheckIssue } from "@shared/domain";

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public issues?: CheckIssue[],
  ) {
    super(message);
  }
}

export const unauthorized = () => new AppError(401, "Sign in to continue.");
export const forbidden = () => new AppError(403, "Your role does not have access to the campaign planner.");
export const notFound = (what = "Resource") => new AppError(404, `${what} not found.`);
export const conflict = (message: string, issues?: CheckIssue[]) => new AppError(409, message, issues);
export const badRequest = (message: string) => new AppError(400, message);

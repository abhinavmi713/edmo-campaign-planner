const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parts(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

const EVENT_TIME_ZONE = "America/New_York";

export function todayInEventZone(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: EVENT_TIME_ZONE }).format(now);
}

export function isPastInEventZone(date: string, time: string, now = new Date()): boolean {
  const today = todayInEventZone(now);
  if (date !== today) return date < today;
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: EVENT_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return time <= clock;
}

export function shortDate(date: string): string {
  const { m, d } = parts(date);
  return `${MONTHS[m - 1]} ${d}`;
}

export function longDate(date: string): string {
  const { y, m, d, weekday } = parts(date);
  return `${DAYS[weekday]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

function clockTime(time: string): string {
  const [h, min] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(min).padStart(2, "0")} ${suffix} ET`;
}

export function eventWhen(date: string, time: string): string {
  const { m, d, weekday } = parts(date);
  return `${DAYS[weekday]}, ${MONTHS[m - 1]} ${d} at ${clockTime(time)}`;
}

export function money(value: number): string {
  return `$${value.toLocaleString("en-US")}`;
}

export function timestamp(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

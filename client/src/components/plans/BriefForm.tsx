import { useState } from "react";
import { AUDIENCES, EVENT_TYPES, PROGRAM_SUGGESTIONS, type Audience, type Brief, type EventType } from "@shared/domain";
import { isPastInEventZone, todayInEventZone } from "@shared/format";
import { Button, FieldError, Label, inputClass } from "../ui";

type FormState = Omit<Brief, "registrationGoal" | "paidBudget"> & { registrationGoal: string; paidBudget: string };
type Errors = Partial<Record<keyof Brief, string>>;

const MIN_BUDGET = 100;

function today() {
  return todayInEventZone();
}

function validate(form: FormState): Errors {
  const errors: Errors = {};
  if (form.title.trim().length < 3) errors.title = "Give the event a title (3+ characters).";
  if (form.program.trim().length < 2) errors.program = "Which program is this for?";
  if (!form.eventDate) errors.eventDate = "Pick a date.";
  else if (form.eventDate < today()) errors.eventDate = "The date can't be in the past.";
  if (!form.eventTime) errors.eventTime = "Pick a time.";
  else if (form.eventDate === today() && isPastInEventZone(form.eventDate, form.eventTime)) {
    errors.eventTime = "That time has already passed today (Eastern Time).";
  }
  const goal = Number(form.registrationGoal);
  if (!Number.isInteger(goal) || goal < 1) errors.registrationGoal = "Enter a whole number of at least 1.";
  const budget = Number(form.paidBudget);
  if (form.paidBudget === "" || !Number.isInteger(budget)) errors.paidBudget = "Enter a whole-dollar amount.";
  else if (budget < MIN_BUDGET) errors.paidBudget = `The paid budget needs to be at least $${MIN_BUDGET}.`;
  return errors;
}

export function BriefForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Brief;
  submitLabel: string;
  onSubmit: (brief: Brief) => Promise<void>;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    title: initial?.title ?? "",
    eventType: initial?.eventType ?? "webinar",
    program: initial?.program ?? "",
    eventDate: initial?.eventDate ?? "",
    eventTime: initial?.eventTime ?? "18:00",
    audience: initial?.audience ?? "working_professionals",
    registrationGoal: String(initial?.registrationGoal ?? ""),
    paidBudget: String(initial?.paidBudget ?? ""),
  });
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitting(true);
    try {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        program: form.program.trim(),
        registrationGoal: Number(form.registrationGoal),
        paidBudget: Number(form.paidBudget),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="title">Event title</Label>
          <input
            id="title"
            className={inputClass}
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Online MBA Winter Webinar"
          />
          <FieldError message={errors.title} />
        </div>
        <div>
          <Label htmlFor="eventType">Event type</Label>
          <select
            id="eventType"
            className={inputClass}
            value={form.eventType}
            onChange={(e) => set("eventType", e.target.value as EventType)}
          >
            {Object.entries(EVENT_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="program">Program</Label>
          <input
            id="program"
            list="programs"
            className={inputClass}
            value={form.program}
            onChange={(e) => set("program", e.target.value)}
            placeholder="Online MBA"
          />
          <datalist id="programs">
            {PROGRAM_SUGGESTIONS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <FieldError message={errors.program} />
        </div>
        <div>
          <Label htmlFor="eventDate">Date</Label>
          <input
            id="eventDate"
            type="date"
            min={today()}
            className={inputClass}
            value={form.eventDate}
            onChange={(e) => set("eventDate", e.target.value)}
          />
          <FieldError message={errors.eventDate} />
        </div>
        <div>
          <Label htmlFor="eventTime" hint="Eastern Time">
            Time
          </Label>
          <input
            id="eventTime"
            type="time"
            className={inputClass}
            value={form.eventTime}
            onChange={(e) => set("eventTime", e.target.value)}
          />
          <FieldError message={errors.eventTime} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="audience">Audience</Label>
          <select
            id="audience"
            className={inputClass}
            value={form.audience}
            onChange={(e) => set("audience", e.target.value as Audience)}
          >
            {Object.entries(AUDIENCES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="goal">Registration goal</Label>
          <input
            id="goal"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            className={inputClass}
            value={form.registrationGoal}
            onChange={(e) => set("registrationGoal", e.target.value)}
            placeholder="80"
          />
          <FieldError message={errors.registrationGoal} />
        </div>
        <div>
          <Label htmlFor="budget" hint="USD">
            Paid budget
          </Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">
              $
            </span>
            <input
              id="budget"
              type="number"
              min={MIN_BUDGET}
              step={50}
              inputMode="numeric"
              className={`${inputClass} pl-7`}
              value={form.paidBudget}
              onChange={(e) => set("paidBudget", e.target.value)}
              placeholder="4000"
            />
          </div>
          <FieldError message={errors.paidBudget} />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

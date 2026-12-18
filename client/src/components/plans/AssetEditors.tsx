import clsx from "clsx";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { findPromise } from "@shared/checks";
import {
  FORM_FIELD_TYPES,
  type CopyContent,
  type CopyFieldSpec,
  type FormContent,
  type FormField,
  type FormFieldType,
} from "@shared/domain";
import { inputClass } from "../ui";

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: "Text",
  email: "Email",
  tel: "Phone",
  select: "Dropdown",
  checkbox: "Checkbox",
  email_consent: "Email consent",
};

function newFieldId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function Counter({ value, limit }: { value: string; limit: number }) {
  const over = value.length > limit;
  return (
    <span className={clsx("text-xs tabular-nums", over ? "font-medium text-rose-700" : "text-slate-400")}>
      {value.length}/{limit}
    </span>
  );
}

export function CopyEditor({
  specs,
  value,
  onChange,
}: {
  specs: CopyFieldSpec[];
  value: CopyContent;
  onChange: (next: CopyContent) => void;
}) {
  function update(key: string, index: number, text: string) {
    const list = [...(value[key] ?? [])];
    list[index] = text;
    onChange({ ...value, [key]: list });
  }

  return (
    <div className="space-y-4">
      {specs.map((spec) =>
        Array.from({ length: spec.count }, (_, i) => {
          const text = value[spec.key]?.[i] ?? "";
          const label = spec.count > 1 ? `${spec.label} ${i + 1}` : spec.label;
          const promise = findPromise(text);
          const invalid = text.length > spec.limit || !!promise || !text.trim();
          const props = {
            id: `${spec.key}-${i}`,
            value: text,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
              update(spec.key, i, e.target.value),
            className: clsx(inputClass, invalid && "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"),
          };
          return (
            <div key={`${spec.key}-${i}`}>
              <div className="mb-1 flex items-baseline justify-between">
                <label htmlFor={props.id} className="text-sm font-medium text-slate-700">
                  {label}
                </label>
                <Counter value={text} limit={spec.limit} />
              </div>
              {spec.multiline ? <textarea rows={spec.limit > 300 ? 7 : 3} {...props} /> : <input {...props} />}
              {promise && <p className="mt-1 text-xs text-rose-600">“{promise}” reads as a promise of an outcome.</p>}
            </div>
          );
        }),
      )}
    </div>
  );
}

export function FormEditor({ value, onChange }: { value: FormContent; onChange: (next: FormContent) => void }) {
  const hasConsent = value.fields.some((f) => f.type === "email_consent");

  function updateField(index: number, patch: Partial<FormField>) {
    onChange({
      ...value,
      fields: value.fields.map((f, i) => {
        if (i !== index) return f;
        const next = { ...f, ...patch };
        if (patch.type === "select" && !next.options?.length) next.options = ["Option 1", "Option 2"];
        if (patch.type === "email_consent") next.required = true;
        return next;
      }),
    });
  }

  function addField(field: FormField) {
    onChange({ ...value, fields: [...value.fields, field] });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="form-title">
            Form title
          </label>
          <input
            id="form-title"
            className={inputClass}
            value={value.title}
            onChange={(e) => onChange({ ...value, title: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="form-submit">
            Submit button
          </label>
          <input
            id="form-submit"
            className={inputClass}
            value={value.submitLabel}
            onChange={(e) => onChange({ ...value, submitLabel: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">Fields</p>
        {value.fields.map((field, i) => (
          <div
            key={field.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2"
          >
            <input
              aria-label={`Field ${i + 1} label`}
              className={clsx(inputClass, "min-w-48 flex-1")}
              value={field.label}
              onChange={(e) => updateField(i, { label: e.target.value })}
            />
            <select
              aria-label={`Field ${i + 1} type`}
              className={clsx(inputClass, "w-36")}
              value={field.type}
              onChange={(e) => updateField(i, { type: e.target.value as FormFieldType })}
            >
              {FORM_FIELD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {FIELD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 px-1 text-xs text-slate-600">
              <input
                type="checkbox"
                className="accent-brand-700"
                checked={field.required}
                onChange={(e) => updateField(i, { required: e.target.checked })}
              />
              Required
            </label>
            <button
              type="button"
              aria-label={`Remove ${field.label || "field"}`}
              className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
              onClick={() => onChange({ ...value, fields: value.fields.filter((_, j) => j !== i) })}
            >
              <Trash2 className="size-4" />
            </button>
            {field.type === "select" && (
              <label className="block w-full">
                <span className="mb-1 block text-xs text-slate-500">Choices, one per line</span>
                <textarea
                  aria-label={`Field ${i + 1} choices`}
                  rows={Math.min(6, Math.max(2, (field.options ?? []).length))}
                  className={clsx(inputClass, "text-xs")}
                  value={(field.options ?? []).join("\n")}
                  onChange={(e) => updateField(i, { options: e.target.value.split("\n").slice(0, 30) })}
                  onBlur={() => updateField(i, { options: (field.options ?? []).map((o) => o.trim()).filter(Boolean) })}
                />
              </label>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-brand-400 hover:text-brand-700"
            onClick={() => addField({ id: newFieldId("field"), label: "New field", type: "text", required: false })}
          >
            <Plus className="size-3.5" /> Add field
          </button>
          {!hasConsent && (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-brand-400 px-3 py-1.5 text-xs font-medium text-brand-800 hover:bg-brand-50"
              onClick={() =>
                addField({
                  id: newFieldId("email_consent"),
                  label:
                    "Email me about this event and other Connected University programs. I can unsubscribe at any time.",
                  type: "email_consent",
                  required: true,
                })
              }
            >
              <ShieldCheck className="size-3.5" /> Add email-consent field
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

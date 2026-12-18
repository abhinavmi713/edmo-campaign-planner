import {
  AD_COPY_SPECS,
  CHANNELS,
  hasFixedEstimate,
  planTotals,
  type Channel,
  LANDING_PAGE_SPEC,
  isFormContent,
  type Asset,
  type CheckIssue,
  type CopyContent,
  type CopyFieldSpec,
  type FormContent,
} from "./domain";

const PROMISE_PATTERNS: RegExp[] = [
  /\bguarantee(d|s)?\b/i,
  /\b(automatic|instant|assured)\s+(admission|acceptance|admittance|placement|seat)\b/i,
  /\b(admission|acceptance|admittance|job|placement|salary|employment)\s+(is\s+)?(assured|certain|promised|secured)\b/i,
  /\b(get|be|are)\s+(hired|employed|placed)\s+(after|upon|within|right after|immediately)\b/i,
  /\b(earn|make)\s+(\$\s?[\d,]+k?|six[- ]figures?)\b/i,
  /\bsalary\s+(increase|boost|bump|raise|hike)\s+(of|is|will)\b/i,
  /\beveryone\s+(gets|is)\s+(in|accepted|admitted|hired|placed)\b/i,
  /\b(you('ll| will)|everyone will|all applicants will)\s+(be|get)\s+(admitted|accepted|hired|placed|promoted)\b/i,
  /\b(get|be)\s+(admitted|accepted)\s+(today|instantly|automatically|for sure)\b/i,
  /\b100\s?%\s+(job\s+)?(acceptance|admission|placement|job|employment|pass|success)\b/i,
  /\b(land|get|secure)\s+(a|your)\s+(dream\s+|high[- ]paying\s+)?(job|promotion|career)\b/i,
  /\b(double|triple|boost|increase)\s+your\s+(salary|income|pay|earnings)\b/i,
  /\bjob\s+(placement|offer)s?\s+(is\s+)?(assured|promised|certain)\b/i,
  /\b(risk[- ]free|can'?t\s+fail|no\s+way\s+to\s+fail)\b/i,
];

export function findPromise(text: string): string | null {
  for (const pattern of PROMISE_PATTERNS) {
    const match = text.match(pattern);
    if (match) return match[0];
  }
  return null;
}

function checkText(field: string, text: string, issues: CheckIssue[]) {
  const phrase = findPromise(text);
  if (phrase) {
    issues.push({
      code: "promise",
      field,
      message: `"${phrase}" promises admission or an outcome. Describe the event instead.`,
    });
  }
}

function checkCopy(content: CopyContent, specs: CopyFieldSpec[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const spec of specs) {
    const values = content[spec.key] ?? [];
    for (let i = 0; i < spec.count; i++) {
      const value = (values[i] ?? "").trim();
      const field = spec.count > 1 ? `${spec.label} ${i + 1}` : spec.label;
      if (!value) {
        issues.push({ code: "empty", field, message: `${field} is empty.` });
        continue;
      }
      if (value.length > spec.limit) {
        issues.push({
          code: "length",
          field,
          message: `${field} is ${value.length} characters; the limit is ${spec.limit}.`,
        });
      }
      checkText(field, value, issues);
    }
  }
  return issues;
}

export function checkForm(form: FormContent): CheckIssue[] {
  const issues: CheckIssue[] = [];
  if (!form.title.trim()) issues.push({ code: "empty", field: "Form title", message: "Form title is empty." });
  if (!form.submitLabel.trim()) {
    issues.push({ code: "empty", field: "Submit label", message: "Submit button label is empty." });
  }
  checkText("Form title", form.title, issues);
  checkText("Submit label", form.submitLabel, issues);

  const consent = form.fields.find((f) => f.type === "email_consent");
  if (!consent) {
    issues.push({
      code: "consent",
      field: "Fields",
      message: "The form needs a required email-consent field before it can be approved.",
    });
  } else {
    if (!consent.required) {
      issues.push({
        code: "consent",
        field: "Email consent",
        message: "The email-consent field must be marked as required.",
      });
    }
    if (!consent.label.trim()) {
      issues.push({ code: "consent", field: "Email consent", message: "The email-consent field needs a label." });
    }
  }
  if (!form.fields.some((f) => f.type === "email")) {
    issues.push({ code: "missing_field", field: "Fields", message: "The form needs an email address field." });
  }
  form.fields.forEach((f, i) => {
    const field = f.label.trim() || `Field ${i + 1}`;
    if (!f.label.trim()) issues.push({ code: "empty", field, message: `Field ${i + 1} has no label.` });
    checkText(field, f.label, issues);
  });
  return issues;
}

export function checkAsset(asset: Pick<Asset, "kind" | "channel" | "content">): CheckIssue[] {
  if (asset.kind === "registration_form") {
    if (!isFormContent(asset.content)) {
      return [{ code: "missing_field", field: "Fields", message: "Form content is malformed." }];
    }
    return checkForm(asset.content);
  }
  const specs = asset.kind === "landing_page" ? LANDING_PAGE_SPEC : asset.channel ? AD_COPY_SPECS[asset.channel] : [];
  return checkCopy(asset.content as CopyContent, specs);
}

export function planApprovalIssues(
  paidBudget: number,
  options: { selected: boolean; budget: number; channel: Channel }[],
): string[] {
  const chosen = options.filter((o) => o.selected);
  const problems: string[] = [];
  if (chosen.length === 0) problems.push("Select at least one channel.");
  const totals = planTotals(chosen.map((o) => ({ ...o, costPerRegistration: 1 })));
  if (totals.budget > paidBudget) {
    problems.push(
      `Selected budgets total $${totals.budget.toLocaleString("en-US")}, over the $${paidBudget.toLocaleString("en-US")} paid budget.`,
    );
  }
  for (const o of chosen) {
    if (o.budget <= 0 && !hasFixedEstimate(o.channel)) {
      problems.push(`${CHANNELS[o.channel].label} is selected with no budget.`);
    }
  }
  return problems;
}

import {
  AD_COPY_SPECS,
  IN_PERSON_EVENTS,
  LANDING_PAGE_SPEC,
  type Audience,
  type Brief,
  type Channel,
  type CopyContent,
  type CopyFieldSpec,
  type EventType,
  type FormContent,
  type FormField,
} from "@shared/domain";
import { eventWhen, shortDate } from "@shared/format";
import type { GenerationContext, TextGenerator } from "./types";

const EVENT_NAME: Record<EventType, string> = {
  webinar: "Webinar",
  info_session: "Info Session",
  open_house: "Open House",
  campus_tour: "Campus Tour",
  virtual_fair: "Virtual Fair",
};

function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit + 1);
  const space = cut.lastIndexOf(" ");
  return (space > limit / 2 ? cut.slice(0, space) : text.slice(0, limit)).replace(/[\s,.:;–-]+$/, "");
}

function pick(candidates: string[], limit: number, count: number, variant: number): string[] {
  const rotated = candidates.map((_, i) => candidates[(i + variant) % candidates.length]);
  const fitting = rotated.filter((c) => c.length <= limit);
  const pool = fitting.length >= count ? fitting : [...fitting, ...rotated.map((c) => truncate(c, limit))];
  return [...new Set(pool)].slice(0, count);
}

function words(brief: Brief) {
  const event = EVENT_NAME[brief.eventType];
  return {
    program: brief.program,
    event,
    eventLower: event.toLowerCase(),
    title: brief.title,
    date: shortDate(brief.eventDate),
    when: eventWhen(brief.eventDate, brief.eventTime),
    inPerson: IN_PERSON_EVENTS.includes(brief.eventType),
  };
}

type Candidates = Record<string, string[]>;

function adCandidates(brief: Brief, channel: Channel): Candidates {
  const w = words(brief);
  const where = w.inPerson ? "on campus" : "online";
  switch (channel) {
    case "google_search":
      return {
        headlines: [
          `${w.program} ${w.event}`,
          `Free ${w.event} on ${w.date}`,
          `Explore the ${w.program}`,
          `Join Us ${w.date}`,
          `Ask Admissions Live`,
          `Connected University`,
          `Register for Free`,
        ],
        descriptions: [
          `Learn about curriculum, format and admissions at our ${w.eventLower} on ${w.when}.`,
          `Meet faculty and get your questions answered ${where}. Free to attend. Save your spot today.`,
          `See whether the ${w.program} at Connected University fits your goals. Register in a minute.`,
          `Free ${w.eventLower} on ${w.date}. Hear from faculty, students and the admissions team.`,
        ],
      };
    case "meta":
      return {
        primaryText: [
          `Curious about the ${w.program}? Join our free ${w.eventLower} on ${w.when} and meet the people behind it.`,
          `Get a real look at the ${w.program} at Connected University. Free ${w.eventLower}, ${w.date}. Save your spot.`,
          `Questions about the ${w.program}? Bring them to our ${w.eventLower} on ${w.date}. It's free.`,
        ],
        headline: [w.title, `Free ${w.event} · ${w.date}`, `Join Us on ${w.date}`, `Save Your Spot`],
        cta: ["Sign Up", "Learn More", "Register"],
      };
    case "linkedin":
      return {
        introText: [
          `Thinking about your next step? Explore the ${w.program} at Connected University's free ${w.eventLower} on ${w.when}.`,
          `Hear from faculty and alumni of the ${w.program} at our ${w.eventLower} on ${w.date}. Built for busy professionals.`,
          `Compare formats, schedules and admissions steps for the ${w.program}. Free ${w.eventLower}, ${w.date}.`,
        ],
        headline: [`${w.title} | Connected University`, w.title, `${w.program}: Free ${w.event} on ${w.date}`],
        cta: ["Register", "Sign Up", "Learn More"],
      };
    case "retargeting":
      return {
        headline: [`Join Us ${w.date}`, `Free ${w.event} ${w.date}`, `Still Exploring?`, `Save Your Spot`],
        longHeadline: [
          `Still exploring the ${w.program}? Join our free ${w.eventLower} on ${w.date}.`,
          `Your questions, answered live: ${w.program} ${w.eventLower}, ${w.date}.`,
          `Come back for a closer look: ${w.title}, ${w.date}.`,
        ],
        description: [
          `Meet faculty and admissions ${where}. Free to attend. Register in under a minute.`,
          `Hear how the program works, from courses to application steps. Spots are limited.`,
          `A free ${w.eventLower} for people who want a closer look at the ${w.program}.`,
        ],
      };
    case "email":
      return {
        subject: [
          `You're invited: ${w.title}`,
          `Join us ${w.date} for the ${w.program} ${w.eventLower}`,
          `Questions about the ${w.program}? Ask them live`,
        ],
        preheader: [
          `A free ${w.eventLower} on ${w.when}. Save your spot.`,
          `Meet faculty and admissions ${where} on ${w.date}.`,
          `Curriculum, format and next steps, in one hour.`,
        ],
        body: [
          `Hi {{first_name}},\n\nYou're invited to ${w.title}, a free ${w.eventLower} on ${w.when}.\n\nYou'll hear how the ${w.program} is structured, meet faculty, and get your questions about the application answered by our admissions team.\n\nSave your spot: {{registration_link}}\n\nWe hope to see you there,\nOffice of Admissions, Connected University`,
          `Hi {{first_name}},\n\nIf the ${w.program} is on your list, our ${w.eventLower} on ${w.when} is the fastest way to learn what it's really like.\n\nWe'll cover courses, schedules, costs and application steps, with time for live questions.\n\nRegister here: {{registration_link}}\n\nOffice of Admissions, Connected University`,
        ],
      };
    case "organic_social":
      return {
        post: [
          `📅 ${w.date}: ${w.title}. Meet faculty, see how the ${w.program} works and ask admissions anything. Free to attend. Link in bio. #ConnectedU`,
          `Thinking about the ${w.program}? Join our free ${w.eventLower} on ${w.when}. Bring your questions! #ConnectedU #FutureStudents`,
        ],
      };
  }
}

function landingCandidates(brief: Brief): Candidates {
  const w = words(brief);
  return {
    headline: [w.title, `${w.program} ${w.event}`, `Explore the ${w.program}`],
    subheadline: [
      `Join Connected University on ${w.when} for a free ${w.eventLower} about the ${w.program}.`,
      `A free ${w.eventLower} on ${w.date}: meet faculty, hear from students and get your admissions questions answered.`,
    ],
    body: [
      `The ${w.program} is designed for ${AUDIENCE_PHRASE[brief.audience]}. In this ${w.eventLower}, faculty walk through the curriculum, how classes are delivered, and what a typical week looks like. Our admissions team will explain application requirements, deadlines, tuition and financial aid, and stay on for live questions.\n\n${w.inPerson ? "Parking and campus directions are sent with your confirmation email." : "You'll receive a join link by email after you register."}`,
      `Choosing a program is a big decision. This ${w.eventLower} gives you the information you need: what you'll study in the ${w.program}, who teaches it, how students balance it with other commitments, and the steps to apply.\n\n${w.inPerson ? "We'll finish with a guided walk around campus." : "Join from anywhere; a recording is shared with registrants."}`,
    ],
    highlights: [
      "Walk through the curriculum with program faculty",
      "Learn application requirements, deadlines and financial aid options",
      "Ask questions live and hear from current students",
      w.inPerson ? "See classrooms, labs and student spaces on campus" : "Join from anywhere on any device",
    ],
    cta: ["Save My Spot", "Register Now", "Reserve My Seat"],
  };
}

const AUDIENCE_PHRASE: Record<Audience, string> = {
  working_professionals: "working professionals who want to grow without pausing their careers",
  high_school_students: "students starting their college search",
  parents: "families helping a student choose the right college",
  transfer_students: "students ready to bring their credits to a four-year university",
  recent_graduates: "recent graduates planning their next academic step",
  international_students: "students around the world considering study in the US",
};

function build(candidates: Candidates, specs: CopyFieldSpec[], variant: number): CopyContent {
  const content: CopyContent = {};
  for (const spec of specs) content[spec.key] = pick(candidates[spec.key] ?? [], spec.limit, spec.count, variant);
  return content;
}

function audienceField(audience: Audience): FormField {
  switch (audience) {
    case "working_professionals":
      return {
        id: "experience",
        label: "Years of work experience",
        type: "select",
        required: false,
        options: ["0–2", "3–5", "6–10", "10+"],
      };
    case "high_school_students":
    case "parents":
      return {
        id: "grad_year",
        label: "Student's high school graduation year",
        type: "select",
        required: true,
        options: ["2027", "2028", "2029"],
      };
    default:
      return {
        id: "start_term",
        label: "Intended start term",
        type: "select",
        required: false,
        options: ["Fall 2027", "Spring 2028", "Fall 2028"],
      };
  }
}

export function templateForm(brief: Brief, variant: number): FormContent {
  const fields: FormField[] = [
    { id: "first_name", label: "First name", type: "text", required: true },
    { id: "last_name", label: "Last name", type: "text", required: true },
    { id: "email", label: "Email address", type: "email", required: true },
    { id: "phone", label: "Mobile phone", type: "tel", required: false },
    audienceField(brief.audience),
    {
      id: "email_consent",
      label: "Email me about this event and other Connected University programs. I can unsubscribe at any time.",
      type: "email_consent",
      required: true,
    },
  ];
  return {
    title: variant % 2 === 0 ? `Register: ${brief.title}` : `Save your spot for ${brief.title}`,
    submitLabel: ["Register", "Save My Spot", "Count Me In"][variant % 3],
    fields: variant % 2 === 0 ? fields : fields.filter((f) => f.id !== "phone"),
  };
}

export class TemplateGenerator implements TextGenerator {
  readonly name = "template";

  async adCopy({ brief, variant }: GenerationContext, channel: Channel) {
    return build(adCandidates(brief, channel), AD_COPY_SPECS[channel], variant);
  }

  async landingPage({ brief, variant }: GenerationContext) {
    return build(landingCandidates(brief), LANDING_PAGE_SPEC, variant);
  }

  async registrationForm({ brief, variant }: GenerationContext) {
    return templateForm(brief, variant);
  }
}

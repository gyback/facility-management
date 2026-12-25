import type { ProblemCode, ValidationErrorCode, WarningCode } from "@/api/client";

/** A message for every code the API can send. A code without one does not compile (ADR-0017). */
type CodeMessages = Record<
  `problems.${ProblemCode}` | `validation.${ValidationErrorCode}` | `warnings.${WarningCode}`,
  string
>;

/** The source catalogue. Messages are ICU MessageFormat. */
export const en = {
  "app.name": "Facility Management",
  "app.page-title": "{page} – {app}",

  "loading.default": "Loading…",
  "loading.waking-up":
    "Waking up the service. This can take up to a minute when nobody has used it for a while.",

  saving: "Saving…",

  "sign-in.title": "Sign in",
  "sign-in.description": "Sign in to see your family’s places and stays.",
  "sign-in.action": "Sign in",
  "sign-in.failed": "Signing in didn’t work. Please try again.",
  "sign-out.action": "Sign out",
  "sign-out.incomplete":
    "You’re signed out of this app, but maybe not of the service you signed in with. Close the browser if others use this device.",

  "not-registered.title": "Ask for an invitation",
  "not-registered.description":
    "You’re signed in, but you haven’t been invited yet. Ask a family member who manages the place to send you an invitation link, then open it on this device.",

  "facilities.title": "Your places",
  "facilities.empty": "You don’t have access to any places yet.",
  "facilities.capacity": "{capacity, plural, one {Sleeps # person} other {Sleeps # people}}",
  "facilities.role.member": "You’re a member",
  "facilities.role.owner": "You’re an owner",
  "facilities.role.administrator": "You’re an administrator",

  "stays.title": "Stays at {facility}",
  "stays.title-without-facility": "Stays",
  "stays.all-facilities": "All your places",
  "stays.create": "Add a stay",
  "stays.range.from": "From",
  "stays.range.to": "Until",
  "stays.range.action": "Show",
  "stays.empty": "Nobody has planned a stay on these dates yet.",
  "stays.dates": "{arrival} to {departure}",
  "stays.party-size": "{people, plural, one {# person} other {# people}}",
  "stays.status.tentative": "Tentative",
  "stays.status.confirmed": "Confirmed",
  "stays.exclusive": "Has the place to itself",

  "stays.earlier": "Earlier",
  "stays.later": "Later",
  "stays.details": "All stays",

  "calendar.title": "Calendar",
  "calendar.explanation":
    "Each column is a night. The number is how many people stay that night, tentative stays included. The place sleeps {capacity, number}.",
  "calendar.over-capacity": "More people than the place sleeps",
  // The dates are already formatted.
  "calendar.nights": "Nights from {night}",
  "calendar.stays": "Stays in the nights from {night}",
  "calendar.night": "{night}: {people, plural, =0 {nobody} one {# person} other {# people}}",
  "calendar.night-over":
    "{night}: {people, plural, one {# person} other {# people}}, more than the {capacity, number} the place sleeps",
  "calendar.bar": "{owner} ({people, number})",
  "calendar.stay": "{owner} ({people, number}), {status}, {arrival} to {departure}. Show details",
  "calendar.exclusive-stay":
    "{owner} ({people, number}), {status}, has the place to itself, {arrival} to {departure}. Show details",

  "create-stay.title": "Add a stay",
  "create-stay.arrival": "Arrival",
  "create-stay.departure": "Departure",
  "create-stay.party-size": "Number of people",
  "create-stay.whole-number": "Use a whole number.",
  "create-stay.status": "How sure are you?",
  "create-stay.exclusive": "We want the place to ourselves. Nobody else can stay on these nights.",
  "create-stay.note": "Note (optional)",
  "create-stay.action": "Save stay",
  "create-stay.cancel": "Cancel",

  "stay-saved.title": "Your stay is saved",
  "stay-saved.action": "See the stays",

  "not-found.title": "Page not found",
  "not-found.description": "The link may be old or mistyped.",
  "not-found.action": "Go to the start page",

  "errors.title": "Something went wrong",
  "errors.retry": "Try again",
  "errors.reference": "Reference: {traceId}",
  "errors.config": "The app couldn’t start. Check your connection and try again.",
  "errors.network": "We couldn’t reach the service. Check your connection and try again.",
  "errors.unexpected": "Something unexpected happened. Please try again.",
  "errors.forbidden": "You’re not allowed to do this.",
  "errors.not-found": "We couldn’t find this. It may have been removed.",
  "errors.conflict": "This was changed in the meantime. Reload and try again.",
  "errors.rejected": "The service didn’t accept this. Check what you entered and try again.",
  "errors.unavailable": "The service isn’t available right now. Please try again in a moment.",

  "problems.already-facility-member": "You’re already a member of this place.",
  "problems.comment-deleted": "This comment has been deleted.",
  "problems.comment-thread-deleted": "This conversation has been deleted.",
  "problems.conflict": "This was changed in the meantime. Reload and try again.",
  "problems.exclusive-stay-overlaps":
    "Some of these nights are shared with another stay, and one of the two has the place to itself.",
  // For the same problem when the API says which nights. They are already formatted, and can be
  // shared with more than one stay.
  "exclusive-stay-overlaps-nights":
    "Someone else is staying on these nights, and a stay with the place to itself can’t share them: {nights}.",
  "problems.forbidden": "You’re not allowed to do this.",
  "problems.idempotency-key-in-use": "This is still being saved. Please wait a moment.",
  "problems.idempotency-key-invalid": "Something unexpected happened. Please try again.",
  "problems.idempotency-key-missing": "Something unexpected happened. Please try again.",
  "problems.idempotency-key-reused": "This was already saved with other details. Reload the page.",
  "problems.internal-error": "Something went wrong on our side. Please try again.",
  "problems.invitation-expired": "This invitation has expired. Ask for a new one.",
  "problems.last-facility-administrator": "A place needs at least one administrator.",
  "problems.malformed-request": "The service didn’t understand this. Reload and try again.",
  "problems.method-not-allowed": "The service didn’t understand this. Reload and try again.",
  "problems.not-found": "We couldn’t find this. It may have been removed.",
  "problems.stay-deleted": "This stay has been deleted.",
  "problems.unauthenticated": "You’ve been signed out. Please sign in again.",
  "problems.user-not-registered": "You need an invitation to do this.",
  "problems.validation-failed": "Some of the details need to be corrected.",

  // The dates are already formatted.
  "validation.date-out-of-range": "Must be between {minimum} and {maximum}.",
  "validation.must-be-after": "Must be later.",
  "validation.out-of-range": "Must be between {minimum, number} and {maximum, number}.",
  "validation.required": "This is required.",
  "validation.too-long": "Use at most {maxLength, plural, one {# character} other {# characters}}.",
  "validation.unknown-value": "Choose one of the options.",

  // For a warning code that this build does not know. The command succeeded.
  "unknown-warning":
    "This was saved, but there’s something you should check. Reload the page to see the latest version.",
  "warnings.capacity-exceeded":
    "{nights, plural, one {# night has} other {# nights have}} more people than the {capacity, number} the place sleeps.",
} as const satisfies CodeMessages & Record<string, string>;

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

  "language.title": "Language",

  "loading.default": "Loading…",
  "loading.waking-up":
    "Waking up the service. This can take up to a minute when nobody has used it for a while.",

  saving: "Saving…",
  "dialog.cancel": "Cancel",
  "forms.whole-number": "Use a whole number.",

  "sign-in.title": "Sign in",
  "sign-in.description": "Sign in to see your family’s places and stays.",
  "sign-in.invited": "You’ve been invited. Sign in to accept the invitation.",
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

  "facilities.create": "Add a place",

  "facility-fields.name": "Name",
  "facility-fields.capacity": "How many people it sleeps",

  "create-facility.title": "Add a place",
  "create-facility.action": "Save place",
  "create-facility.cancel": "Cancel",
  "create-facility.not-allowed.title": "You can’t add a place",
  "create-facility.not-allowed.description":
    "Only some people can add places. Ask the person who runs the service if you need to.",
  "create-facility.not-allowed.action": "Go to your places",

  "facility-settings.title": "Settings of {facility}",
  "facility-settings.title-without-facility": "Settings",
  "facility-settings.back": "Back to the stays",
  "facility-settings.administrators-only": "Only an administrator of the place can change these.",

  "change-facility.open": "Change",
  "change-facility.name": "Change name",
  "change-facility.capacity": "Change how many people it sleeps",
  "change-facility.capacity.description":
    "If you lower the number, stays that are already planned are kept. The calendar marks the nights that then have more people than the place sleeps.",
  "change-facility.action": "Save",
  "change-facility.done": "Your change is saved.",

  "profile.title": "Your profile",
  "profile.open": "Profile",
  "profile.back": "Go to your places",
  "profile.display-name": "Your name",

  "change-display-name.open": "Change",
  "change-display-name.title": "Change your name",
  "change-display-name.description":
    "Everyone you share a place with sees this name, also on the stays and comments you already have.",
  "change-display-name.action": "Save",
  "change-display-name.done": "Your new name is saved.",

  "stays.title": "Stays at {facility}",
  "stays.title-without-facility": "Stays",
  "stays.all-facilities": "All your places",
  "stays.members": "Members",
  "stays.settings": "Settings",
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
  "create-stay.action": "Save stay",
  "create-stay.cancel": "Cancel",

  "stay-fields.arrival": "Arrival",
  "stay-fields.departure": "Departure",
  "stay-fields.party-size": "Number of people",
  "stay-fields.status": "How sure are you?",
  "stay-fields.exclusive": "We want the place to ourselves. Nobody else can stay on these nights.",
  "stay-fields.note": "Note (optional)",

  "stay.title": "{owner}’s stay",
  "stay.title-own": "Your stay",
  "stay.title-without-owner": "Stay",
  "stay.back": "Back to the stays",
  "stay.owner": "Planned by",
  "stay.nights": "Arrival and departure",
  "stay.party-size": "Number of people",
  "stay.status": "Status",
  "stay.sharing": "Sharing the place",
  "stay.shared": "Others can stay on the same nights",
  "stay.note": "Note",
  "stay.no-note": "No note",
  // The date is already formatted.
  "stay.deleted": "This stay was deleted on {date}.",

  "change-stay.open": "Change",
  "change-stay.nights": "Change arrival and departure",
  "change-stay.party-size": "Change number of people",
  "change-stay.status": "Change status",
  "change-stay.exclusive": "Change sharing the place",
  "change-stay.note": "Change note",
  "change-stay.action": "Save",
  "change-stay.done": "Your change is saved.",

  "delete-stay.open": "Delete stay",
  "delete-stay.title": "Delete this stay?",
  "delete-stay.description":
    "It disappears from the calendar, together with its comments. You can’t undo this.",

  "comments.title": "Comments",
  "comments.empty": "Nobody has written a comment yet.",
  "comments.deleted": "Comment deleted",
  "comments.removed": "Comment removed by an administrator",
  // The dates are already formatted.
  "comments.edited": "Edited {date}",
  "comments.versions": "Versions",
  "comments.versions-label": "Versions of {name}’s comment from {date}",
  "comments.current-version": "Current version, written {date}",
  "comments.earlier-version": "Earlier version, written {date}",

  "post-comment.body": "Write a comment",
  "post-comment.action": "Post comment",
  "post-comment.done": "Your comment is posted.",

  "edit-comment.open": "Edit",
  "edit-comment.open-label": "Edit your comment from {date}",
  "edit-comment.title": "Edit your comment",
  "edit-comment.description":
    "Everyone who can see the comment can still read its earlier versions.",
  "edit-comment.body": "Comment",
  "edit-comment.action": "Save",
  "edit-comment.done": "Your comment is changed.",

  "delete-comment.open": "Delete",
  "delete-comment.open-label": "Delete {name}’s comment from {date}",
  "delete-comment.title": "Delete this comment?",
  "delete-comment.description":
    "The others will see that there was a comment, but not what it said. Administrators can still read it, with its earlier versions. You can’t undo this.",
  "delete-comment.action": "Delete comment",
  "delete-comment.done": "The comment is deleted.",

  "stay-saved.title": "Your stay is saved",
  "stay-saved.action": "See the stays",

  "roles.title": "Role",
  "roles.member": "Member",
  "roles.member.description": "Can see everyone’s stays and add their own.",
  "roles.owner": "Owner",
  "roles.owner.description": "Can do what a member can, and is listed as an owner of the place.",
  "roles.administrator": "Administrator",
  "roles.administrator.description":
    "Can also invite people, manage the members, change the place’s settings and delete anyone’s stays.",

  "accept-invitation.title": "Accept your invitation",
  "accept-invitation.description":
    "You’ve been invited to a place where the family plans its stays together.",
  "accept-invitation.joining-as": "You’ll join as {name}.",
  "accept-invitation.display-name": "Your name, as the others will see it",
  "accept-invitation.display-name.hint": "Optional. If you leave it empty, we’ll use {name}.",
  "accept-invitation.action": "Accept invitation",
  "accept-invitation.open-place": "Go to the place",
  "accept-invitation.open-places": "Go to your places",
  "accept-invitation.missing.title": "Open your invitation link",
  "accept-invitation.missing.description":
    "There’s no invitation here. Open the whole link that you were sent, or ask for a new one.",
  "accept-invitation.invitation-expired.title": "This invitation has expired",
  "accept-invitation.invitation-expired.description": "Nobody used it in time. Ask for a new one.",
  "accept-invitation.invitation-used.title": "This invitation has already been used",
  "accept-invitation.invitation-used.description":
    "Each invitation works for one person only. Ask for one of your own.",
  "accept-invitation.not-found.title": "We don’t know this invitation",
  "accept-invitation.not-found.description":
    "It may have been withdrawn, or part of the link is missing. Open the whole link again, or ask for a new one.",
  "accept-invitation.already-facility-member.title": "You’re already a member",
  "accept-invitation.already-facility-member.description":
    "You don’t need this invitation to open the place.",

  "members.title": "Members of {facility}",
  "members.title-without-facility": "Members",
  "members.back": "Back to the stays",
  "members.you": "{name} (you)",

  "change-role.open": "Change role",
  "change-role.title": "Change role of {name}",
  "change-role.self":
    "I understand that I’ll stop being an administrator, and that only another administrator can undo this.",
  "change-role.action": "Save role",
  // The role is already translated.
  "change-role.done": "{name} now has this role: {role}.",

  "remove-member.open": "Remove",
  "remove-member.open-label": "Remove {name}",
  "remove-member.title": "Remove {name}?",
  "remove-member.description":
    "They can no longer see or use the place. To come back, they need a new invitation.",
  "remove-member.self.title": "Remove yourself from {facility}?",
  "remove-member.self.description":
    "You can no longer see or use the place. To come back, you need a new invitation.",
  "remove-member.self.acknowledgement": "I understand that I’ll lose access.",
  "remove-member.done": "{name} has been removed.",

  "invite.title": "Invite someone",
  "invite.action": "Create invitation link",
  "invitation-link.title": "The invitation is ready",
  "invitation-link.description":
    "Copy the link and send it to the person you’re inviting. It works once, for whoever accepts it first. We can’t show it again.",
  "invitation-link.label": "Invitation link",
  // The dates are already formatted.
  "invitation-link.expires": "Works until {date}.",
  "invitation-link.copy": "Copy link",
  "invitation-link.copied": "The link is copied.",
  "invitation-link.failed": "We couldn’t copy the link. Select it and copy it yourself.",
  "invitation-link.done": "Done",

  "invitations.title": "Pending invitations",
  "invitations.empty": "There are no invitations waiting to be accepted.",
  "invitations.created": "Created {date}",
  "invitations.expires": "Works until {date}",
  "revoke-invitation.open": "Revoke",
  "revoke-invitation.open-label": "Revoke the invitation from {date}: {role}",
  "revoke-invitation.title": "Revoke this invitation?",
  "revoke-invitation.description": "Its link stops working. You can’t undo this.",
  "revoke-invitation.done": "The invitation has been revoked.",

  "help.title": "Help",
  "help.back": "Go to your places",
  "help.waking-up.title": "Why does it sometimes take a while to open?",
  "help.waking-up.reason":
    "The service goes to sleep when nobody is using it, because that keeps it free to run. The first person to open it after a quiet spell, often the first one that day, has to wait while it wakes up.",
  "help.waking-up.message": "You’ll then see this message:",
  "help.waking-up.advice":
    "Nothing is wrong, and you don’t need to do anything. Keep the page open, and it carries on by itself. After that, it’s quick for everyone until the next quiet spell.",
  "help.waking-up.failed":
    "If you see an error instead, wait a minute and try again. If that doesn’t help, tell the person who runs the service.",

  "not-found.title": "Page not found",
  "not-found.description": "The link may be old or mistyped.",
  "not-found.action": "Go to the start page",

  "errors.title": "Something went wrong",
  "errors.reload": "We couldn’t load the latest. What you see may be out of date.",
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
  "problems.invitation-used": "This invitation has already been used. Ask for a new one.",
  "problems.last-facility-administrator":
    "A place needs at least one administrator. Make someone else an administrator first.",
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

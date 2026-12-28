import type { Catalogue } from "./catalogues";

/** Swedish. The comments in en.ts say what the values are. */
export const sv: Catalogue = {
  "app.name": "Facility Management",
  "app.page-title": "{page} – {app}",

  "language.title": "Språk",

  "loading.default": "Laddar…",
  "loading.waking-up":
    "Tjänsten håller på att vakna. Det kan ta upp till en minut när ingen har använt den på ett tag.",

  saving: "Sparar…",
  "dialog.cancel": "Avbryt",
  "forms.whole-number": "Ange ett heltal.",

  "sign-in.title": "Logga in",
  "sign-in.description": "Logga in för att se familjens ställen och vistelser.",
  "sign-in.invited": "Du har fått en inbjudan. Logga in för att tacka ja till den.",
  "sign-in.action": "Logga in",
  "sign-in.failed": "Det gick inte att logga in. Försök igen.",
  "sign-out.action": "Logga ut",
  "sign-out.incomplete":
    "Du är utloggad från den här appen, men kanske inte från tjänsten du loggade in med. Stäng webbläsaren om andra använder den här enheten.",

  "not-registered.title": "Be om en inbjudan",
  "not-registered.description":
    "Du är inloggad, men du har inte blivit inbjuden än. Be någon i familjen som sköter stället att skicka en inbjudningslänk till dig, och öppna den sedan på den här enheten.",

  "facilities.title": "Dina ställen",
  "facilities.empty": "Du har inte tillgång till några ställen än.",
  "facilities.capacity":
    "{capacity, plural, one {Sovplats för # person} other {Sovplats för # personer}}",
  "facilities.role.member": "Du är medlem",
  "facilities.role.owner": "Du är ägare",
  "facilities.role.administrator": "Du är administratör",

  "facilities.create": "Lägg till ett ställe",

  "facility-fields.name": "Namn",
  "facility-fields.capacity": "Hur många som kan sova där",

  "create-facility.title": "Lägg till ett ställe",
  "create-facility.action": "Spara stället",
  "create-facility.cancel": "Avbryt",
  "create-facility.not-allowed.title": "Du kan inte lägga till ett ställe",
  "create-facility.not-allowed.description":
    "Bara vissa personer kan lägga till ställen. Kontakta den som driver tjänsten om du behöver göra det.",
  "create-facility.not-allowed.action": "Gå till dina ställen",

  "facility-settings.title": "Inställningar för {facility}",
  "facility-settings.title-without-facility": "Inställningar",
  "facility-settings.back": "Tillbaka till vistelserna",
  "facility-settings.administrators-only": "Bara en administratör för stället kan ändra det här.",

  "change-facility.open": "Ändra",
  "change-facility.name": "Ändra namn",
  "change-facility.capacity": "Ändra hur många som kan sova där",
  "change-facility.capacity.description":
    "Om du sänker antalet finns redan planerade vistelser kvar. Kalendern markerar de nätter som då har fler personer än stället har sovplats för.",
  "change-facility.action": "Spara",
  "change-facility.done": "Din ändring är sparad.",

  "profile.title": "Din profil",
  "profile.open": "Profil",
  "profile.back": "Gå till dina ställen",
  "profile.display-name": "Ditt namn",

  "change-display-name.open": "Ändra",
  "change-display-name.title": "Ändra ditt namn",
  "change-display-name.description":
    "Alla som du delar ett ställe med ser det här namnet, även på de vistelser och kommentarer som du redan har.",
  "change-display-name.action": "Spara",
  "change-display-name.done": "Ditt nya namn är sparat.",

  "stays.title": "Vistelser på {facility}",
  "stays.title-without-facility": "Vistelser",
  "stays.all-facilities": "Alla dina ställen",
  "stays.members": "Medlemmar",
  "stays.settings": "Inställningar",
  "stays.create": "Lägg till en vistelse",
  "stays.range.from": "Från",
  "stays.range.to": "Till",
  "stays.range.action": "Visa",
  "stays.empty": "Ingen har planerat någon vistelse de här datumen än.",
  "stays.dates": "{arrival} till {departure}",
  "stays.party-size": "{people, plural, one {# person} other {# personer}}",
  "stays.status.tentative": "Preliminär",
  "stays.status.confirmed": "Bekräftad",
  "stays.exclusive": "Har stället för sig själv",

  "stays.earlier": "Tidigare",
  "stays.later": "Senare",
  "stays.details": "Alla vistelser",

  "calendar.title": "Kalender",
  "calendar.explanation":
    "Varje kolumn är en natt. Siffran visar hur många som sover där den natten, även preliminära vistelser. Stället har sovplats för {capacity, number}.",
  "calendar.over-capacity": "Fler personer än stället har sovplats för",
  "calendar.nights": "Nätter från {night}",
  "calendar.stays": "Vistelser under nätterna från {night}",
  "calendar.night": "{night}: {people, plural, =0 {ingen} one {# person} other {# personer}}",
  "calendar.night-over":
    "{night}: {people, plural, one {# person} other {# personer}}, fler än de {capacity, number} som stället har sovplats för",
  "calendar.bar": "{owner} ({people, number})",
  "calendar.stay":
    "{owner} ({people, number}), {status}, {arrival} till {departure}. Visa detaljer",
  "calendar.exclusive-stay":
    "{owner} ({people, number}), {status}, har stället för sig själv, {arrival} till {departure}. Visa detaljer",

  "create-stay.title": "Lägg till en vistelse",
  "create-stay.action": "Spara vistelsen",
  "create-stay.cancel": "Avbryt",

  "stay-fields.arrival": "Ankomst",
  "stay-fields.departure": "Avresa",
  "stay-fields.party-size": "Antal personer",
  "stay-fields.status": "Hur säkert är det?",
  "stay-fields.exclusive":
    "Vi vill ha stället för oss själva. Ingen annan kan bo där de här nätterna.",
  "stay-fields.note": "Anteckning (valfritt)",

  // Not "{owner}s vistelse": a name that ends in s takes no extra s.
  "stay.title": "Vistelse för {owner}",
  "stay.title-own": "Din vistelse",
  "stay.title-without-owner": "Vistelse",
  "stay.back": "Tillbaka till vistelserna",
  "stay.owner": "Planerad av",
  "stay.nights": "Ankomst och avresa",
  "stay.party-size": "Antal personer",
  "stay.status": "Status",
  "stay.sharing": "Dela stället",
  "stay.shared": "Andra kan bo där samma nätter",
  "stay.note": "Anteckning",
  "stay.no-note": "Ingen anteckning",
  "stay.deleted": "Den här vistelsen togs bort {date}.",

  "change-stay.open": "Ändra",
  "change-stay.nights": "Ändra ankomst och avresa",
  "change-stay.party-size": "Ändra antal personer",
  "change-stay.status": "Ändra status",
  "change-stay.exclusive": "Ändra om stället delas",
  "change-stay.note": "Ändra anteckning",
  "change-stay.action": "Spara",
  "change-stay.done": "Din ändring är sparad.",

  "delete-stay.open": "Ta bort vistelsen",
  "delete-stay.title": "Ta bort den här vistelsen?",
  "delete-stay.description":
    "Den försvinner från kalendern tillsammans med sina kommentarer. Du kan inte ångra det här.",

  "comments.title": "Kommentarer",
  "comments.empty": "Ingen har skrivit någon kommentar än.",
  "comments.deleted": "Kommentaren är borttagen",
  "comments.removed": "Kommentaren togs bort av en administratör",
  "comments.edited": "Redigerad {date}",
  "comments.versions": "Versioner",
  "comments.versions-label": "Versioner av kommentaren från {name}, {date}",
  "comments.current-version": "Nuvarande version, skriven {date}",
  "comments.earlier-version": "Tidigare version, skriven {date}",

  "post-comment.body": "Skriv en kommentar",
  "post-comment.action": "Publicera kommentaren",
  "post-comment.done": "Din kommentar är publicerad.",

  "edit-comment.open": "Redigera",
  "edit-comment.open-label": "Redigera din kommentar från {date}",
  "edit-comment.title": "Redigera din kommentar",
  "edit-comment.description":
    "Alla som kan se kommentaren kan fortfarande läsa dess tidigare versioner.",
  "edit-comment.body": "Kommentar",
  "edit-comment.action": "Spara",
  "edit-comment.done": "Din kommentar är ändrad.",

  "delete-comment.open": "Ta bort",
  "delete-comment.open-label": "Ta bort kommentaren från {name}, {date}",
  "delete-comment.title": "Ta bort den här kommentaren?",
  "delete-comment.description":
    "De andra ser att det fanns en kommentar, men inte vad det stod i den. Administratörer kan fortfarande läsa den, med dess tidigare versioner. Du kan inte ångra det här.",
  "delete-comment.action": "Ta bort kommentaren",
  "delete-comment.done": "Kommentaren är borttagen.",

  "stay-saved.title": "Din vistelse är sparad",
  "stay-saved.action": "Se vistelserna",

  "roles.title": "Roll",
  "roles.member": "Medlem",
  "roles.member.description": "Kan se allas vistelser och lägga till egna.",
  "roles.owner": "Ägare",
  "roles.owner.description": "Kan göra samma saker som en medlem och visas som ägare till stället.",
  "roles.administrator": "Administratör",
  "roles.administrator.description":
    "Kan också bjuda in personer, hantera medlemmarna, ändra ställets inställningar och ta bort allas vistelser.",

  "accept-invitation.title": "Tacka ja till din inbjudan",
  "accept-invitation.description":
    "Du har blivit inbjuden till ett ställe där familjen planerar sina vistelser tillsammans.",
  "accept-invitation.joining-as": "Du går med som {name}.",
  "accept-invitation.display-name": "Ditt namn, så som de andra ser det",
  "accept-invitation.display-name.hint":
    "Valfritt. Om du lämnar det tomt använder vi namnet {name}.",
  "accept-invitation.action": "Tacka ja",
  "accept-invitation.open-place": "Gå till stället",
  "accept-invitation.open-places": "Gå till dina ställen",
  "accept-invitation.missing.title": "Öppna din inbjudningslänk",
  "accept-invitation.missing.description":
    "Det finns ingen inbjudan här. Öppna hela länken som du fick, eller be om en ny.",
  "accept-invitation.invitation-expired.title": "Inbjudan har gått ut",
  "accept-invitation.invitation-expired.description": "Ingen använde den i tid. Be om en ny.",
  "accept-invitation.invitation-used.title": "Inbjudan har redan använts",
  "accept-invitation.invitation-used.description":
    "Varje inbjudan gäller bara för en person. Be om en egen.",
  "accept-invitation.not-found.title": "Vi känner inte till den här inbjudan",
  "accept-invitation.not-found.description":
    "Den kan ha återkallats, eller så saknas en del av länken. Öppna hela länken igen, eller be om en ny.",
  "accept-invitation.already-facility-member.title": "Du är redan medlem",
  "accept-invitation.already-facility-member.description":
    "Du behöver inte den här inbjudan för att öppna stället.",

  "members.title": "Medlemmar i {facility}",
  "members.title-without-facility": "Medlemmar",
  "members.back": "Tillbaka till vistelserna",
  "members.you": "{name} (du)",

  "change-role.open": "Ändra roll",
  "change-role.title": "Ändra roll för {name}",
  "change-role.self":
    "Jag förstår att jag slutar vara administratör, och att bara en annan administratör kan ångra det.",
  "change-role.action": "Spara rollen",
  "change-role.done": "{name} har nu den här rollen: {role}.",

  "remove-member.open": "Ta bort",
  "remove-member.open-label": "Ta bort {name}",
  "remove-member.title": "Ta bort {name}?",
  "remove-member.description":
    "Personen kan inte längre se eller använda stället, och behöver en ny inbjudan för att komma tillbaka.",
  "remove-member.self.title": "Ta bort dig själv från {facility}?",
  "remove-member.self.description":
    "Du kan inte längre se eller använda stället, och behöver en ny inbjudan för att komma tillbaka.",
  "remove-member.self.acknowledgement": "Jag förstår att jag förlorar min åtkomst.",
  "remove-member.done": "{name} har tagits bort.",

  "invite.title": "Bjud in någon",
  "invite.action": "Skapa inbjudningslänk",
  "invitation-link.title": "Inbjudan är klar",
  "invitation-link.description":
    "Kopiera länken och skicka den till den du vill bjuda in. Den fungerar en gång, för den som först tackar ja. Vi kan inte visa den igen.",
  "invitation-link.label": "Inbjudningslänk",
  "invitation-link.expires": "Gäller till {date}.",
  "invitation-link.copy": "Kopiera länken",
  "invitation-link.copied": "Länken är kopierad.",
  "invitation-link.failed": "Vi kunde inte kopiera länken. Markera den och kopiera den själv.",
  "invitation-link.done": "Klar",

  "invitations.title": "Väntande inbjudningar",
  "invitations.empty": "Det finns inga inbjudningar som väntar på svar.",
  "invitations.created": "Skapad {date}",
  "invitations.expires": "Gäller till {date}",
  "revoke-invitation.open": "Återkalla",
  "revoke-invitation.open-label": "Återkalla inbjudan från {date}: {role}",
  "revoke-invitation.title": "Återkalla den här inbjudan?",
  "revoke-invitation.description": "Länken slutar fungera. Du kan inte ångra det här.",
  "revoke-invitation.done": "Inbjudan har återkallats.",

  "help.title": "Hjälp",
  "help.back": "Gå till dina ställen",
  "help.waking-up.title": "Varför tar det ibland en stund att öppna?",
  "help.waking-up.reason":
    "Tjänsten somnar när ingen använder den, för då kostar den ingenting att driva. Den första som öppnar den efter en lugn stund, ofta den första för dagen, får vänta medan den vaknar.",
  "help.waking-up.message": "Då ser du det här meddelandet:",
  "help.waking-up.advice":
    "Inget är fel, och du behöver inte göra något. Låt sidan vara öppen, så fortsätter den av sig själv. Sedan går det snabbt för alla fram till nästa lugna stund.",
  "help.waking-up.failed":
    "Om du ser ett fel i stället, vänta en minut och försök igen. Om det inte hjälper, säg till den som driver tjänsten.",

  "not-found.title": "Sidan hittades inte",
  "not-found.description": "Länken kan vara gammal eller felskriven.",
  "not-found.action": "Gå till startsidan",

  "errors.title": "Något gick fel",
  "errors.reload": "Vi kunde inte hämta det senaste. Det du ser kan vara inaktuellt.",
  "errors.retry": "Försök igen",
  "errors.reference": "Referens: {traceId}",
  "errors.config": "Appen kunde inte starta. Kontrollera din anslutning och försök igen.",
  "errors.network": "Vi kunde inte nå tjänsten. Kontrollera din anslutning och försök igen.",
  "errors.unexpected": "Något oväntat hände. Försök igen.",
  "errors.forbidden": "Du har inte behörighet att göra det här.",
  "errors.not-found": "Vi kunde inte hitta det här. Det kan ha tagits bort.",
  "errors.conflict": "Det här har ändrats under tiden. Ladda om sidan och försök igen.",
  "errors.rejected":
    "Tjänsten godtog inte det här. Kontrollera det du har fyllt i och försök igen.",
  "errors.unavailable": "Tjänsten är inte tillgänglig just nu. Försök igen om en stund.",

  "problems.already-facility-member": "Du är redan medlem i det här stället.",
  "problems.comment-deleted": "Den här kommentaren har tagits bort.",
  "problems.comment-thread-deleted": "Den här konversationen har tagits bort.",
  "problems.conflict": "Det här har ändrats under tiden. Ladda om sidan och försök igen.",
  "problems.exclusive-stay-overlaps":
    "Några av de här nätterna delas med en annan vistelse, och en av de två har stället för sig själv.",
  "exclusive-stay-overlaps-nights":
    "Någon annan bor där de här nätterna, och en vistelse som har stället för sig själv kan inte dela dem: {nights}.",
  "problems.forbidden": "Du har inte behörighet att göra det här.",
  "problems.idempotency-key-in-use": "Det här håller fortfarande på att sparas. Vänta en stund.",
  "problems.idempotency-key-invalid": "Något oväntat hände. Försök igen.",
  "problems.idempotency-key-missing": "Något oväntat hände. Försök igen.",
  "problems.idempotency-key-reused":
    "Det här har redan sparats med andra uppgifter. Ladda om sidan.",
  "problems.internal-error": "Något gick fel hos oss. Försök igen.",
  "problems.invitation-expired": "Inbjudan har gått ut. Be om en ny.",
  "problems.invitation-used": "Inbjudan har redan använts. Be om en ny.",
  "problems.last-facility-administrator":
    "Ett ställe behöver minst en administratör. Gör någon annan till administratör först.",
  "problems.malformed-request": "Tjänsten förstod inte det här. Ladda om sidan och försök igen.",
  "problems.method-not-allowed": "Tjänsten förstod inte det här. Ladda om sidan och försök igen.",
  "problems.not-found": "Vi kunde inte hitta det här. Det kan ha tagits bort.",
  "problems.stay-deleted": "Den här vistelsen har tagits bort.",
  "problems.unauthenticated": "Du har loggats ut. Logga in igen.",
  "problems.user-not-registered": "Du behöver en inbjudan för att göra det här.",
  "problems.validation-failed": "Några av uppgifterna behöver rättas.",

  "validation.date-out-of-range": "Måste vara mellan {minimum} och {maximum}.",
  "validation.must-be-after": "Måste vara senare.",
  "validation.out-of-range": "Måste vara mellan {minimum, number} och {maximum, number}.",
  "validation.required": "Det här måste fyllas i.",
  "validation.too-long": "Använd högst {maxLength, plural, one {# tecken} other {# tecken}}.",
  "validation.unknown-value": "Välj ett av alternativen.",

  "unknown-warning":
    "Det här sparades, men det är något du bör kontrollera. Ladda om sidan för att se den senaste versionen.",
  "warnings.capacity-exceeded":
    "{nights, plural, one {# natt har} other {# nätter har}} fler personer än de {capacity, number} som stället har sovplats för.",
};

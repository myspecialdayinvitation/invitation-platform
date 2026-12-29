/** "Good morning" / "Good afternoon" / "Good evening" for the admin's local time. */
export function timeOfDayGreeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** First name from the profile display name, or a tidy version of the email's local part. */
export function greetingName(
  displayName: string | null | undefined,
  email: string | null | undefined,
): string {
  const fromName = displayName?.trim().split(/\s+/)[0];
  if (fromName) return fromName;
  const local = (email ?? '').split('@')[0]?.split(/[._+-]/)[0] ?? '';
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : '';
}

// Helpers for <input type="datetime-local">, which works in the admin's local time zone.

/** epoch ms -> "YYYY-MM-DDTHH:mm" in local time ('' for null). */
export function toDateTimeLocal(ms: number | null | undefined): string {
    if (ms === null || ms === undefined) return '';
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" (local) -> Date, or null if empty/invalid. */
export function fromDateTimeLocal(value: string): Date | null {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

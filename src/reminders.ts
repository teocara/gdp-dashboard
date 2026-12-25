import { addDays, localNow, monday, weekday } from "./dates";
import { sendPush, type Subscription } from "./push";

const WINDOW = 120; // A late run may still send within two hours, never at night.
const SNOOZE = 120;
const LAST_SNOOZE = 22 * 60;
const QUIET_AFTER = 5; // Unanswered reminders before slowing to Monday and Thursday.

export interface ReminderFacts {
  date: string;
  minute: number;
  hour: number;
  goal: number;
  doneToday: boolean;
  doneThisWeek: number;
  mood: string | null;
  unanswered: number;
  sent: boolean;
  snoozeMin: number | null;
  snoozeSent: boolean;
}

export type Due = "first" | "snooze" | null;

export function reminderDue(f: ReminderFacts): Due {
  if (f.doneToday || f.mood === "Male" || f.doneThisWeek >= f.goal) return null;
  const inWindow = (from: number) => f.minute >= from && f.minute < from + WINDOW;
  // A snooze was asked for by the person, so the slower rhythm does not apply to it.
  if (f.snoozeMin !== null) return !f.snoozeSent && inWindow(f.snoozeMin) ? "snooze" : null;
  if (f.sent || !inWindow(f.hour * 60)) return null;
  if (f.unanswered >= QUIET_AFTER && ![0, 3].includes(weekday(f.date))) return null;
  return "first";
}

/** Two hours after now, or after the usual time if that is still ahead; null when too late today. */
export function snoozeMinute(minute: number, hour: number): number | null {
  const at = Math.max(minute, hour * 60) + SNOOZE;
  return at <= LAST_SNOOZE ? at : null;
}

interface Row {
  id: string; name: string; tz: string; goal: number; hour: number;
}

export async function runReminders(env: Env, at: Date): Promise<void> {
  const { results } = await env.DB.prepare(
    "SELECT id, name, tz, goal, hour FROM users WHERE id IN (SELECT user_id FROM push_subs)",
  ).all<Row>();
  for (const user of results) {
    try {
      await remind(env, user, at);
    } catch (e) {
      console.error(JSON.stringify({ event: "reminder_failed", user: user.id, error: String(e) }));
    }
  }
}

async function remind(env: Env, user: Row, at: Date): Promise<void> {
  const { date, minute } = localNow(at, user.tz);
  const f = await env.DB.prepare(
    `SELECT
       EXISTS(SELECT 1 FROM days WHERE user_id = ?1 AND date = ?2) AS done,
       (SELECT COUNT(*) FROM days WHERE user_id = ?1 AND date BETWEEN ?3 AND ?4) AS week,
       (SELECT mood FROM feelings WHERE user_id = ?1 AND date = ?2) AS mood,
       (SELECT COUNT(*) FROM reminders WHERE user_id = ?1 AND (sent = 1 OR snooze_sent = 1) AND date < ?2
          AND date > COALESCE((SELECT MAX(date) FROM days WHERE user_id = ?1), '')) AS unanswered,
       (SELECT sent FROM reminders WHERE user_id = ?1 AND date = ?2) AS sent,
       (SELECT snooze_min FROM reminders WHERE user_id = ?1 AND date = ?2) AS snoozeMin,
       (SELECT snooze_sent FROM reminders WHERE user_id = ?1 AND date = ?2) AS snoozeSent`,
  ).bind(user.id, date, monday(date), addDays(monday(date), 6)).first<{
    done: number; week: number; mood: string | null; unanswered: number;
    sent: number | null; snoozeMin: number | null; snoozeSent: number | null;
  }>();
  if (!f) return;
  const due = reminderDue({
    date, minute, hour: user.hour, goal: user.goal, doneToday: !!f.done, doneThisWeek: f.week, mood: f.mood,
    unanswered: f.unanswered, sent: !!f.sent, snoozeMin: f.snoozeMin, snoozeSent: !!f.snoozeSent,
  });
  if (!due) return;

  // Claim before sending, so two overlapping runs cannot both send.
  const column = due === "first" ? "sent" : "snooze_sent";
  const claim = await env.DB.prepare(
    `INSERT INTO reminders (user_id, date, ${column}) VALUES (?1, ?2, 1)
     ON CONFLICT (user_id, date) DO UPDATE SET ${column} = 1 WHERE ${column} = 0`,
  ).bind(user.id, date).run();
  if (!claim.meta.changes) return;

  const subs = await env.DB.prepare("SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?")
    .bind(user.id).all<Subscription>();
  const message = JSON.stringify({ title: `Ciao ${user.name}!`, body: "Due minuti di stretching? Tocca per segnarlo." });
  let delivered = false;
  for (const sub of subs.results) {
    let status = 0;
    try {
      status = await sendPush(sub, message, env);
    } catch (e) {
      console.error(JSON.stringify({ event: "push_error", user: user.id, error: String(e) }));
    }
    if (status >= 200 && status < 300) delivered = true;
    else console.warn(JSON.stringify({ event: "push_rejected", user: user.id, status }));
    if (status === 404 || status === 410) {
      await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(sub.endpoint).run();
    }
  }
  if (!delivered) {
    // Let the next run try again while the window is open.
    await env.DB.prepare(`UPDATE reminders SET ${column} = 0 WHERE user_id = ? AND date = ?`).bind(user.id, date).run();
  }
}

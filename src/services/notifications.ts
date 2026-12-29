import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { parseISODate } from '../domain/dates';
import { formatPaise } from '../domain/money';
import { BillInstanceView } from '../domain/types';

const BACKUP_REMINDER_ID = 'vault_v2_backup_reminder';
const BILL_REMINDER_PREFIX = 'vault_v2_bill_';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

/**
 * Re-schedules local due-date reminders for upcoming unpaid bills.
 * Respects `hideSensitive` by hiding exact amounts and bill names when enabled.
 */
export async function syncBillReminders(
  upcomingViews: BillInstanceView[],
  options: { enabled: boolean; hideSensitive: boolean }
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item.identifier.startsWith(BILL_REMINDER_PREFIX)) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
    if (!options.enabled) return;

    const granted = await ensureNotificationPermission();
    if (!granted) return;

    const nowMs = Date.now();
    const candidates = upcomingViews
      .filter((v) => v.displayStatus === 'upcoming' && v.definition.reminderEnabled)
      .slice(0, 20);

    for (const v of candidates) {
      const { year, month, day } = parseISODate(v.instance.dueDate);
      const triggerDate = new Date(year, month - 1, day, 9, 0, 0);
      triggerDate.setDate(triggerDate.getDate() - v.definition.reminderDaysBefore);

      if (triggerDate.getTime() <= nowMs + 60_000) continue;

      await Notifications.scheduleNotificationAsync({
        identifier: `${BILL_REMINDER_PREFIX}${v.instance.id}`,
        content: {
          title: options.hideSensitive ? 'Upcoming Bill' : `${v.definition.name} due soon`,
          body: options.hideSensitive
            ? 'Open Vault to review your upcoming bill.'
            : `${formatPaise(v.instance.expectedAmountPaise)} due on ${v.instance.dueDate}.`,
          data: { route: `/bill/${v.instance.id}` },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
        },
      });
    }
  } catch {
    // Non-fatal: notifications should never break financial operations
  }
}

export async function toggleBackupReminder(
  enabled: boolean,
  hideSensitive = true
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await Notifications.cancelScheduledNotificationAsync(BACKUP_REMINDER_ID);
    if (!enabled) return true;
    const granted = await ensureNotificationPermission();
    if (!granted) return false;
    await Notifications.scheduleNotificationAsync({
      identifier: BACKUP_REMINDER_ID,
      content: {
        title: 'Vault Backup Reminder',
        body: hideSensitive
          ? 'Open Vault Settings to save a local backup.'
          : 'It has been a few days — consider saving a verified backup snapshot.',
        data: { route: '/settings/backup' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 72 * 60 * 60,
        repeats: true,
      },
    });
    return true;
  } catch {
    return false;
  }
}

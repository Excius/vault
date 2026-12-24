import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const BACKUP_REMINDER_ID = 'vault-backup-reminder-48h';
const FORTY_EIGHT_HOURS_SECONDS = 48 * 60 * 60;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

/**
 * Schedules a gentle ~48 hour reminder telling the user a backup is due.
 * Does NOT perform any automatic background upload.
 */
export async function scheduleBackupReminder(hideSensitive = true): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  try {
    await Notifications.cancelScheduledNotificationAsync(BACKUP_REMINDER_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: BACKUP_REMINDER_ID,
      content: {
        title: 'Vault Backup Due',
        body: hideSensitive
          ? 'Open backup settings to save an encrypted snapshot.'
          : '48 hours since your last backup reminder. Tap to back up now.',
        data: { route: '/backup' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: FORTY_EIGHT_HOURS_SECONDS,
        repeats: true,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelBackupReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(BACKUP_REMINDER_ID);
  } catch {
    // Ignore if not scheduled
  }
}

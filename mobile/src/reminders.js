// Local reminders (expo-notifications): 3 helpful nudges a day, opt-out in Settings.
// Remote push (OneSignal) lives in push.js. Local copy is rotated by weekday so it stays fresh.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { load, save } from './storage';
import { planReminders } from './reminderPlan';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
}
export const getLocalReminders = () => load('localReminders', true); // on by default; opt out in Settings
export async function setLocalReminders(on) { await save('localReminders', !!on); return syncReminders(on ? true : false, on); }
async function allowed(ask) {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!ask || !cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}
/** Re-plan the next 7 days. ask=true may show the iOS permission prompt. */
export async function syncReminders(enabledOverride, ask = false) {
  if (Platform.OS === 'web') return false;
  try {
    const on = enabledOverride === undefined ? await getLocalReminders() : enabledOverride;
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!on || !(await allowed(ask))) return false;
    for (const r of planReminders(new Date(), 7)) {
      await Notifications.scheduleNotificationAsync({ identifier: r.id, content: { title: r.title, body: r.body, data: { kind: r.kind } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date } });
    }
    return true;
  } catch (e) { return false; }
}

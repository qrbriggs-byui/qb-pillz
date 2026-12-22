(() => {
  'use strict';

  const SETTING_KEY = 'pill-tracker-notifications-enabled';
  const MAX_TIMEOUT = 2_147_483_647;
  let timerId;
  let started = false;
  let running = false;
  let rerunRequested = false;

  function enabled() {
    try {
      return localStorage.getItem(SETTING_KEY) === 'true';
    } catch {
      return false;
    }
  }

  function report(message) {
    window.dispatchEvent(new CustomEvent('pill-notification-status', { detail: { message } }));
  }

  function scheduleNext(dueTimes, now) {
    if (timerId !== undefined) clearTimeout(timerId);
    timerId = undefined;
    const nextDueAt = dueTimes.filter((time) => time > now).sort((a, b) => a - b)[0];
    if (nextDueAt === undefined) return;
    timerId = setTimeout(() => {
      timerId = undefined;
      refresh();
    }, Math.min(Math.max(0, nextDueAt - Date.now()), MAX_TIMEOUT));
  }

  async function checkAndSchedule() {
    if (timerId !== undefined) clearTimeout(timerId);
    timerId = undefined;
    if (!enabled() || !('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;

    const [pills, doses] = await Promise.all([PillTrackerDB.getAllPills(), PillTrackerDB.getAllDoses()]);
    const dosesByPill = new Map();
    for (const dose of doses) {
      const list = dosesByPill.get(dose.pillId) || [];
      list.push(dose);
      dosesByPill.set(dose.pillId, list);
    }

    const dueItems = [];
    for (const pill of pills) {
      const info = PillNotifications.getDueInfo(pill, dosesByPill.get(pill.id) || []);
      if (info?.dueAt !== null && info?.dueAt !== undefined) dueItems.push({ pill, dueAt: info.dueAt });
    }

    let registration;
    try {
      registration = await navigator.serviceWorker.ready;
      if (!registration.active) throw new Error('The service worker is not active.');
    } catch (error) {
      report(`System notifications are unavailable: ${error.message}`);
      return;
    }

    const now = Date.now();
    for (const { pill, dueAt } of dueItems) {
      if (dueAt > now) continue;
      let claimed;
      try {
        claimed = await PillTrackerDB.claimPillNotification(pill.id, dueAt);
      } catch (error) {
        report(`The reminder for ${pill.name} could not be prepared: ${error.message}`);
        continue;
      }
      if (!claimed) continue;

      const eventKey = PillNotifications.eventKey(pill.id, dueAt);
      try {
        await registration.showNotification(`Pill due: ${pill.name}`, {
          body: 'It is time to take this dose.',
          icon: new URL('./icons/pill.svg', registration.scope).href,
          tag: `pill-dose-${eventKey}`,
          renotify: false,
          actions: [{ action: 'open-tracker', title: 'Open tracker' }],
          data: {
            url: new URL('./index.html', registration.scope).href,
            pillId: pill.id,
            dueAt
          }
        });
        report(`Reminder sent for ${pill.name}.`);
      } catch (error) {
        try {
          await PillTrackerDB.releasePillNotificationClaim(pill.id, dueAt);
        } catch (releaseError) {
          report(`The reminder for ${pill.name} could not be sent or reset: ${releaseError.message}`);
          continue;
        }
        report(`The reminder for ${pill.name} could not be sent: ${error.message}`);
      }
    }

    scheduleNext(dueItems.map((item) => item.dueAt), Date.now());
  }

  async function refresh() {
    if (running) {
      rerunRequested = true;
      return;
    }
    running = true;
    try {
      do {
        rerunRequested = false;
        await checkAndSchedule();
      } while (rerunRequested);
    } catch (error) {
      report(`Due reminders could not be checked: ${error.message}`);
    } finally {
      running = false;
    }
  }

  function start() {
    if (started) return;
    started = true;
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refresh();
    });
    window.addEventListener('pill-notification-setting-change', refresh);
    refresh();
  }

  globalThis.PillNotificationScheduler = Object.freeze({ start, refresh });
})();

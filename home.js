const storageMessage = document.querySelector('#storage-message');
const addPillButton = document.querySelector('#add-pill-button');
const addPillSection = document.querySelector('#add-pill-section');
const emptyAddPillButton = document.querySelector('#empty-add-pill-button');
const pillDialog = document.querySelector('#pill-dialog');
const pillForm = document.querySelector('#pill-form');
const formError = document.querySelector('#form-error');
const pillList = document.querySelector('#pill-list');
const emptyState = document.querySelector('#empty-state');
const doseDialog = document.querySelector('#dose-dialog');
const doseForm = document.querySelector('#dose-form');
const doseTimeInput = document.querySelector('#dose-taken-at');
const dosePillName = document.querySelector('#dose-pill-name');
const doseFormError = document.querySelector('#dose-form-error');
const notificationToggle = document.querySelector('#notification-toggle');
const notificationStatus = document.querySelector('#notification-settings-status');
let selectedPillForDose;
const notificationSettingKey = 'pill-tracker-notifications-enabled';
let selectedPillForEdit;

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function showStorageError(error) {
  storageMessage.textContent = error.message;
  storageMessage.hidden = false;
  document.documentElement.dataset.storage = 'unavailable';
}

function notificationsEnabled() {
  try {
    return localStorage.getItem(notificationSettingKey) === 'true';
  } catch {
    return false;
  }
}

function storeNotificationsEnabled(enabled) {
  try {
    localStorage.setItem(notificationSettingKey, String(enabled));
    window.dispatchEvent(new Event('pill-notification-setting-change'));
    return true;
  } catch {
    notificationStatus.textContent = 'The notification setting could not be saved on this device.';
    notificationToggle.disabled = false;
    return false;
  }
}

function renderNotificationSettings(message) {
  const enabled = notificationsEnabled();
  const supported = 'Notification' in window && 'serviceWorker' in navigator;
  if (!supported) {
    notificationToggle.disabled = true;
    notificationToggle.textContent = 'Notifications unavailable';
    notificationStatus.textContent = 'This browser does not support system notifications for the app.';
    return;
  }
  if (!window.isSecureContext) {
    notificationToggle.disabled = true;
    notificationToggle.textContent = 'Notifications unavailable';
    notificationStatus.textContent = 'System notifications require the secure HTTPS app.';
    return;
  }

  const permission = Notification.permission;
  if (permission === 'denied') {
    notificationToggle.disabled = !enabled;
    notificationToggle.textContent = enabled ? 'Disable notifications' : 'Notifications blocked';
    notificationStatus.textContent = message || 'Notifications are blocked in browser settings. You can still see due times in the app.';
    return;
  }

  notificationToggle.disabled = false;
  notificationToggle.textContent = enabled && permission === 'granted' ? 'Disable notifications' : 'Enable notifications';
  if (message) {
    notificationStatus.textContent = message;
  } else if (enabled && permission === 'granted') {
    notificationStatus.textContent = 'Notifications are enabled. Due reminders will be sent when the reminder scheduler is implemented.';
  } else if (permission === 'granted') {
    notificationStatus.textContent = 'Browser permission is granted, but reminders are turned off in this app.';
  } else {
    notificationStatus.textContent = 'Permission has not been requested. Reminders are off until you choose to enable them.';
  }
}

function formatLocalDateTime(timestamp) {
  return dateTimeFormatter.format(new Date(timestamp));
}

function toLocalInputValue(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function dueState(nextDueAt, now = Date.now()) {
  const difference = nextDueAt - now;
  if (difference >= 0) return { className: 'due-upcoming', label: 'Not yet due' };
  if (now - nextDueAt < 60 * 60 * 1000) return { className: 'due-soon-overdue', label: 'Overdue by less than an hour' };
  return { className: 'due-overdue', label: 'Overdue by an hour or more' };
}

function renderPills(pills, dosesByPill) {
  pillList.replaceChildren();
  emptyState.hidden = pills.length > 0;
  pillList.hidden = pills.length === 0;
  addPillButton.hidden = pills.length === 0;
  addPillSection.hidden = pills.length === 0;

  for (const pill of pills) {
    const card = document.createElement('article');
    card.className = 'panel pill-card';

    const header = document.createElement('div');
    header.className = 'pill-card-header';
    const details = document.createElement('div');
    details.className = 'pill-card-details';
    const name = document.createElement('h2');
    name.textContent = pill.name;
    const dosage = document.createElement('p');
    dosage.className = 'pill-dosage';
    dosage.textContent = pill.dosage;
    const interval = document.createElement('p');
    interval.className = 'pill-interval';
    interval.textContent = `${pill.intervalHours} ${Number(pill.intervalHours) === 1 ? 'hour' : 'hours'} between doses`;
    details.append(name, dosage, interval);
    const editButton = document.createElement('button');
    editButton.className = 'pill-card-edit';
    editButton.type = 'button';
    editButton.innerHTML = '<span aria-hidden="true"> ✎ </span>';
    editButton.dataset.pillAction = 'edit';
    editButton.dataset.pillId = pill.id;
    const headerActions = document.createElement('div');
    headerActions.className = 'pill-card-header-actions';
    headerActions.append(editButton);
    const deleteButton = document.createElement('button');
    deleteButton.className = 'pill-card-delete';
    deleteButton.type = 'button';
    deleteButton.innerHTML = '<span aria-hidden="true"> &#10060; </span>';
    deleteButton.dataset.pillAction = 'delete';
    deleteButton.dataset.pillId = pill.id;
    deleteButton.dataset.pillName = pill.name;
    headerActions.append(deleteButton);
    header.append(details, headerActions);

    const doses = dosesByPill.get(pill.id) || [];
    const dueInfo = PillNotifications.getDueInfo(pill, doses);
    const doseSummary = document.createElement('div');
    doseSummary.className = 'dose-summary';
    if (dueInfo?.latestDose) {
      const lastDose = document.createElement('p');
      lastDose.className = 'dose-time';
      lastDose.textContent = `Last taken: ${formatLocalDateTime(dueInfo.latestDose.takenAt)}`;
      if (dueInfo.dueAt !== null) {
        const state = dueState(dueInfo.dueAt);
        doseSummary.classList.add(state.className);
        const nextDose = document.createElement('p');
        nextDose.className = `next-dose ${state.className}`;
        nextDose.textContent = `${state.label}: ${formatLocalDateTime(dueInfo.dueAt)}`;
        const nextLabel = document.createElement('span');
        nextLabel.className = 'next-dose-label';
        nextLabel.textContent = 'Next dose';
        doseSummary.append(nextLabel, nextDose, lastDose);
      } else {
        const noDue = document.createElement('p');
        noDue.className = 'next-dose';
        noDue.textContent = 'Next dose: unavailable';
        doseSummary.append(lastDose, noDue);
      }
    } else {
      const noDose = document.createElement('p');
      noDose.className = 'dose-time';
      noDose.textContent = 'No dose recorded yet';
      const noDue = document.createElement('p');
      noDue.className = 'next-dose';
      noDue.textContent = 'Next dose: not scheduled';
      doseSummary.append(noDose, noDue);
    }
    details.append(doseSummary);

    const actions = document.createElement('div');
    actions.className = 'pill-card-actions';
    const recordButton = document.createElement('button');
    recordButton.className = 'button button-primary record-dose-button';
    recordButton.type = 'button';
    recordButton.innerHTML = '<span aria-hidden="true"> + </span><span>Record dose</span>';
    recordButton.dataset.pillId = pill.id;
    recordButton.dataset.pillName = pill.name;
    actions.append(recordButton);

    const historyLink = document.createElement('a');
    historyLink.className = 'button button-secondary history-button';
    historyLink.href = `history.html?pillId=${encodeURIComponent(pill.id)}`;
    historyLink.innerHTML = '<span aria-hidden="true">◷&nbsp;</span><span>Dose history</span>';
    actions.append(historyLink);
    card.append(header, doseSummary, actions);
    pillList.append(card);
  }
}

async function refreshPills() {
  const [pills, allDoses] = await Promise.all([PillTrackerDB.getAllPills(), PillTrackerDB.getAllDoses()]);
  pills.sort((a, b) => a.name.localeCompare(b.name));
  const dosesByPill = new Map();
  for (const dose of allDoses) {
    const doses = dosesByPill.get(dose.pillId) || [];
    doses.push(dose);
    dosesByPill.set(dose.pillId, doses);
  }
  renderPills(pills, dosesByPill);
  document.documentElement.dataset.storage = 'ready';
  await PillNotificationScheduler.refresh();
}

addPillButton.addEventListener('click', () => {
  formError.hidden = true;
  selectedPillForEdit = null;
  document.querySelector('#dialog-title').textContent = 'Add a new pill';
  pillForm.querySelector('[type="submit"]').textContent = 'Save pill';
  pillForm.reset();
  pillDialog.showModal();
  pillForm.elements.name.focus();
});

emptyAddPillButton.addEventListener('click', () => addPillButton.click());

notificationToggle.addEventListener('click', async () => {
  if (notificationsEnabled()) {
    if (storeNotificationsEnabled(false)) renderNotificationSettings('Notifications are turned off. Due times remain visible in the app.');
    return;
  }

  if (!('Notification' in window) || !('serviceWorker' in navigator) || !window.isSecureContext) {
    renderNotificationSettings();
    return;
  }

  notificationToggle.disabled = true;
  let permission = Notification.permission;
  try {
    // This call stays in the user click flow so the browser can show its permission prompt.
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      renderNotificationSettings(permission === 'denied'
        ? 'Notifications were blocked. Change this site’s permission in browser settings to enable them.'
        : 'No permission was granted. Notifications remain off.');
      return;
    }

    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) throw new Error('The service worker is not active yet. Reload the app and try again.');
    if (!storeNotificationsEnabled(true)) return;
    renderNotificationSettings();
  } catch (error) {
    renderNotificationSettings(`Notifications could not be enabled: ${error.message}`);
  }
});

renderNotificationSettings();
window.addEventListener('pill-notification-status', (event) => {
  notificationStatus.textContent = event.detail.message;
});

document.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => pillDialog.close()));
pillDialog.addEventListener('click', (event) => { if (event.target === pillDialog) pillDialog.close(); });

pillForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.hidden = true;
  const formData = new FormData(pillForm);
  const name = String(formData.get('name') || '').trim();
  const dosage = String(formData.get('dosage') || '').trim();
  const intervalHours = Number(formData.get('intervalHours'));
  if (!name || !dosage || !Number.isFinite(intervalHours) || intervalHours <= 0) {
    formError.textContent = 'Enter a name, dosage, and a number of hours greater than zero.';
    formError.hidden = false;
    return;
  }

  const saveButton = pillForm.querySelector('[type="submit"]');
  saveButton.disabled = true;
  try {
    if (selectedPillForEdit) {
      await PillTrackerDB.updatePill({ ...selectedPillForEdit, name, dosage, intervalHours });
    } else {
      await PillTrackerDB.addPill({ name, dosage, intervalHours, createdAt: Date.now() });
    }
    await refreshPills();
    pillDialog.close();
    pillForm.reset();
    selectedPillForEdit = null;
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
    showStorageError(error);
  } finally {
    saveButton.disabled = false;
  }
});

pillList.addEventListener('click', (event) => {
  const actionButton = event.target.closest('[data-pill-action]');
  if (actionButton) {
    const pill = actionButton.dataset.pillAction;
    const pillId = actionButton.dataset.pillId;
    if (pill === 'edit') {
      PillTrackerDB.getPill(pillId).then((record) => {
        if (!record) throw new Error('This pill could not be found. Refresh the page and try again.');
        selectedPillForEdit = record;
        formError.hidden = true;
        document.querySelector('#dialog-title').textContent = 'Edit pill';
        pillForm.querySelector('[type="submit"]').textContent = 'Save changes';
        pillForm.elements.name.value = record.name;
        pillForm.elements.dosage.value = record.dosage;
        pillForm.elements.intervalHours.value = record.intervalHours;
        pillDialog.showModal();
        pillForm.elements.name.focus();
      }).catch(showStorageError);
      return;
    }
    if (pill === 'delete') {
      const name = actionButton.dataset.pillName;
      if (!window.confirm(`Delete ${name} and all of its dose history? This cannot be undone.`)) return;
      PillTrackerDB.deletePillAndDoses(pillId).then(refreshPills).catch(showStorageError);
      return;
    }
  }

  const button = event.target.closest('[data-pill-id]');
  if (!button) return;
  selectedPillForDose = button.dataset.pillId;
  dosePillName.textContent = button.dataset.pillName;
  doseFormError.hidden = true;
  doseTimeInput.value = toLocalInputValue(new Date());
  doseDialog.showModal();
  doseTimeInput.focus();
});

document.querySelectorAll('[data-close-dose-dialog]').forEach((button) => button.addEventListener('click', () => doseDialog.close()));
doseDialog.addEventListener('click', (event) => { if (event.target === doseDialog) doseDialog.close(); });

doseForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  doseFormError.hidden = true;
  const takenAt = new Date(doseTimeInput.value).getTime();
  if (!selectedPillForDose || !Number.isFinite(takenAt)) {
    doseFormError.textContent = 'Enter a valid date and time for this dose.';
    doseFormError.hidden = false;
    return;
  }

  const saveButton = doseForm.querySelector('[type="submit"]');
  saveButton.disabled = true;
  try {
    await PillTrackerDB.addDose({ pillId: selectedPillForDose, takenAt });
    await refreshPills();
    doseDialog.close();
    doseForm.reset();
  } catch (error) {
    doseFormError.textContent = error.message;
    doseFormError.hidden = false;
    showStorageError(error);
  } finally {
    saveButton.disabled = false;
  }
});

refreshPills().catch(showStorageError);
PillNotificationScheduler.start();
window.addEventListener('focus', () => refreshPills().catch(showStorageError));

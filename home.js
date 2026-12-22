const storageMessage = document.querySelector('#storage-message');
const addPillButton = document.querySelector('#add-pill-button');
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
let selectedPillForDose;
let selectedPillForEdit;

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function showStorageError(error) {
  storageMessage.textContent = error.message;
  storageMessage.hidden = false;
  document.documentElement.dataset.storage = 'unavailable';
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

  for (const pill of pills) {
    const card = document.createElement('article');
    card.className = 'panel pill-card';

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
        const nextDose = document.createElement('p');
        nextDose.className = `next-dose ${state.className}`;
        nextDose.textContent = `Next due: ${formatLocalDateTime(dueInfo.dueAt)} · ${state.label}`;
        doseSummary.append(lastDose, nextDose);
      } else {
        const noDue = document.createElement('p');
        noDue.className = 'next-dose due-none';
        noDue.textContent = 'Next dose: unavailable';
        doseSummary.append(lastDose, noDue);
      }
    } else {
      const noDose = document.createElement('p');
      noDose.className = 'dose-time';
      noDose.textContent = 'No dose recorded yet';
      const noDue = document.createElement('p');
      noDue.className = 'next-dose due-none';
      noDue.textContent = 'Next dose: not scheduled';
      doseSummary.append(noDose, noDue);
    }
    details.append(doseSummary);

    const actions = document.createElement('div');
    actions.className = 'pill-card-actions';
    const recordButton = document.createElement('button');
    recordButton.className = 'button button-primary record-dose-button';
    recordButton.type = 'button';
    recordButton.textContent = 'Record dose';
    recordButton.dataset.pillId = pill.id;
    recordButton.dataset.pillName = pill.name;
    actions.append(recordButton);

    const editButton = document.createElement('button');
    editButton.className = 'button button-quiet card-action-button';
    editButton.type = 'button';
    editButton.textContent = 'Edit';
    editButton.dataset.pillAction = 'edit';
    editButton.dataset.pillId = pill.id;
    actions.append(editButton);

    const deleteButton = document.createElement('button');
    deleteButton.className = 'button button-danger card-action-button';
    deleteButton.type = 'button';
    deleteButton.textContent = 'Delete';
    deleteButton.dataset.pillAction = 'delete';
    deleteButton.dataset.pillId = pill.id;
    deleteButton.dataset.pillName = pill.name;
    actions.append(deleteButton);

    const historyLink = document.createElement('a');
    historyLink.className = 'text-link';
    historyLink.href = `history.html?pillId=${encodeURIComponent(pill.id)}`;
    historyLink.target = '_blank';
    historyLink.rel = 'noopener';
    historyLink.textContent = 'View dosage history ↗';
    actions.append(historyLink);
    card.append(details, actions);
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
window.addEventListener('focus', () => refreshPills().catch(showStorageError));

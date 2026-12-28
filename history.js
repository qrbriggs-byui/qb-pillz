const storageMessage = document.querySelector('#storage-message');
const historySection = document.querySelector('#pill-history');
const emptyState = document.querySelector('#history-empty');
const emptyTitle = document.querySelector('#history-empty-title');
const emptyCopy = document.querySelector('#history-empty-copy');
const list = document.querySelector('#dose-record-list');
const editDialog = document.querySelector('#edit-dose-dialog');
const editForm = document.querySelector('#edit-dose-form');
const editTime = document.querySelector('#edit-dose-time');
const editError = document.querySelector('#edit-dose-error');
const pillId = new URLSearchParams(window.location.search).get('pillId');
const dateTimeFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
let selectedDose;

function showStorageError(error) {
  storageMessage.textContent = error.message;
  storageMessage.hidden = false;
  document.documentElement.dataset.storage = 'unavailable';
}

function showUnavailableHistory(title, message) {
  historySection.hidden = true;
  emptyTitle.textContent = title;
  emptyCopy.textContent = message;
  emptyState.hidden = false;
}

function toLocalInputValue(timestamp) {
  const date = new Date(timestamp);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function renderHistory(pill, doses) {
  document.querySelector('#page-title').textContent = `${pill.name} history`;
  document.querySelector('#history-intro').textContent = 'Dose records are shown from newest to oldest.';
  document.querySelector('#history-pill-name').textContent = pill.name;
  document.querySelector('#history-pill-dosage').textContent = `Dosage: ${pill.dosage}`;
  document.querySelector('#history-pill-interval').textContent = `Every ${pill.intervalHours} ${Number(pill.intervalHours) === 1 ? 'hour' : 'hours'}`;

  list.replaceChildren();
  doses.sort((a, b) => b.takenAt - a.takenAt);
  for (const dose of doses) {
    const item = document.createElement('li');
    item.className = 'panel dose-record';
    const details = document.createElement('div');
    details.className = 'dose-record-details';
    const label = document.createElement('span');
    label.textContent = 'Dose taken';
    const time = document.createElement('time');
    time.dateTime = new Date(dose.takenAt).toISOString();
    time.textContent = dateTimeFormatter.format(new Date(dose.takenAt));
    details.append(label, time);

    const actions = document.createElement('div');
    actions.className = 'dose-record-actions';
    const editButton = document.createElement('button');
    editButton.className = 'button button-quiet';
    editButton.type = 'button';
    editButton.innerHTML = '<span aria-hidden="true">✎</span>';
    editButton.setAttribute('aria-label', 'Edit dose');
    editButton.dataset.doseAction = 'edit';
    editButton.dataset.doseId = dose.id;
    const deleteButton = document.createElement('button');
    deleteButton.className = 'button button-danger';
    deleteButton.type = 'button';
    deleteButton.innerHTML = '<span aria-hidden="true">⌫</span>';
    deleteButton.setAttribute('aria-label', 'Delete dose');
    deleteButton.dataset.doseAction = 'delete';
    deleteButton.dataset.doseId = dose.id;
    actions.append(editButton, deleteButton);
    item.append(details, actions);
    list.append(item);
  }

  document.querySelector('#no-dose-records').hidden = doses.length > 0;
  list.hidden = doses.length === 0;
  emptyState.hidden = true;
  historySection.hidden = false;
  document.documentElement.dataset.storage = 'ready';
}

async function loadHistory() {
  if (!pillId) {
    showUnavailableHistory('No pill selected', 'Open a pill’s history from the home page to see its dose records.');
    return;
  }

  const pill = await PillTrackerDB.getPill(pillId);
  if (!pill) {
    showUnavailableHistory('Pill not found', 'This pill may have been deleted. Return home and choose a pill that is still being tracked.');
    return;
  }

  const doses = await PillTrackerDB.getDosesForPill(pillId);
  renderHistory(pill, doses);
}

list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-dose-action]');
  if (!button) return;
  try {
    const dose = await PillTrackerDB.getDose(button.dataset.doseId);
    if (!dose) {
      await loadHistory();
      return;
    }

    if (button.dataset.doseAction === 'edit') {
      selectedDose = dose;
      editError.hidden = true;
      editTime.value = toLocalInputValue(dose.takenAt);
      editDialog.showModal();
      editTime.focus();
      return;
    }

    if (window.confirm('Delete this dose record? The next dose time will be recalculated from the latest remaining dose.')) {
      await PillTrackerDB.deleteDose(dose.id);
      await loadHistory();
      await PillNotificationScheduler.refresh();
    }
  } catch (error) {
    showStorageError(error);
  }
});

document.querySelectorAll('[data-close-edit-dose]').forEach((button) => button.addEventListener('click', () => editDialog.close()));
editDialog.addEventListener('click', (event) => { if (event.target === editDialog) editDialog.close(); });

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  editError.hidden = true;
  const takenAt = new Date(editTime.value).getTime();
  if (!selectedDose || !Number.isFinite(takenAt)) {
    editError.textContent = 'Enter a valid date and time for this dose.';
    editError.hidden = false;
    return;
  }

  const saveButton = editForm.querySelector('[type="submit"]');
  saveButton.disabled = true;
  try {
    await PillTrackerDB.updateDose({ ...selectedDose, takenAt });
    await loadHistory();
    await PillNotificationScheduler.refresh();
    editDialog.close();
    selectedDose = null;
  } catch (error) {
    editError.textContent = error.message;
    editError.hidden = false;
    showStorageError(error);
  } finally {
    saveButton.disabled = false;
  }
});

loadHistory().catch(showStorageError);
PillNotificationScheduler.start();

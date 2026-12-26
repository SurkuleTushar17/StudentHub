(function () {
  'use strict';

  const STORAGE_KEY = 'studenthub_habits';

  const state = {
    habits: [],
    editingId: null
  };

  function toLocalISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getTodayISO() {
    return toLocalISODate(new Date());
  }

  function getLastNDays(n) {
    const days = [];
    const today = new Date();
    for (let i = n - 1; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      days.push({
        iso: toLocalISODate(d),
        shortLabel: d.toLocaleDateString('en-US', { weekday: 'narrow' })
      });
    }
    return days;
  }

  function calculateStreak(completedDates) {
    if (!Array.isArray(completedDates) || completedDates.length === 0) return 0;
    const completedSet = new Set(completedDates);
    const cursor = new Date();

    if (!completedSet.has(toLocalISODate(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
      if (!completedSet.has(toLocalISODate(cursor))) {
        return 0;
      }
    }

    let streak = 0;
    while (completedSet.has(toLocalISODate(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function normalizeHabit(habit) {
    const uniqueDates = Array.from(new Set(Array.isArray(habit.completedDates) ? habit.completedDates : [])).sort();
    return {
      ...habit,
      completedDates: uniqueDates
    };
  }

  function loadHabits() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.get === 'function') {
      const list = window.StudentHubStorage.get('habits', []);
      return Array.isArray(list) ? list.map(normalizeHabit) : [];
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(normalizeHabit) : [];
    } catch {
      return [];
    }
  }

  function saveHabits() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.set === 'function') {
      window.StudentHubStorage.set('habits', state.habits);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.habits));
      } catch {
      }
    }
    document.dispatchEvent(new CustomEvent('studenthub:dataChanged', { detail: { domain: 'habits' } }));
  }

  function generateId() {
    return `habit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function validateHabitInput({ name }) {
    const trimmed = (name || '').trim();
    if (trimmed.length < 2) {
      return 'Please enter a habit name (at least 2 characters).';
    }
    const duplicate = state.habits.some(
      (h) => h.name.toLowerCase() === trimmed.toLowerCase() && h.id !== state.editingId
    );
    if (duplicate) {
      return 'A habit with this name already exists.';
    }
    return null;
  }

  function upsertHabit({ name, category }) {
    const now = new Date().toISOString();
    if (state.editingId) {
      state.habits = state.habits.map((habit) =>
        habit.id === state.editingId
          ? { ...habit, name: name.trim(), category: category || 'Study', updatedAt: now }
          : habit
      );
      window.StudentHubUI?.showToast('Habit updated.');
    } else {
      state.habits.unshift({
        id: generateId(),
        name: name.trim(),
        category: category || 'Study',
        completedDates: [],
        createdAt: now,
        updatedAt: now
      });
      window.StudentHubUI?.showToast('Habit created.');
    }
    saveHabits();
  }

  function toggleHabitForToday(habitId) {
    const today = getTodayISO();
    state.habits = state.habits.map((habit) => {
      if (habit.id !== habitId) return habit;
      const dateSet = new Set(habit.completedDates);
      if (dateSet.has(today)) {
        dateSet.delete(today);
      } else {
        dateSet.add(today);
      }

      return {
        ...habit,
        completedDates: Array.from(dateSet).sort(),
        updatedAt: new Date().toISOString()
      };
    });

    saveHabits();
    renderHabits();
  }

  function deleteHabit(habitId) {
    const target = state.habits.find((h) => h.id === habitId);
    if (!target) return;

    window.StudentHubUI?.showConfirmModal({
      title: 'Delete Habit',
      message: `Are you sure you want to delete "${target.name}" and its completion history?`,
      confirmLabel: 'Delete',
      onConfirm: () => {
        state.habits = state.habits.filter((h) => h.id !== habitId);
        if (state.editingId === habitId) resetForm();
        saveHabits();
        renderHabits();
        window.StudentHubUI?.showToast('Habit deleted.');
      }
    });
  }

  function getElements() {
    return {
      form: document.getElementById('habitForm'),
      formTitle: document.getElementById('habitFormTitle'),
      toggleFormBtn: document.getElementById('toggleHabitFormBtn'),
      cancelFormBtn: document.getElementById('cancelHabitFormBtn'),
      nameInput: document.getElementById('habitNameInput'),
      categoryInput: document.getElementById('habitCategoryInput'),
      errorEl: document.getElementById('habitFormError'),
      listEl: document.getElementById('habitsList'),
      emptyEl: document.getElementById('habitsEmptyState'),
      totalCountEl: document.getElementById('habitTotalCount'),
      todayCountEl: document.getElementById('habitTodayCount'),
      weeklyRateEl: document.getElementById('habitWeeklyRate')
    };
  }

  function showFormError(message) {
    const { errorEl } = getElements();
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function openFormForCreate() {
    const { form, formTitle, nameInput, categoryInput } = getElements();
    state.editingId = null;
    if (formTitle) formTitle.textContent = 'Create Custom Habit';
    if (nameInput) nameInput.value = '';
    if (categoryInput) categoryInput.value = 'Study';
    showFormError('');
    if (form) {
      form.hidden = false;
      nameInput?.focus();
    }
  }

  function openFormForEdit(habitId) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;

    const { form, formTitle, nameInput, categoryInput } = getElements();
    state.editingId = habit.id;
    if (formTitle) formTitle.textContent = 'Edit Habit';
    if (nameInput) nameInput.value = habit.name;
    if (categoryInput) categoryInput.value = habit.category || 'Study';
    showFormError('');
    if (form) {
      form.hidden = false;
      nameInput?.focus();
    }
  }

  function resetForm() {
    const { form } = getElements();
    state.editingId = null;
    showFormError('');
    if (form) {
      form.reset();
      form.hidden = true;
    }
  }

  function renderStats() {
    const { totalCountEl, todayCountEl, weeklyRateEl } = getElements();
    const today = getTodayISO();
    const last7 = getLastNDays(7).map((d) => d.iso);
    const totalHabits = state.habits.length;

    const completedToday = state.habits.filter((h) => h.completedDates.includes(today)).length;

    let weeklyCompletions = 0;
    const last7Set = new Set(last7);
    state.habits.forEach((h) => {
      h.completedDates.forEach((dateStr) => {
        if (last7Set.has(dateStr)) weeklyCompletions += 1;
      });
    });

    const possibleWeekly = totalHabits * 7;
    const weeklyRate = possibleWeekly > 0 ? Math.round((weeklyCompletions / possibleWeekly) * 100) : 0;

    if (totalCountEl) totalCountEl.textContent = String(totalHabits);
    if (todayCountEl) todayCountEl.textContent = String(completedToday);
    if (weeklyRateEl) weeklyRateEl.textContent = `${weeklyRate}%`;
  }

  function renderHabits() {
    const { listEl, emptyEl } = getElements();
    if (!listEl || !emptyEl) return;

    renderStats();
    listEl.innerHTML = '';

    if (state.habits.length === 0) {
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    const today = getTodayISO();
    const last7 = getLastNDays(7);
    const esc = window.StudentHubUI?.escapeHtml || ((v) => String(v));

    state.habits.forEach((habit) => {
      const doneToday = habit.completedDates.includes(today);
      const streak = calculateStreak(habit.completedDates);
      const completedSet = new Set(habit.completedDates);

      const historyHtml = last7
        .map((day) => {
          const isDone = completedSet.has(day.iso);
          return `<span class="history-dot ${isDone ? 'is-done' : ''}" title="${esc(day.iso)}: ${isDone ? 'Completed' : 'Missed'}" aria-label="${esc(day.iso)} ${isDone ? 'completed' : 'not completed'}">${esc(day.shortLabel)}</span>`;
        })
        .join('');

      const item = document.createElement('article');
      item.className = 'list-item habit-item';
      item.dataset.habitId = habit.id;

      item.innerHTML = `
        <div class="task-left">
          <input
            type="checkbox"
            class="task-checkbox"
            aria-label="Mark ${esc(habit.name)} completed for today"
            ${doneToday ? 'checked' : ''}
          />
          <div class="task-body">
            <span class="task-title ${doneToday ? 'is-completed' : ''}">${esc(habit.name)}</span>
            <div class="task-meta">
              <span class="category-badge">${esc(habit.category || 'Study')}</span>
              <span class="streak-badge">Streak: ${streak}d</span>
              <div class="habit-history-strip" aria-label="Last 7 days completion history">
                ${historyHtml}
              </div>
            </div>
          </div>
        </div>
        <div class="item-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="edit">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="delete">Delete</button>
        </div>
      `;

      item.querySelector('.task-checkbox').addEventListener('change', () => toggleHabitForToday(habit.id));
      item.querySelector('[data-action="edit"]').addEventListener('click', () => openFormForEdit(habit.id));
      item.querySelector('[data-action="delete"]').addEventListener('click', () => deleteHabit(habit.id));

      listEl.appendChild(item);
    });
  }

  function bindEvents() {
    const { form, toggleFormBtn, cancelFormBtn, nameInput, categoryInput } = getElements();

    toggleFormBtn?.addEventListener('click', () => {
      if (form && !form.hidden && !state.editingId) {
        resetForm();
      } else {
        openFormForCreate();
      }
    });

    cancelFormBtn?.addEventListener('click', resetForm);

    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const payload = {
        name: nameInput?.value || '',
        category: categoryInput?.value || 'Study'
      };

      const validationError = validateHabitInput(payload);
      if (validationError) {
        showFormError(validationError);
        return;
      }

      upsertHabit(payload);
      resetForm();
      renderHabits();
    });
  }

  function initHabits() {
    state.habits = loadHabits();
    bindEvents();
    renderHabits();
  }

  window.StudentHubHabits = {
    getAll: () => [...state.habits],
    getTodayISO,
    calculateStreak,
    reload: () => {
      state.habits = loadHabits();
      renderHabits();
    }
  };

  document.addEventListener('DOMContentLoaded', initHabits);
})();

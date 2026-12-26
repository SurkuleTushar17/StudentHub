(function () {
  'use strict';

  const STORAGE_KEY = 'studenthub_goals';

  const state = {
    goals: [],
    filter: 'all',
    editingId: null
  };

  function loadGoals() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.get === 'function') {
      const list = window.StudentHubStorage.get('goals', []);
      return Array.isArray(list) ? list : [];
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveGoals() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.set === 'function') {
      window.StudentHubStorage.set('goals', state.goals);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.goals));
      } catch {
      }
    }
    document.dispatchEvent(new CustomEvent('studenthub:dataChanged', { detail: { domain: 'goals' } }));
  }

  function generateId() {
    return `goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clampProgress(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.min(100, Math.max(0, Math.round(num)));
  }

  function validateGoalInput({ title, targetDate, progress }) {
    if (!title || title.trim().length < 2) {
      return 'Please enter a goal title (at least 2 characters).';
    }
    if (!targetDate) {
      return 'Please select a target date.';
    }
    const pct = Number(progress);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return 'Progress must be a number between 0 and 100.';
    }
    return null;
  }

  function upsertGoal({ title, category, targetDate, progress }) {
    const now = new Date().toISOString();
    const pct = clampProgress(progress);

    if (state.editingId) {
      state.goals = state.goals.map((goal) =>
        goal.id === state.editingId
          ? {
              ...goal,
              title: title.trim(),
              category: category || 'Academic',
              targetDate,
              progress: pct,
              completed: pct === 100,
              updatedAt: now
            }
          : goal
      );
      window.StudentHubUI?.showToast('Goal updated.');
    } else {
      state.goals.unshift({
        id: generateId(),
        title: title.trim(),
        category: category || 'Academic',
        targetDate,
        progress: pct,
        completed: pct === 100,
        createdAt: now,
        updatedAt: now
      });
      window.StudentHubUI?.showToast('Goal created.');
    }
    saveGoals();
  }

  function updateGoalProgress(goalId, nextProgress) {
    const pct = clampProgress(nextProgress);
    state.goals = state.goals.map((goal) =>
      goal.id === goalId
        ? {
            ...goal,
            progress: pct,
            completed: pct === 100,
            updatedAt: new Date().toISOString()
          }
        : goal
    );
    saveGoals();
    renderGoals();
  }

  function deleteGoal(goalId) {
    const target = state.goals.find((g) => g.id === goalId);
    if (!target) return;

    window.StudentHubUI?.showConfirmModal({
      title: 'Delete Goal',
      message: `Are you sure you want to delete "${target.title}"?`,
      confirmLabel: 'Delete',
      onConfirm: () => {
        state.goals = state.goals.filter((g) => g.id !== goalId);
        if (state.editingId === goalId) resetForm();
        saveGoals();
        renderGoals();
        window.StudentHubUI?.showToast('Goal deleted.');
      }
    });
  }

  function getFilteredGoals() {
    return state.goals.filter((goal) => {
      const isDone = goal.progress >= 100 || goal.completed;
      if (state.filter === 'active') return !isDone;
      if (state.filter === 'completed') return isDone;
      return true;
    });
  }

  function getElements() {
    return {
      form: document.getElementById('goalForm'),
      formTitle: document.getElementById('goalFormTitle'),
      toggleFormBtn: document.getElementById('toggleGoalFormBtn'),
      cancelFormBtn: document.getElementById('cancelGoalFormBtn'),
      titleInput: document.getElementById('goalTitleInput'),
      categoryInput: document.getElementById('goalCategoryInput'),
      targetDateInput: document.getElementById('goalTargetDateInput'),
      progressInput: document.getElementById('goalProgressInput'),
      errorEl: document.getElementById('goalFormError'),
      listEl: document.getElementById('goalsList'),
      emptyEl: document.getElementById('goalsEmptyState'),
      filterTabs: document.querySelectorAll('[data-goal-filter]')
    };
  }

  function showFormError(message) {
    const { errorEl } = getElements();
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function openFormForCreate() {
    const { form, formTitle, titleInput, categoryInput, targetDateInput, progressInput } = getElements();
    state.editingId = null;
    if (formTitle) formTitle.textContent = 'Create Goal';
    if (titleInput) titleInput.value = '';
    if (categoryInput) categoryInput.value = 'Academic';
    if (targetDateInput) targetDateInput.value = new Date().toISOString().split('T')[0];
    if (progressInput) progressInput.value = '0';
    showFormError('');
    if (form) {
      form.hidden = false;
      titleInput?.focus();
    }
  }

  function openFormForEdit(goalId) {
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal) return;

    const { form, formTitle, titleInput, categoryInput, targetDateInput, progressInput } = getElements();
    state.editingId = goal.id;
    if (formTitle) formTitle.textContent = 'Edit Goal';
    if (titleInput) titleInput.value = goal.title;
    if (categoryInput) categoryInput.value = goal.category || 'Academic';
    if (targetDateInput) targetDateInput.value = goal.targetDate;
    if (progressInput) progressInput.value = String(goal.progress || 0);
    showFormError('');
    if (form) {
      form.hidden = false;
      titleInput?.focus();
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

  function renderGoals() {
    const { listEl, emptyEl } = getElements();
    if (!listEl || !emptyEl) return;

    const filtered = getFilteredGoals();
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    const esc = window.StudentHubUI?.escapeHtml || ((v) => String(v));
    const fmtDate = window.StudentHubUI?.formatDateLabel || ((d) => d);

    filtered.forEach((goal) => {
      const pct = clampProgress(goal.progress);
      const isDone = pct === 100;

      const item = document.createElement('article');
      item.className = 'list-item goal-item';
      item.dataset.goalId = goal.id;

      item.innerHTML = `
        <div class="goal-main">
          <div class="goal-header-row">
            <div>
              <span class="task-title ${isDone ? 'is-completed' : ''}">${esc(goal.title)}</span>
              <div class="task-meta">
                <span class="category-badge">${esc(goal.category || 'Academic')}</span>
                <span>Target: ${esc(fmtDate(goal.targetDate))}</span>
                ${isDone ? '<span class="badge badge-low">Completed</span>' : '<span class="badge badge-medium">Active</span>'}
              </div>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete">Delete</button>
            </div>
          </div>

          <div class="goal-progress-row">
            <label class="sr-only" for="goal-range-${esc(goal.id)}">Update progress for ${esc(goal.title)}</label>
            <input
              id="goal-range-${esc(goal.id)}"
              type="range"
              class="goal-range"
              min="0"
              max="100"
              step="5"
              value="${pct}"
            />
            <span class="goal-pct-label">${pct}%</span>
            ${
              !isDone
                ? '<button type="button" class="btn btn-secondary btn-sm" data-action="complete">Mark 100%</button>'
                : ''
            }
          </div>
        </div>
      `;

      const rangeInput = item.querySelector('.goal-range');
      rangeInput.addEventListener('change', (e) => updateGoalProgress(goal.id, e.target.value));

      const completeBtn = item.querySelector('[data-action="complete"]');
      if (completeBtn) {
        completeBtn.addEventListener('click', () => {
          updateGoalProgress(goal.id, 100);
          window.StudentHubUI?.showToast('Goal marked as completed!');
        });
      }

      item.querySelector('[data-action="edit"]').addEventListener('click', () => openFormForEdit(goal.id));
      item.querySelector('[data-action="delete"]').addEventListener('click', () => deleteGoal(goal.id));

      listEl.appendChild(item);
    });
  }

  function bindEvents() {
    const { form, toggleFormBtn, cancelFormBtn, titleInput, categoryInput, targetDateInput, progressInput, filterTabs } =
      getElements();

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
        title: titleInput?.value || '',
        category: categoryInput?.value || 'Academic',
        targetDate: targetDateInput?.value || '',
        progress: progressInput?.value ?? 0
      };

      const validationError = validateGoalInput(payload);
      if (validationError) {
        showFormError(validationError);
        return;
      }

      upsertGoal(payload);
      resetForm();
      renderGoals();
    });

    filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        state.filter = tab.dataset.goalFilter || 'all';
        filterTabs.forEach((btn) => {
          const active = btn === tab;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-selected', String(active));
        });
        renderGoals();
      });
    });
  }

  function initGoals() {
    state.goals = loadGoals();
    bindEvents();
    renderGoals();
  }

  window.StudentHubGoals = {
    getAll: () => [...state.goals],
    reload: () => {
      state.goals = loadGoals();
      renderGoals();
    }
  };

  document.addEventListener('DOMContentLoaded', initGoals);
})();

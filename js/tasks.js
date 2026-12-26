(function () {
  'use strict';

  const STORAGE_KEY = 'studenthub_tasks';

  const state = {
    tasks: [],
    filter: 'all',
    searchQuery: '',
    editingId: null
  };

  function loadTasks() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.get === 'function') {
      return window.StudentHubStorage.get('tasks', []);
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveTasks() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.set === 'function') {
      window.StudentHubStorage.set('tasks', state.tasks);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
      } catch {
      }
    }
    document.dispatchEvent(new CustomEvent('studenthub:dataChanged', { detail: { domain: 'tasks' } }));
  }

  function generateId() {
    return `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function getFilteredTasks() {
    const query = state.searchQuery.trim().toLowerCase();
    return state.tasks.filter((task) => {
      if (state.filter === 'pending' && task.completed) return false;
      if (state.filter === 'completed' && !task.completed) return false;
      if (!query) return true;

      const haystack = `${task.title} ${task.description || ''} ${task.priority}`.toLowerCase();
      return haystack.includes(query);
    });
  }

  function validateTaskInput({ title, dueDate }) {
    if (!title || title.trim().length < 2) {
      return 'Please enter a task title (at least 2 characters).';
    }
    if (!dueDate) {
      return 'Please select a due date for the task.';
    }
    return null;
  }

  function upsertTask(payload) {
    const now = new Date().toISOString();
    if (state.editingId) {
      state.tasks = state.tasks.map((task) =>
        task.id === state.editingId
          ? {
              ...task,
              title: payload.title.trim(),
              priority: payload.priority,
              dueDate: payload.dueDate,
              description: payload.description.trim(),
              updatedAt: now
            }
          : task
      );
      window.StudentHubUI?.showToast('Task updated.');
    } else {
      const newTask = {
        id: generateId(),
        title: payload.title.trim(),
        priority: payload.priority,
        dueDate: payload.dueDate,
        description: payload.description.trim(),
        completed: false,
        createdAt: now,
        updatedAt: now
      };
      state.tasks.unshift(newTask);
      window.StudentHubUI?.showToast('Task added.');
    }
    saveTasks();
  }

  function toggleTaskCompletion(taskId) {
    state.tasks = state.tasks.map((task) =>
      task.id === taskId ? { ...task, completed: !task.completed, updatedAt: new Date().toISOString() } : task
    );
    saveTasks();
    renderTasks();
  }

  function deleteTask(taskId) {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    window.StudentHubUI?.showConfirmModal({
      title: 'Delete Task',
      message: `Are you sure you want to delete "${target.title}"? This cannot be undone.`,
      confirmLabel: 'Delete',
      onConfirm: () => {
        state.tasks = state.tasks.filter((t) => t.id !== taskId);
        if (state.editingId === taskId) resetForm();
        saveTasks();
        renderTasks();
        window.StudentHubUI?.showToast('Task deleted.');
      }
    });
  }

  function getElements() {
    return {
      form: document.getElementById('taskForm'),
      formTitle: document.getElementById('taskFormTitle'),
      toggleFormBtn: document.getElementById('toggleTaskFormBtn'),
      cancelFormBtn: document.getElementById('cancelTaskFormBtn'),
      titleInput: document.getElementById('taskTitleInput'),
      priorityInput: document.getElementById('taskPriorityInput'),
      dueDateInput: document.getElementById('taskDueDateInput'),
      descInput: document.getElementById('taskDescInput'),
      errorEl: document.getElementById('taskFormError'),
      listEl: document.getElementById('tasksList'),
      emptyEl: document.getElementById('tasksEmptyState'),
      searchInput: document.getElementById('taskSearchInput'),
      filterTabs: document.querySelectorAll('[data-task-filter]')
    };
  }

  function showFormError(message) {
    const { errorEl } = getElements();
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function openFormForCreate() {
    const { form, formTitle, titleInput, priorityInput, dueDateInput, descInput } = getElements();
    state.editingId = null;
    if (formTitle) formTitle.textContent = 'Add New Task';
    if (titleInput) titleInput.value = '';
    if (priorityInput) priorityInput.value = 'medium';
    if (dueDateInput) dueDateInput.value = new Date().toISOString().split('T')[0];
    if (descInput) descInput.value = '';
    showFormError('');
    if (form) {
      form.hidden = false;
      titleInput?.focus();
    }
  }

  function openFormForEdit(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const { form, formTitle, titleInput, priorityInput, dueDateInput, descInput } = getElements();
    state.editingId = task.id;
    if (formTitle) formTitle.textContent = 'Edit Task';
    if (titleInput) titleInput.value = task.title;
    if (priorityInput) priorityInput.value = task.priority;
    if (dueDateInput) dueDateInput.value = task.dueDate;
    if (descInput) descInput.value = task.description || '';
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

  function renderTasks() {
    const { listEl, emptyEl } = getElements();
    if (!listEl || !emptyEl) return;

    const filtered = getFilteredTasks();
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    const esc = window.StudentHubUI?.escapeHtml || ((v) => String(v));
    const fmtDate = window.StudentHubUI?.formatDateLabel || ((d) => d);

    const todayIso = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();

    filtered.forEach((task) => {
      const item = document.createElement('article');
      item.className = 'list-item task-item';
      item.dataset.taskId = task.id;

      const priorityLabel = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      const isOverdue = !task.completed && task.dueDate && task.dueDate < todayIso;

      item.innerHTML = `
        <div class="task-left">
          <input
            type="checkbox"
            class="task-checkbox"
            aria-label="Mark ${esc(task.title)} as ${task.completed ? 'pending' : 'completed'}"
            ${task.completed ? 'checked' : ''}
          />
          <div class="task-body">
            <span class="task-title ${task.completed ? 'is-completed' : ''}">${esc(task.title)}</span>
            ${task.description ? `<p class="task-notes">${esc(task.description)}</p>` : ''}
            <div class="task-meta">
              <span class="badge badge-${esc(task.priority)}">${esc(priorityLabel)}</span>
              ${isOverdue ? '<span class="badge badge-high">Overdue</span>' : ''}
              <span>Due: ${esc(fmtDate(task.dueDate))}</span>
            </div>
          </div>
        </div>
        <div class="item-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="edit">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="delete">Delete</button>
        </div>
      `;

      const checkbox = item.querySelector('.task-checkbox');
      checkbox.addEventListener('change', () => toggleTaskCompletion(task.id));

      item.querySelector('[data-action="edit"]').addEventListener('click', () => openFormForEdit(task.id));
      item.querySelector('[data-action="delete"]').addEventListener('click', () => deleteTask(task.id));

      listEl.appendChild(item);
    });
  }

  function bindEvents() {
    const { form, toggleFormBtn, cancelFormBtn, titleInput, priorityInput, dueDateInput, descInput, searchInput, filterTabs } =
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
        priority: priorityInput?.value || 'medium',
        dueDate: dueDateInput?.value || '',
        description: descInput?.value || ''
      };

      const validationError = validateTaskInput(payload);
      if (validationError) {
        showFormError(validationError);
        return;
      }

      upsertTask(payload);
      resetForm();
      renderTasks();
    });

    filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        state.filter = tab.dataset.taskFilter || 'all';
        filterTabs.forEach((btn) => {
          const active = btn === tab;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-selected', String(active));
        });
        renderTasks();
      });
    });

    searchInput?.addEventListener('input', (event) => {
      state.searchQuery = event.target.value || '';
      renderTasks();
    });
  }

  function initTasks() {
    state.tasks = loadTasks();
    bindEvents();
    renderTasks();
  }

  window.StudentHubTasks = {
    getAll: () => [...state.tasks],
    reload: () => {
      state.tasks = loadTasks();
      renderTasks();
    }
  };

  document.addEventListener('DOMContentLoaded', initTasks);
})();

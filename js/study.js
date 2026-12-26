(function () {
  'use strict';

  const STORAGE_KEY = 'studenthub_study_sessions';

  const state = {
    sessions: []
  };

  function formatDuration(totalMinutes) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const hours = Math.floor(mins / 60);
    const remainder = mins % 60;
    if (hours === 0) return `${remainder}m`;
    if (remainder === 0) return `${hours}h 0m`;
    return `${hours}h ${remainder}m`;
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function loadSessions() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.get === 'function') {
      const list = window.StudentHubStorage.get('studySessions', []);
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

  function saveSessions() {
    if (window.StudentHubStorage && typeof window.StudentHubStorage.set === 'function') {
      window.StudentHubStorage.set('studySessions', state.sessions);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sessions));
      } catch {
      }
    }
    document.dispatchEvent(new CustomEvent('studenthub:dataChanged', { detail: { domain: 'study' } }));
  }

  function generateId() {
    return `study_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function validateSessionInput({ subject, duration, date }) {
    if (!subject || !subject.trim()) {
      return 'Please select a subject.';
    }
    const mins = Number(duration);
    if (!Number.isFinite(mins) || mins < 1 || mins > 720) {
      return 'Please enter a valid duration between 1 and 720 minutes.';
    }
    if (!date) {
      return 'Please select a session date.';
    }
    return null;
  }

  function addSession({ subject, duration, date, description }) {
    const newSession = {
      id: generateId(),
      subject: subject.trim(),
      duration: Math.round(Number(duration)),
      date,
      description: (description || '').trim(),
      createdAt: new Date().toISOString()
    };
    state.sessions.unshift(newSession);
    saveSessions();
    window.StudentHubUI?.showToast('Study session logged.');
  }

  function deleteSession(sessionId) {
    const target = state.sessions.find((s) => s.id === sessionId);
    if (!target) return;

    window.StudentHubUI?.showConfirmModal({
      title: 'Delete Study Session',
      message: `Remove ${formatDuration(target.duration)} of ${target.subject} from your study history?`,
      confirmLabel: 'Delete',
      onConfirm: () => {
        state.sessions = state.sessions.filter((s) => s.id !== sessionId);
        saveSessions();
        renderStudyView();
        window.StudentHubUI?.showToast('Study session deleted.');
      }
    });
  }

  function computeSubjectTotals() {
    const totals = {};
    state.sessions.forEach((session) => {
      const key = session.subject || 'Other';
      totals[key] = (totals[key] || 0) + (Number(session.duration) || 0);
    });
    return Object.entries(totals)
      .map(([subject, minutes]) => ({ subject, minutes }))
      .sort((a, b) => b.minutes - a.minutes);
  }

  function getElements() {
    return {
      form: document.getElementById('studyForm'),
      subjectInput: document.getElementById('studySubjectInput'),
      durationInput: document.getElementById('studyDurationInput'),
      dateInput: document.getElementById('studyDateInput'),
      descInput: document.getElementById('studyDescInput'),
      errorEl: document.getElementById('studyFormError'),
      totalTimeEl: document.getElementById('studyTotalTime'),
      totalSessionsEl: document.getElementById('studyTotalSessions'),
      topSubjectEl: document.getElementById('studyTopSubject'),
      subjectStatsEl: document.getElementById('studySubjectStats'),
      subjectEmptyEl: document.getElementById('studySubjectEmpty'),
      historyListEl: document.getElementById('studyHistoryList'),
      historyEmptyEl: document.getElementById('studyEmptyState')
    };
  }

  function showFormError(message) {
    const { errorEl } = getElements();
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function renderSummary(subjectTotals, totalMinutes) {
    const { totalTimeEl, totalSessionsEl, topSubjectEl } = getElements();
    if (totalTimeEl) totalTimeEl.textContent = formatDuration(totalMinutes);
    if (totalSessionsEl) totalSessionsEl.textContent = String(state.sessions.length);
    if (topSubjectEl) {
      topSubjectEl.textContent = subjectTotals.length > 0 ? subjectTotals[0].subject : '—';
    }
  }

  function renderSubjectStats(subjectTotals, totalMinutes) {
    const { subjectStatsEl, subjectEmptyEl } = getElements();
    if (!subjectStatsEl || !subjectEmptyEl) return;

    subjectStatsEl.innerHTML = '';
    if (subjectTotals.length === 0) {
      subjectEmptyEl.hidden = false;
      return;
    }

    subjectEmptyEl.hidden = true;
    const esc = window.StudentHubUI?.escapeHtml || ((v) => String(v));

    subjectTotals.forEach(({ subject, minutes }) => {
      const pct = totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'subject-stat-row';
      row.innerHTML = `
        <div class="subject-stat-header">
          <span class="subject-stat-name">${esc(subject)}</span>
          <span class="muted-text">${esc(formatDuration(minutes))} (${pct}%)</span>
        </div>
        <div class="progress-bar" aria-hidden="true">
          <div class="progress-bar-fill" style="width: ${pct}%;"></div>
        </div>
      `;
      subjectStatsEl.appendChild(row);
    });
  }

  function renderHistory() {
    const { historyListEl, historyEmptyEl } = getElements();
    if (!historyListEl || !historyEmptyEl) return;

    historyListEl.innerHTML = '';
    if (state.sessions.length === 0) {
      historyEmptyEl.hidden = false;
      return;
    }

    historyEmptyEl.hidden = true;
    const esc = window.StudentHubUI?.escapeHtml || ((v) => String(v));
    const fmtDate = window.StudentHubUI?.formatDateLabel || ((d) => d);

    const sorted = [...state.sessions].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    sorted.forEach((session) => {
      const item = document.createElement('article');
      item.className = 'list-item';
      item.dataset.sessionId = session.id;

      item.innerHTML = `
        <div class="task-body">
          <span class="task-title">${esc(session.subject)} &middot; ${esc(formatDuration(session.duration))}</span>
          ${session.description ? `<p class="task-notes">${esc(session.description)}</p>` : ''}
          <div class="task-meta">
            <span>${esc(fmtDate(session.date))}</span>
          </div>
        </div>
        <div class="item-actions">
          <button type="button" class="btn btn-danger btn-sm" data-action="delete">Delete</button>
        </div>
      `;

      item.querySelector('[data-action="delete"]').addEventListener('click', () => deleteSession(session.id));
      historyListEl.appendChild(item);
    });
  }

  function renderStudyView() {
    const totalMinutes = state.sessions.reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
    const subjectTotals = computeSubjectTotals();
    renderSummary(subjectTotals, totalMinutes);
    renderSubjectStats(subjectTotals, totalMinutes);
    renderHistory();
  }

  function bindEvents() {
    const { form, subjectInput, durationInput, dateInput, descInput } = getElements();

    if (dateInput && !dateInput.value) {
      dateInput.value = getTodayISO();
    }

    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const payload = {
        subject: subjectInput?.value || '',
        duration: durationInput?.value || '',
        date: dateInput?.value || '',
        description: descInput?.value || ''
      };

      const validationError = validateSessionInput(payload);
      if (validationError) {
        showFormError(validationError);
        return;
      }

      showFormError('');
      addSession(payload);
      form.reset();
      if (dateInput) dateInput.value = getTodayISO();
      renderStudyView();
    });
  }

  function initStudy() {
    state.sessions = loadSessions();
    bindEvents();
    renderStudyView();
  }

  window.StudentHubStudy = {
    getAll: () => [...state.sessions],
    formatDuration,
    reload: () => {
      state.sessions = loadSessions();
      renderStudyView();
    }
  };

  document.addEventListener('DOMContentLoaded', initStudy);
})();

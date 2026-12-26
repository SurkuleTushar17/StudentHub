(function () {
  'use strict';

  const ROOT_KEY = 'studenthub_data_v1';
  const LEGACY_KEYS = {
    tasks: 'studenthub_tasks',
    habits: 'studenthub_habits',
    studySessions: 'studenthub_study_sessions',
    goals: 'studenthub_goals'
  };

  function createDefaultStore() {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      tasks: [],
      habits: [],
      studySessions: [],
      goals: []
    };
  }

  function sanitizeStore(candidate) {
    const base = createDefaultStore();
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return base;
    }

    return {
      version: 1,
      updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : base.updatedAt,
      tasks: Array.isArray(candidate.tasks) ? candidate.tasks : [],
      habits: Array.isArray(candidate.habits) ? candidate.habits : [],
      studySessions: Array.isArray(candidate.studySessions) ? candidate.studySessions : [],
      goals: Array.isArray(candidate.goals) ? candidate.goals : []
    };
  }

  function readLegacyArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(ROOT_KEY);
      if (raw) {
        return sanitizeStore(JSON.parse(raw));
      }
      const migrated = createDefaultStore();
      migrated.tasks = readLegacyArray(LEGACY_KEYS.tasks);
      migrated.habits = readLegacyArray(LEGACY_KEYS.habits);
      migrated.studySessions = readLegacyArray(LEGACY_KEYS.studySessions);
      migrated.goals = readLegacyArray(LEGACY_KEYS.goals);

      saveStore(migrated);
      return migrated;
    } catch {
      updateStorageBadge('Recovered Empty Store');
      return createDefaultStore();
    }
  }

  function saveStore(store) {
    const sanitized = sanitizeStore(store);
    sanitized.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(ROOT_KEY, JSON.stringify(sanitized));
      updateStorageBadge('Saved Locally');
      return true;
    } catch {
      updateStorageBadge('Storage Unavailable');
      return false;
    }
  }

  function updateStorageBadge(text) {
    const badge = document.getElementById('storageStatusBadge');
    if (badge) badge.textContent = text;
  }

  let storeCache = loadStore();

  function get(domain, fallback = []) {
    if (!Object.prototype.hasOwnProperty.call(storeCache, domain)) {
      return fallback;
    }
    return storeCache[domain];
  }

  function set(domain, value) {
    storeCache[domain] = Array.isArray(value) ? value : [];
    saveStore(storeCache);
  }

  function getSnapshot() {
    return sanitizeStore(storeCache);
  }

  function reloadAllModules() {
    window.StudentHubTasks?.reload?.();
    window.StudentHubHabits?.reload?.();
    window.StudentHubStudy?.reload?.();
    window.StudentHubGoals?.reload?.();
    document.dispatchEvent(new CustomEvent('studenthub:dataChanged', { detail: { domain: 'all' } }));
  }

  function exportAsJson() {
    const payload = JSON.stringify(getSnapshot(), null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    const dateStamp = new Date().toISOString().split('T')[0];
    anchor.href = url;
    anchor.download = `studenthub-backup-${dateStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    window.StudentHubUI?.showToast('Backup exported as JSON.');
  }

  function handleImportFile(file, inputEl) {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Invalid backup structure');
        }

        const hasKnownKeys =
          'tasks' in parsed || 'habits' in parsed || 'studySessions' in parsed || 'goals' in parsed;
        if (!hasKnownKeys) {
          throw new Error('Backup file does not contain StudentHub records');
        }

        const nextStore = sanitizeStore(parsed);
        window.StudentHubUI?.showConfirmModal({
          title: 'Import Backup Data',
          message: 'Importing this file will replace your current tasks, habits, study logs, and goals. Continue?',
          confirmLabel: 'Import & Replace',
          onConfirm: () => {
            storeCache = nextStore;
            saveStore(storeCache);
            reloadAllModules();
            closeDataModal();
            window.StudentHubUI?.showToast('Backup imported successfully.');
          }
        });
      } catch {
        window.StudentHubUI?.showToast('Invalid JSON backup file. No data was changed.');
      } finally {
        if (inputEl) inputEl.value = '';
      }
    };
    reader.readAsText(file);
  }

  function resetAllData() {
    window.StudentHubUI?.showConfirmModal({
      title: 'Reset All Local Data',
      message: 'This will permanently erase all tasks, habits, study sessions, and goals from this browser.',
      confirmLabel: 'Reset All',
      onConfirm: () => {
        storeCache = createDefaultStore();
        saveStore(storeCache);
        Object.values(LEGACY_KEYS).forEach((k) => localStorage.removeItem(k));
        reloadAllModules();
        closeDataModal();
        window.StudentHubUI?.showToast('All local data has been reset.');
      }
    });
  }

  function openDataModal() {
    const modal = document.getElementById('dataModal');
    if (modal) modal.hidden = false;
  }

  function closeDataModal() {
    const modal = document.getElementById('dataModal');
    if (modal) modal.hidden = true;
  }

  function createSampleData() {
    const dayOffset = (offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    const now = new Date().toISOString();

    return {
      version: 1,
      updatedAt: now,
      tasks: [
        {
          id: 'sample_t1',
          title: 'Submit Algorithms Problem Set 5',
          priority: 'high',
          dueDate: dayOffset(1),
          description: 'Dynamic programming & graph traversal proofs',
          completed: false,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'sample_t2',
          title: 'Review Linear Algebra Lecture Notes',
          priority: 'medium',
          dueDate: dayOffset(0),
          description: 'Eigenvalues and diagonalization',
          completed: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'sample_t3',
          title: 'Draft Economics Research Outline',
          priority: 'low',
          dueDate: dayOffset(4),
          description: 'Include 3 peer-reviewed sources',
          completed: false,
          createdAt: now,
          updatedAt: now
        }
      ],
      habits: [
        {
          id: 'sample_h1',
          name: 'Review class notes for 20 mins',
          category: 'Study',
          completedDates: [dayOffset(-4), dayOffset(-3), dayOffset(-2), dayOffset(-1), dayOffset(0)],
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'sample_h2',
          name: 'Solve 2 coding practice problems',
          category: 'Study',
          completedDates: [dayOffset(-3), dayOffset(-2), dayOffset(-1)],
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'sample_h3',
          name: '8 hours of sleep',
          category: 'Health',
          completedDates: [dayOffset(-5), dayOffset(-2), dayOffset(-1), dayOffset(0)],
          createdAt: now,
          updatedAt: now
        }
      ],
      studySessions: [
        {
          id: 'sample_s1',
          subject: 'Computer Science',
          duration: 90,
          date: dayOffset(0),
          description: 'Implemented shortest-path Dijkstra lab',
          createdAt: now
        },
        {
          id: 'sample_s2',
          subject: 'Mathematics',
          duration: 60,
          date: dayOffset(-1),
          description: 'Matrix decomposition practice set',
          createdAt: now
        },
        {
          id: 'sample_s3',
          subject: 'Economics',
          duration: 45,
          date: dayOffset(-2),
          description: 'Macroeconomics reading & summary',
          createdAt: now
        }
      ],
      goals: [
        {
          id: 'sample_g1',
          title: 'Achieve 3.8+ GPA this semester',
          category: 'Academic',
          targetDate: dayOffset(45),
          progress: 70,
          completed: false,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'sample_g2',
          title: 'Complete 30-day study consistency challenge',
          category: 'Personal',
          targetDate: dayOffset(14),
          progress: 100,
          completed: true,
          createdAt: now,
          updatedAt: now
        }
      ]
    };
  }

  function loadSampleData() {
    storeCache = createSampleData();
    saveStore(storeCache);
    reloadAllModules();
    closeDataModal();
    window.StudentHubUI?.showToast('Sample student data loaded.');
  }

  function bindDataModalEvents() {
    const openBtn = document.getElementById('openDataModalBtn');
    const closeBtn = document.getElementById('closeDataModalBtn');
    const exportBtn = document.getElementById('exportDataBtn');
    const importInput = document.getElementById('importDataInput');
    const resetBtn = document.getElementById('clearAllDataBtn');
    const sampleBtn = document.getElementById('loadSampleDataBtn');
    const dashDemoBtn = document.getElementById('dashLoadDemoBtn');
    const modal = document.getElementById('dataModal');

    openBtn?.addEventListener('click', openDataModal);
    closeBtn?.addEventListener('click', closeDataModal);
    exportBtn?.addEventListener('click', exportAsJson);
    resetBtn?.addEventListener('click', resetAllData);
    sampleBtn?.addEventListener('click', loadSampleData);
    dashDemoBtn?.addEventListener('click', loadSampleData);

    importInput?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      handleImportFile(file, importInput);
    });

    modal?.addEventListener('click', (event) => {
      if (event.target === modal) closeDataModal();
    });
  }

  window.StudentHubStorage = {
    get,
    set,
    getSnapshot,
    exportAsJson,
    loadSampleData,
    resetAllData
  };

  document.addEventListener('DOMContentLoaded', () => {
    updateStorageBadge('Saved Locally');
    bindDataModalEvents();
  });
})();

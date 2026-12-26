(function () {
  'use strict';

  const VIEW_TITLES = {
    dashboard: 'Dashboard',
    tasks: 'Task Manager',
    habits: 'Habit Tracker',
    study: 'Study Tracker',
    goals: 'Goals Manager',
    reports: 'Reports & Analytics'
  };

  function initNavigation() {
    const navButtons = document.querySelectorAll('.nav-item[data-view]');
    const shortcutButtons = document.querySelectorAll('[data-nav-target]');
    const sections = document.querySelectorAll('.view-section');
    const pageTitle = document.getElementById('pageTitle');

    function switchView(viewName) {
      if (!VIEW_TITLES[viewName]) return;

      sections.forEach((section) => {
        const isTarget = section.id === `view-${viewName}`;
        section.hidden = !isTarget;
      });

      navButtons.forEach((btn) => {
        const isActive = btn.dataset.view === viewName;
        btn.classList.toggle('is-active', isActive);
        if (isActive) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      });

      if (pageTitle) {
        pageTitle.textContent = VIEW_TITLES[viewName];
      }

      closeMobileDrawer();
    }

    navButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    shortcutButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.navTarget));
    });
    window.StudentHubNav = { switchView };
  }

  function closeMobileDrawer() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const menuBtn = document.getElementById('mobileMenuBtn');

    if (sidebar) sidebar.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function initMobileDrawer() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const menuBtn = document.getElementById('mobileMenuBtn');
    const closeBtn = document.getElementById('closeSidebarBtn');

    if (menuBtn && sidebar) {
      menuBtn.addEventListener('click', () => {
        const willOpen = !sidebar.classList.contains('is-open');
        sidebar.classList.toggle('is-open', willOpen);
        if (backdrop) backdrop.hidden = !willOpen;
        menuBtn.setAttribute('aria-expanded', String(willOpen));
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', closeMobileDrawer);
    }

    if (backdrop) {
      backdrop.addEventListener('click', closeMobileDrawer);
    }
  }

  function renderCurrentDate() {
    const dateEl = document.getElementById('currentDate');
    if (!dateEl) return;

    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', resolved);

    const isDark = resolved === 'dark';
    const desktopBtn = document.getElementById('themeToggle');
    const mobileBtn = document.getElementById('mobileThemeToggle');
    const labelEl = document.getElementById('themeToggleLabel');

    if (desktopBtn) desktopBtn.setAttribute('aria-pressed', String(isDark));
    if (mobileBtn) mobileBtn.setAttribute('aria-pressed', String(isDark));
    if (labelEl) labelEl.textContent = isDark ? 'Light Mode' : 'Dark Mode';
  }

  function initThemeToggle() {
    const savedTheme = localStorage.getItem('studenthub_theme') || 'light';
    applyTheme(savedTheme);

    function toggleTheme() {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem('studenthub_theme', next);
      document.dispatchEvent(new CustomEvent('studenthub:themeChanged', { detail: { theme: next } }));
    }

    const desktopBtn = document.getElementById('themeToggle');
    const mobileBtn = document.getElementById('mobileThemeToggle');

    if (desktopBtn) desktopBtn.addEventListener('click', toggleTheme);
    if (mobileBtn) mobileBtn.addEventListener('click', toggleTheme);
  }

  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function formatDateLabel(isoDate) {
    if (!isoDate) return 'No date';
    const [year, month, day] = isoDate.split('-').map(Number);
    if (!year || !month || !day) return isoDate;
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function showToast(message) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3000);
  }

  function showConfirmModal({ title, message, confirmLabel = 'Delete', onConfirm }) {
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMessage');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    const proceedBtn = document.getElementById('confirmProceedBtn');

    if (!modal || !cancelBtn || !proceedBtn) return;

    if (titleEl) titleEl.textContent = title || 'Confirm Action';
    if (msgEl) msgEl.textContent = message || 'Are you sure?';
    proceedBtn.textContent = confirmLabel;

    modal.hidden = false;

    function cleanup() {
      modal.hidden = true;
      cancelBtn.removeEventListener('click', handleCancel);
      proceedBtn.removeEventListener('click', handleProceed);
    }

    function handleCancel() {
      cleanup();
    }

    function handleProceed() {
      cleanup();
      if (typeof onConfirm === 'function') onConfirm();
    }

    cancelBtn.addEventListener('click', handleCancel);
    proceedBtn.addEventListener('click', handleProceed);
  }

  window.StudentHubUI = {
    escapeHtml,
    formatDateLabel,
    showToast,
    showConfirmModal
  };

  document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initMobileDrawer();
    initThemeToggle();
    renderCurrentDate();

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      closeMobileDrawer();
      const dataModal = document.getElementById('dataModal');
      if (dataModal && !dataModal.hidden) dataModal.hidden = true;
      const confirmModal = document.getElementById('confirmModal');
      if (confirmModal && !confirmModal.hidden) {
        document.getElementById('confirmCancelBtn')?.click();
      }
    });
  });
})();

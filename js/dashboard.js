(function () {
  'use strict';

  let weeklyChartInstance = null;

  function toLocalISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getLast7Days() {
    const result = [];
    const today = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      result.push({
        iso: toLocalISODate(d),
        label: d.toLocaleDateString('en-US', { weekday: 'short' })
      });
    }
    return result;
  }

  function formatMinutes(mins) {
    const total = Math.max(0, Math.round(Number(mins) || 0));
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
  }

  function updateWelcomeGreeting() {
    const heading = document.getElementById('dashboardHeading');
    if (!heading) return;
    const hour = new Date().getHours();
    let greeting = 'Good evening';
    if (hour < 12) greeting = 'Good morning';
    else if (hour < 17) greeting = 'Good afternoon';
    heading.textContent = `${greeting}, Student`;
  }

  function renderKPIs(store) {
    const today = toLocalISODate(new Date());
    const tasks = store.tasks || [];
    const habits = store.habits || [];
    const sessions = store.studySessions || [];

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.completed).length;

    const activeHabits = habits.length;
    const habitsDoneToday = habits.filter(
      (h) => Array.isArray(h.completedDates) && h.completedDates.includes(today)
    ).length;

    const todayStudyMinutes = sessions
      .filter((s) => s.date === today)
      .reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
    const tasksDueToday = tasks.filter((t) => t.dueDate === today);
    const taskPool = tasksDueToday.length > 0 ? tasksDueToday : tasks;
    const taskProgress =
      taskPool.length > 0 ? taskPool.filter((t) => t.completed).length / taskPool.length : null;
    const habitProgress = activeHabits > 0 ? habitsDoneToday / activeHabits : null;

    const signals = [taskProgress, habitProgress].filter((v) => v !== null);
    const dailyPct =
      signals.length > 0
        ? Math.round((signals.reduce((a, b) => a + b, 0) / signals.length) * 100)
        : 0;

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setEl('dashTotalTasks', String(totalTasks));
    setEl('dashCompletedTasks', String(completedTasks));
    setEl('dashActiveHabits', String(activeHabits));
    setEl('dashHabitsCompletedToday', `${habitsDoneToday} completed today`);
    setEl('dashTodayStudy', formatMinutes(todayStudyMinutes));
    setEl('dashDailyProgressValue', `${dailyPct}%`);

    const barFill = document.getElementById('dashDailyProgressBar');
    if (barFill) {
      barFill.style.width = `${dailyPct}%`;
      barFill.parentElement?.setAttribute('aria-valuenow', String(dailyPct));
    }
  }

  function renderUpcomingTasks(store) {
    const listEl = document.getElementById('dashUpcomingTasksList');
    const emptyEl = document.getElementById('dashUpcomingEmpty');
    if (!listEl || !emptyEl) return;

    const esc = window.StudentHubUI?.escapeHtml || ((v) => String(v));
    const fmtDate = window.StudentHubUI?.formatDateLabel || ((d) => d);

    const upcoming = (store.tasks || [])
      .filter((t) => !t.completed)
      .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))
      .slice(0, 5);

    listEl.innerHTML = '';
    if (upcoming.length === 0) {
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    upcoming.forEach((task) => {
      const li = document.createElement('li');
      li.className = 'list-item';
      const priorityLabel = task.priority ? task.priority.charAt(0).toUpperCase() + task.priority.slice(1) : 'Medium';
      li.innerHTML = `
        <div class="task-body">
          <span class="task-title">${esc(task.title)}</span>
          <span class="task-meta">Due: ${esc(fmtDate(task.dueDate))}</span>
        </div>
        <span class="badge badge-${esc(task.priority || 'medium')}">${esc(priorityLabel)}</span>
      `;
      listEl.appendChild(li);
    });
  }

  function renderWeeklyChart(store) {
    const canvas = document.getElementById('dashWeeklyChart');
    if (!canvas || typeof Chart === 'undefined') return;

    const days = getLast7Days();
    const habits = store.habits || [];
    const sessions = store.studySessions || [];

    const habitCounts = days.map((d) =>
      habits.filter((h) => Array.isArray(h.completedDates) && h.completedDates.includes(d.iso)).length
    );

    const studyHours = days.map((d) => {
      const mins = sessions
        .filter((s) => s.date === d.iso)
        .reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
      return Number((mins / 60).toFixed(2));
    });

    if (weeklyChartInstance) {
      weeklyChartInstance.destroy();
    }

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';

    weeklyChartInstance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: days.map((d) => d.label),
        datasets: [
          {
            label: 'Study Hours',
            data: studyHours,
            backgroundColor: '#2563eb',
            borderRadius: 6
          },
          {
            label: 'Habits Completed',
            data: habitCounts,
            backgroundColor: '#16a34a',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: textColor }
          }
        },
        scales: {
          x: {
            ticks: { color: textColor },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: { color: textColor },
            grid: { color: gridColor }
          }
        }
      }
    });
  }

  function refreshDashboard() {
    const store = window.StudentHubStorage?.getSnapshot?.() || {
      tasks: window.StudentHubTasks?.getAll?.() || [],
      habits: window.StudentHubHabits?.getAll?.() || [],
      studySessions: window.StudentHubStudy?.getAll?.() || [],
      goals: window.StudentHubGoals?.getAll?.() || []
    };

    const hasAnyData =
      (store.tasks?.length || 0) > 0 ||
      (store.habits?.length || 0) > 0 ||
      (store.studySessions?.length || 0) > 0 ||
      (store.goals?.length || 0) > 0;

    const demoBtn = document.getElementById('dashLoadDemoBtn');
    if (demoBtn) demoBtn.hidden = hasAnyData;

    updateWelcomeGreeting();
    renderKPIs(store);
    renderUpcomingTasks(store);
    renderWeeklyChart(store);
  }

  window.StudentHubDashboard = {
    refresh: refreshDashboard
  };

  document.addEventListener('DOMContentLoaded', refreshDashboard);
  document.addEventListener('studenthub:dataChanged', refreshDashboard);
  document.addEventListener('studenthub:themeChanged', refreshDashboard);
})();

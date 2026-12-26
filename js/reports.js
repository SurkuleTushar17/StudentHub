(function () {
  'use strict';

  const charts = {
    weeklyProductivity: null,
    monthlyHabit: null,
    studyBySubject: null,
    taskStats: null
  };

  function toLocalISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getLastNDays(n) {
    const days = [];
    const today = new Date();
    for (let i = n - 1; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      days.push({
        iso: toLocalISODate(d),
        shortLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        weekday: d.toLocaleDateString('en-US', { weekday: 'short' })
      });
    }
    return days;
  }

  function getThemeColors() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      text: isDark ? '#cbd5e1' : '#475569',
      grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)'
    };
  }

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  function renderSummaryMetrics(store) {
    const tasks = store.tasks || [];
    const habits = store.habits || [];
    const sessions = store.studySessions || [];
    const goals = store.goals || [];

    const completedTasks = tasks.filter((t) => t.completed).length;
    const taskRate = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

    const last30 = getLastNDays(30).map((d) => d.iso);
    const last30Set = new Set(last30);
    let habitCompletions = 0;
    habits.forEach((h) => {
      (h.completedDates || []).forEach((d) => {
        if (last30Set.has(d)) habitCompletions += 1;
      });
    });
    const possibleMonthly = habits.length * 30;
    const habitRate = possibleMonthly > 0 ? Math.round((habitCompletions / possibleMonthly) * 100) : 0;

    const totalMinutes = sessions.reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
    const totalHours = (totalMinutes / 60).toFixed(1);

    const completedGoals = goals.filter((g) => g.completed || Number(g.progress) >= 100).length;

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setEl('reportTaskRate', `${taskRate}%`);
    setEl('reportHabitRate', `${habitRate}%`);
    setEl('reportStudyHours', `${totalHours}h`);
    setEl('reportGoalsCompleted', String(completedGoals));
  }

  function renderWeeklyProductivityChart(store, colors) {
    const canvas = document.getElementById('weeklyProductivityChart');
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart('weeklyProductivity');

    const days = getLastNDays(7);
    const sessions = store.studySessions || [];
    const habits = store.habits || [];

    const studyHours = days.map((d) => {
      const mins = sessions
        .filter((s) => s.date === d.iso)
        .reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
      return Number((mins / 60).toFixed(2));
    });

    const habitCounts = days.map((d) =>
      habits.filter((h) => Array.isArray(h.completedDates) && h.completedDates.includes(d.iso)).length
    );

    charts.weeklyProductivity = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: days.map((d) => d.weekday),
        datasets: [
          {
            label: 'Study Hours',
            data: studyHours,
            backgroundColor: '#2563eb',
            borderRadius: 6
          },
          {
            label: 'Habits Done',
            data: habitCounts,
            backgroundColor: '#16a34a',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: colors.text } } },
        scales: {
          x: { ticks: { color: colors.text }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: colors.text }, grid: { color: colors.grid } }
        }
      }
    });
  }

  function renderMonthlyHabitChart(store, colors) {
    const canvas = document.getElementById('monthlyHabitChart');
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart('monthlyHabit');

    const days = getLastNDays(30);
    const habits = store.habits || [];

    const dailyRates = days.map((d) => {
      if (habits.length === 0) return 0;
      const done = habits.filter(
        (h) => Array.isArray(h.completedDates) && h.completedDates.includes(d.iso)
      ).length;
      return Math.round((done / habits.length) * 100);
    });

    charts.monthlyHabit = new Chart(canvas, {
      type: 'line',
      data: {
        labels: days.map((d) => d.shortLabel),
        datasets: [
          {
            label: 'Habit Completion (%)',
            data: dailyRates,
            borderColor: '#16a34a',
            backgroundColor: 'rgba(22, 163, 74, 0.12)',
            fill: true,
            tension: 0.25,
            pointRadius: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: colors.text } } },
        scales: {
          x: {
            ticks: { color: colors.text, maxTicksLimit: 8 },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            max: 100,
            ticks: { color: colors.text },
            grid: { color: colors.grid }
          }
        }
      }
    });
  }

  function renderStudyBySubjectChart(store, colors) {
    const canvas = document.getElementById('studyBySubjectChart');
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart('studyBySubject');

    const sessions = store.studySessions || [];
    const totals = {};
    sessions.forEach((s) => {
      const subj = s.subject || 'Other';
      totals[subj] = (totals[subj] || 0) + (Number(s.duration) || 0);
    });

    const labels = Object.keys(totals);
    const hours = labels.map((l) => Number((totals[l] / 60).toFixed(2)));

    const palette = ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#4f46e5', '#64748b'];

    charts.studyBySubject = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels.length > 0 ? labels : ['No study data'],
        datasets: [
          {
            data: hours.length > 0 ? hours : [1],
            backgroundColor: hours.length > 0 ? palette.slice(0, labels.length) : ['#cbd5e1'],
            borderWidth: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: colors.text }
          }
        }
      }
    });
  }

  function renderTaskStatsChart(store, colors) {
    const canvas = document.getElementById('taskStatsChart');
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart('taskStats');

    const tasks = store.tasks || [];
    const completed = tasks.filter((t) => t.completed).length;
    const pendingHigh = tasks.filter((t) => !t.completed && t.priority === 'high').length;
    const pendingMedium = tasks.filter((t) => !t.completed && t.priority === 'medium').length;
    const pendingLow = tasks.filter((t) => !t.completed && t.priority === 'low').length;

    charts.taskStats = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['Completed', 'Pending (High)', 'Pending (Medium)', 'Pending (Low)'],
        datasets: [
          {
            label: 'Tasks',
            data: [completed, pendingHigh, pendingMedium, pendingLow],
            backgroundColor: ['#16a34a', '#dc2626', '#d97706', '#2563eb'],
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: colors.text }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { stepSize: 1, color: colors.text }, grid: { color: colors.grid } }
        }
      }
    });
  }

  function refreshReports() {
    const store = window.StudentHubStorage?.getSnapshot?.() || {
      tasks: window.StudentHubTasks?.getAll?.() || [],
      habits: window.StudentHubHabits?.getAll?.() || [],
      studySessions: window.StudentHubStudy?.getAll?.() || [],
      goals: window.StudentHubGoals?.getAll?.() || []
    };

    const colors = getThemeColors();
    renderSummaryMetrics(store);
    renderWeeklyProductivityChart(store, colors);
    renderMonthlyHabitChart(store, colors);
    renderStudyBySubjectChart(store, colors);
    renderTaskStatsChart(store, colors);
  }

  window.StudentHubReports = {
    refresh: refreshReports
  };

  document.addEventListener('DOMContentLoaded', refreshReports);
  document.addEventListener('studenthub:dataChanged', refreshReports);
  document.addEventListener('studenthub:themeChanged', refreshReports);
})();

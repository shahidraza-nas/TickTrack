import { formatDuration, formatDateLabel, buildDefaultRange } from '../utils/timer.js';

const taskInput = document.getElementById('taskName');
const addButton = document.getElementById('addTaskButton');
const taskList = document.getElementById('taskList');
const dateRangeInput = document.getElementById('dateRange');
const totalTime = document.getElementById('totalTime');
const activeCount = document.getElementById('activeCount');
const statusPill = document.getElementById('statusPill');
const applyFilterButton = document.getElementById('applyFilter');
const last7Button = document.getElementById('last7Button');

let currentRange = buildDefaultRange();
let fp;

function updateStatusPill() {
  const defaultRange = buildDefaultRange();
  const isLast7 = currentRange.startDate === defaultRange.startDate && currentRange.endDate === defaultRange.endDate;
  if (isLast7) {
    statusPill.textContent = 'Last 7 days';
  } else if (currentRange.startDate === currentRange.endDate) {
    statusPill.textContent = formatDateLabel(currentRange.startDate);
  } else {
    statusPill.textContent = `${formatDateLabel(currentRange.startDate)} → ${formatDateLabel(currentRange.endDate)}`;
  }
}

function renderTasks(tasks) {
  taskList.innerHTML = '';

  if (tasks.length === 0) {
    taskList.innerHTML = '<div class="empty-state">No tasks found for this range.</div>';
    return;
  }

  tasks.forEach((task) => {
    const card = document.createElement('article');
    card.className = `task-card ${task.isActive ? 'active' : ''}`;

    card.innerHTML = `
      <div class="task-meta">
        <div class="task-title">${task.name}</div>
        <div class="task-info">${formatDateLabel(task.createdAt)}</div>
      </div>
      <div class="task-controls">
        <div class="task-duration">${formatDuration(task.duration)}</div>
        <div class="task-actions">
          <button class="icon-button start-button" data-action="toggle" data-id="${task.id}">
            ${task.isActive ? '⏹' : '▶'}
          </button>
          <button class="icon-button delete-button" data-action="delete" data-id="${task.id}">
            🗑
          </button>
        </div>
      </div>
    `;

    taskList.appendChild(card);
  });

  taskList.querySelectorAll('.icon-button').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;
      const taskId = Number(button.dataset.id);
      if (action === 'toggle') {
        window.tickTrack.toggleTask(taskId).then(loadTasks);
      }
      if (action === 'delete') {
        window.tickTrack.deleteTask(taskId).then(loadTasks);
      }
    });
  });
}

function renderSummary(summary) {
  totalTime.textContent = formatDuration(summary.total);
  activeCount.textContent = summary.active || 0;
}

function loadTasks() {
  window.tickTrack.loadTasks(currentRange).then(renderTasks);
  window.tickTrack.loadSummary(currentRange).then(renderSummary);
}

function applyDateFilter() {
  const selected = fp.selectedDates;
  if (selected.length === 0) return;
  let start, end;
  if (selected.length === 1) {
    start = end = selected[0].toISOString().split('T')[0];
  } else {
    const sorted = selected.sort((a, b) => a - b);
    start = sorted[0].toISOString().split('T')[0];
    end = sorted[1].toISOString().split('T')[0];
  }
  currentRange = { startDate: start, endDate: end };
  updateStatusPill();
  loadTasks();
}

addButton.addEventListener('click', () => {
  const name = taskInput.value.trim();
  if (!name) {
    taskInput.focus();
    return;
  }
  window.tickTrack.addTask(name).then(() => {
    taskInput.value = '';
    loadTasks();
  });
});

applyFilterButton.addEventListener('click', applyDateFilter);
last7Button.addEventListener('click', () => {
  currentRange = buildDefaultRange();
  fp.setDate([currentRange.startDate, currentRange.endDate]);
  updateStatusPill();
  loadTasks();
});

window.addEventListener('DOMContentLoaded', () => {
  fp = flatpickr("#dateRange", {
    mode: "range",
    dateFormat: "Y-m-d",
    defaultDate: [currentRange.startDate, currentRange.endDate],
  });
  loadTasks();
  setInterval(loadTasks, 1000);
});

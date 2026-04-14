const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('path');
const Database = require('./database/db');

const isDev = !app.isPackaged;
let mainWindow;
let db;

function assertString(value, name) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
}

function assertId(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number`);
  }
}

function assertRange(range) {
  if (range == null) return;
  if (typeof range !== 'object') throw new Error('range must be an object');
  const { startDate, endDate } = range;
  if (startDate != null && typeof startDate !== 'string') throw new Error('range.startDate must be a string');
  if (endDate != null && typeof endDate !== 'string') throw new Error('range.endDate must be a string');
}

function assertTarget(target) {
  if (!target || typeof target !== 'object') throw new Error('target must be an object');
  const { targetType, targetId } = target;
  if (!['project', 'task', 'subtask'].includes(targetType)) {
    throw new Error('target.targetType must be project, task, or subtask');
  }
  assertId(targetId, 'target.targetId');
  return { targetType, targetId };
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 480,
    height: 1000,
    minWidth: 400,
    minHeight: 800,
    title: 'BumbleBee',
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    try {
      await mainWindow.loadURL('http://127.0.0.1:5173');
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    } catch (_) {
      await mainWindow.loadFile(path.join(__dirname, 'renderer', 'dist', 'index.html'));
    }
  } else {
    await mainWindow.loadFile(path.join(__dirname, 'renderer', 'dist', 'index.html'));
  }

  mainWindow.removeMenu();
}

app.whenReady().then(() => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const devCsp = [
      "default-src 'self' http://127.0.0.1:5173",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' http://127.0.0.1:5173",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' ws://127.0.0.1:5173 http://127.0.0.1:5173",
      "frame-src 'self'",
    ].join('; ');

    const prodCsp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self'",
    ].join('; ');

    const csp = isDev ? devCsp : prodCsp;
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });

  const userDataDir = app.getPath('userData');
  db = new Database({
    sqlitePath: path.join(userDataDir, 'ticktrack.sqlite'),
    legacyJsonPath: path.join(userDataDir, 'ticktrack.json'),
  });
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('load-summary', (event, range) => {
  return (async () => {
    try {
      assertRange(range);
      return await db.getSummary(range);
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});

ipcMain.handle('load-targets', (event, range) => {
  return (async () => {
    try {
      assertRange(range);
      return await db.getTargets(range);
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});

ipcMain.handle('add-project', (event, name) => {
  return (async () => {
    try {
      assertString(name, 'project name');
      return await db.addProject(name.trim());
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});

ipcMain.handle('add-task-v2', (event, payload) => {
  return (async () => {
    try {
      if (!payload || typeof payload !== 'object') throw new Error('payload must be an object');
      const { name, projectId = null } = payload;
      assertString(name, 'task name');
      if (projectId != null) assertId(projectId, 'projectId');
      return await db.addTask({ name: name.trim(), projectId });
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});

ipcMain.handle('add-subtask', (event, payload) => {
  return (async () => {
    try {
      if (!payload || typeof payload !== 'object') throw new Error('payload must be an object');
      const { name, taskId } = payload;
      assertString(name, 'subtask name');
      assertId(taskId, 'taskId');
      return await db.addSubtask({ name: name.trim(), taskId });
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});

ipcMain.handle('toggle-timer', (event, target) => {
  return (async () => {
    try {
      const { targetType, targetId } = assertTarget(target);
      return await db.toggleTimer({ targetType, targetId });
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});

ipcMain.handle('delete-target', (event, target) => {
  return (async () => {
    try {
      const { targetType, targetId } = assertTarget(target);
      return await db.deleteTarget({ targetType, targetId });
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  })();
});
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const JsonLegacy = require('./db-json-legacy');

function ensureDirForFile(filePath) {
  const folder = path.dirname(filePath);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
}

function atomicWriteFile(filePath, buffer) {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, buffer);
  fs.renameSync(tmp, filePath);
}

function isoNow() {
  return new Date().toISOString();
}

class TickTrackDatabase {
  constructor(options) {
    if (typeof options === 'string') {
      this.sqlitePath = options.replace(/\.json$/i, '.sqlite');
      this.legacyJsonPath = options;
    } else {
      this.sqlitePath = options.sqlitePath;
      this.legacyJsonPath = options.legacyJsonPath;
    }

    ensureDirForFile(this.sqlitePath);

    this.SQL = null;
    this.db = null;
    this.ready = this.init();
  }

  async init() {
    this.SQL = await initSqlJs();

    if (fs.existsSync(this.sqlitePath)) {
      const fileBuffer = fs.readFileSync(this.sqlitePath);
      this.db = new this.SQL.Database(new Uint8Array(fileBuffer));
    } else {
      this.db = new this.SQL.Database();
    }

    this.ensureSchema();
    this.maybeMigrateFromJson();
    this.saveToDisk();
  }

  ensureSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        projectId INTEGER NULL,
        name TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subtasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        taskId INTEGER NOT NULL,
        name TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        targetType TEXT NOT NULL,
        targetId INTEGER NOT NULL,
        startTime TEXT NOT NULL,
        endTime TEXT NULL,
        duration REAL NOT NULL DEFAULT 0,
        date TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_projectId ON tasks(projectId);
      CREATE INDEX IF NOT EXISTS idx_subtasks_taskId ON subtasks(taskId);
      CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
      CREATE INDEX IF NOT EXISTS idx_sessions_target ON sessions(targetType, targetId);
      CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(targetType, targetId, endTime);
    `);
  }

  hasAnyData() {
    const res = this.db.exec(
      `SELECT
         (SELECT COUNT(1) FROM projects) AS p,
         (SELECT COUNT(1) FROM tasks) AS t,
         (SELECT COUNT(1) FROM sessions) AS s`
    );
    const row = res?.[0]?.values?.[0];
    if (!row) return false;
    const [p, t, s] = row;
    return (p || 0) + (t || 0) + (s || 0) > 0;
  }

  maybeMigrateFromJson() {
    if (!this.legacyJsonPath) return;
    const json = new JsonLegacy(this.legacyJsonPath);
    if (!json.exists()) return;
    if (this.hasAnyData()) return;

    let data;
    try {
      data = json.load();
    } catch (_) {
      return;
    }

    const projects = Array.isArray(data.projects) ? data.projects : [];
    const tasks = Array.isArray(data.tasks) ? data.tasks : [];
    const subtasks = Array.isArray(data.subtasks) ? data.subtasks : [];
    const sessions = Array.isArray(data.sessions) ? data.sessions : [];

    this.db.exec('BEGIN');
    try {
      const insertProject = this.db.prepare(`INSERT INTO projects(id, name, createdAt) VALUES (?, ?, ?)`);
      const insertTask = this.db.prepare(`INSERT INTO tasks(id, projectId, name, createdAt) VALUES (?, ?, ?, ?)`);
      const insertSubtask = this.db.prepare(`INSERT INTO subtasks(id, taskId, name, createdAt) VALUES (?, ?, ?, ?)`);
      const insertSession = this.db.prepare(
        `INSERT INTO sessions(id, targetType, targetId, startTime, endTime, duration, date)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      for (const p of projects) {
        if (!p || typeof p.id !== 'number') continue;
        insertProject.run([p.id, String(p.name || ''), String(p.createdAt || isoNow())]);
      }
      insertProject.free();

      for (const t of tasks) {
        if (!t || typeof t.id !== 'number') continue;
        insertTask.run([t.id, t.projectId == null ? null : t.projectId, String(t.name || ''), String(t.createdAt || isoNow())]);
      }
      insertTask.free();

      for (const st of subtasks) {
        if (!st || typeof st.id !== 'number') continue;
        insertSubtask.run([st.id, st.taskId, String(st.name || ''), String(st.createdAt || isoNow())]);
      }
      insertSubtask.free();

      for (const s of sessions) {
        if (!s || typeof s.id !== 'number') continue;
        const targetType = s.targetType || 'task';
        const targetId = s.targetId ?? s.taskId;
        insertSession.run([
          s.id,
          targetType,
          targetId,
          String(s.startTime || isoNow()),
          s.endTime == null ? null : String(s.endTime),
          typeof s.duration === 'number' ? s.duration : 0,
          String(s.date || String(s.startTime || '').slice(0, 10) || isoNow().slice(0, 10)),
        ]);
      }
      insertSession.free();

      // Keep autoincrement sequences in sync by setting sqlite_sequence
      const bumpSeq = (table, nextId) => {
        if (typeof nextId !== 'number' || nextId <= 0) return;
        this.db.exec(`INSERT OR REPLACE INTO sqlite_sequence(name, seq) VALUES ('${table}', ${nextId - 1});`);
      };
      bumpSeq('projects', data.nextProjectId);
      bumpSeq('tasks', data.nextTaskId);
      bumpSeq('subtasks', data.nextSubtaskId);
      bumpSeq('sessions', data.nextSessionId);

      this.db.exec('COMMIT');
      try {
        json.backup();
      } catch (_) {
        // ignore
      }
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  saveToDisk() {
    const bytes = this.db.export();
    atomicWriteFile(this.sqlitePath, Buffer.from(bytes));
  }

  run(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.run(params);
    } finally {
      stmt.free();
    }
  }

  get(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      if (!stmt.step()) return null;
      return stmt.getAsObject();
    } finally {
      stmt.free();
    }
  }

  all(sql, params = []) {
    const stmt = this.db.prepare(sql);
    const rows = [];
    try {
      stmt.bind(params);
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }

  async addProject(name) {
    await this.ready;
    const createdAt = isoNow();
    this.run('INSERT INTO projects(name, createdAt) VALUES (?, ?)', [name, createdAt]);
    const row = this.get('SELECT last_insert_rowid() AS id');
    this.saveToDisk();
    return { type: 'project', id: Number(row.id), name, createdAt };
  }

  async addTask({ name, projectId = null }) {
    await this.ready;
    const createdAt = isoNow();
    this.run('INSERT INTO tasks(projectId, name, createdAt) VALUES (?, ?, ?)', [projectId, name, createdAt]);
    const row = this.get('SELECT last_insert_rowid() AS id');
    this.saveToDisk();
    return { type: 'task', id: Number(row.id), projectId, name, createdAt };
  }

  async addSubtask({ name, taskId }) {
    await this.ready;
    const createdAt = isoNow();
    this.run('INSERT INTO subtasks(taskId, name, createdAt) VALUES (?, ?, ?)', [taskId, name, createdAt]);
    const row = this.get('SELECT last_insert_rowid() AS id');
    this.saveToDisk();
    return { type: 'subtask', id: Number(row.id), taskId, name, createdAt };
  }

  async deleteTarget({ targetType, targetId }) {
    await this.ready;

    this.db.exec('BEGIN');
    try {
      if (targetType === 'project') {
        this.run("DELETE FROM sessions WHERE targetType = 'project' AND targetId = ?", [targetId]);
        const taskIds = this.all('SELECT id FROM tasks WHERE projectId = ?', [targetId]).map((r) => r.id);
        if (taskIds.length) {
          const placeholders = taskIds.map(() => '?').join(',');
          this.db.exec(`DELETE FROM sessions WHERE targetType = 'task' AND targetId IN (${placeholders});`, taskIds);
          const subtaskIds = this.all(`SELECT id FROM subtasks WHERE taskId IN (${placeholders})`, taskIds).map((r) => r.id);
          if (subtaskIds.length) {
            const p2 = subtaskIds.map(() => '?').join(',');
            this.db.exec(`DELETE FROM sessions WHERE targetType = 'subtask' AND targetId IN (${p2});`, subtaskIds);
          }
          this.db.exec(`DELETE FROM subtasks WHERE taskId IN (${placeholders});`, taskIds);
          this.db.exec(`DELETE FROM tasks WHERE id IN (${placeholders});`, taskIds);
        }
        this.run('DELETE FROM projects WHERE id = ?', [targetId]);
      } else if (targetType === 'task') {
        this.run("DELETE FROM sessions WHERE targetType = 'task' AND targetId = ?", [targetId]);
        const subtaskIds = this.all('SELECT id FROM subtasks WHERE taskId = ?', [targetId]).map((r) => r.id);
        if (subtaskIds.length) {
          const placeholders = subtaskIds.map(() => '?').join(',');
          this.db.exec(`DELETE FROM sessions WHERE targetType = 'subtask' AND targetId IN (${placeholders});`, subtaskIds);
        }
        this.run('DELETE FROM subtasks WHERE taskId = ?', [targetId]);
        this.run('DELETE FROM tasks WHERE id = ?', [targetId]);
      } else if (targetType === 'subtask') {
        this.run("DELETE FROM sessions WHERE targetType = 'subtask' AND targetId = ?", [targetId]);
        this.run('DELETE FROM subtasks WHERE id = ?', [targetId]);
      }

      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }

    this.saveToDisk();
    return { deleted: true };
  }

  async toggleTimer({ targetType, targetId }) {
    await this.ready;
    const active = this.get(
      'SELECT id, startTime FROM sessions WHERE targetType = ? AND targetId = ? AND endTime IS NULL LIMIT 1',
      [targetType, targetId]
    );

    if (active) {
      const now = new Date();
      const duration = (now.getTime() - new Date(active.startTime).getTime()) / 1000;
      this.run('UPDATE sessions SET endTime = ?, duration = ? WHERE id = ?', [now.toISOString(), duration, active.id]);
      this.saveToDisk();
      return { stopped: true };
    }

    // Enforce a single active timer globally so rollups stay correct and predictable.
    // (Avoids multiple concurrent timers causing ambiguous aggregation.)
    this.db.exec('BEGIN');
    try {
      const nowIso = isoNow();
      const running = this.all("SELECT id, startTime FROM sessions WHERE endTime IS NULL");
      for (const row of running) {
        const now = new Date(nowIso);
        const duration = (now.getTime() - new Date(row.startTime).getTime()) / 1000;
        this.run('UPDATE sessions SET endTime = ?, duration = ? WHERE id = ?', [nowIso, duration, row.id]);
      }

      this.run(
        'INSERT INTO sessions(targetType, targetId, startTime, endTime, duration, date) VALUES (?, ?, ?, NULL, 0, ?)',
        [targetType, targetId, nowIso, nowIso.slice(0, 10)]
      );
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.saveToDisk();
    return { started: true };
  }

  filterSessions(sessions, range) {
    const start = range?.startDate || '0000-01-01';
    const end = range?.endDate || '9999-12-31';
    return sessions.filter((session) => session.date >= start && session.date <= end);
  }

  async getTargets(range) {
    await this.ready;
    const start = range?.startDate || '0000-01-01';
    const end = range?.endDate || '9999-12-31';

    const createdInRange = (createdAt) => {
      if (!createdAt) return false;
      const d = String(createdAt).slice(0, 10);
      return d >= start && d <= end;
    };

    const sessions = this.all('SELECT * FROM sessions').map((s) => ({
      id: Number(s.id),
      targetType: s.targetType,
      targetId: Number(s.targetId),
      startTime: s.startTime,
      endTime: s.endTime === null ? null : s.endTime,
      duration: Number(s.duration || 0),
      date: s.date,
    }));

    const sessionsByKey = new Map();
    for (const session of sessions) {
      const key = `${session.targetType}:${session.targetId}`;
      if (!sessionsByKey.has(key)) sessionsByKey.set(key, []);
      sessionsByKey.get(key).push(session);
    }

    const compute = (targetType, targetId) => {
      const key = `${targetType}:${targetId}`;
      const all = sessionsByKey.get(key) || [];
      const filtered = this.filterSessions(all, range);
      let baseDuration = 0;
      let isActive = false;
      let activeStartTime = null;

      for (const session of filtered) {
        if (session.endTime === null) {
          isActive = true;
          activeStartTime = session.startTime;
        } else {
          baseDuration += session.duration || 0;
        }
      }

      return { baseDuration, isActive, activeStartTime };
    };

    const shouldKeepLeaf = (node) => {
      if (!node) return false;
      if (node.isActive) return true;
      if (typeof node.baseDuration === 'number' && node.baseDuration > 0) return true;
      return createdInRange(node.createdAt);
    };

    const projects = this.all('SELECT * FROM projects ORDER BY id DESC').map((p) => ({
      id: Number(p.id),
      name: p.name,
      createdAt: p.createdAt,
    }));
    const tasks = this.all('SELECT * FROM tasks ORDER BY id DESC').map((t) => ({
      id: Number(t.id),
      projectId: t.projectId == null ? null : Number(t.projectId),
      name: t.name,
      createdAt: t.createdAt,
    }));
    const subtasks = this.all('SELECT * FROM subtasks ORDER BY id DESC').map((st) => ({
      id: Number(st.id),
      taskId: Number(st.taskId),
      name: st.name,
      createdAt: st.createdAt,
    }));

    const subtasksByTask = new Map();
    for (const st of subtasks) {
      if (!subtasksByTask.has(st.taskId)) subtasksByTask.set(st.taskId, []);
      subtasksByTask.get(st.taskId).push(st);
    }

    const tasksByProject = new Map();
    const orphanTasks = [];
    for (const t of tasks) {
      if (t.projectId == null) {
        orphanTasks.push(t);
        continue;
      }
      if (!tasksByProject.has(t.projectId)) tasksByProject.set(t.projectId, []);
      tasksByProject.get(t.projectId).push(t);
    }

    const projectNodes = projects
      .map((p) => {
        const pAgg = compute('project', p.id);
        const taskNodes = (tasksByProject.get(p.id) || [])
          .map((t) => {
            const tAgg = compute('task', t.id);
            const subtaskNodes = (subtasksByTask.get(t.id) || [])
              .map((st) => {
                const stAgg = compute('subtask', st.id);
                return {
                  type: 'subtask',
                  id: st.id,
                  name: st.name,
                  createdAt: st.createdAt,
                  ...stAgg,
                };
              })
              .filter(shouldKeepLeaf);

            // Roll up subtask time into the task.
            const stBase = subtaskNodes.reduce((sum, st) => sum + (typeof st.baseDuration === 'number' ? st.baseDuration : 0), 0);
            const activeSubtask = subtaskNodes.find((st) => st?.isActive);

            const taskNode = {
              type: 'task',
              id: t.id,
              projectId: t.projectId,
              name: t.name,
              createdAt: t.createdAt,
              ...tAgg,
              baseDuration: (tAgg.baseDuration || 0) + stBase,
              isActive: Boolean(tAgg.isActive || activeSubtask),
              activeStartTime: tAgg.activeStartTime || activeSubtask?.activeStartTime || null,
              subtasks: subtaskNodes,
            };

            if (subtaskNodes.length > 0) return taskNode;
            return shouldKeepLeaf(taskNode) ? taskNode : null;
          })
          .filter(Boolean);

        // Roll up task time into the project.
        const tBase = taskNodes.reduce((sum, t) => sum + (typeof t.baseDuration === 'number' ? t.baseDuration : 0), 0);
        const activeTask = taskNodes.find((t) => t?.isActive);

        const projectNode = {
          type: 'project',
          id: p.id,
          name: p.name,
          createdAt: p.createdAt,
          ...pAgg,
          baseDuration: (pAgg.baseDuration || 0) + tBase,
          isActive: Boolean(pAgg.isActive || activeTask),
          activeStartTime: pAgg.activeStartTime || activeTask?.activeStartTime || null,
          tasks: taskNodes,
        };

        if (taskNodes.length > 0) return projectNode;
        return shouldKeepLeaf(projectNode) ? projectNode : null;
      })
      .filter(Boolean);

    const orphanTaskNodes = orphanTasks
      .map((t) => {
        const tAgg = compute('task', t.id);
        const subtaskNodes = (subtasksByTask.get(t.id) || [])
          .map((st) => {
            const stAgg = compute('subtask', st.id);
            return {
              type: 'subtask',
              id: st.id,
              name: st.name,
              createdAt: st.createdAt,
              ...stAgg,
            };
          })
          .filter(shouldKeepLeaf);

        const taskNode = {
          type: 'task',
          id: t.id,
          projectId: null,
          name: t.name,
          createdAt: t.createdAt,
          ...tAgg,
          subtasks: subtaskNodes,
        };

        if (subtaskNodes.length > 0) return taskNode;
        return shouldKeepLeaf(taskNode) ? taskNode : null;
      })
      .filter(Boolean);

    return { projects: projectNodes, orphanTasks: orphanTaskNodes };
  }

  async getSummary(range) {
    await this.ready;
    const start = range?.startDate || '0000-01-01';
    const end = range?.endDate || '9999-12-31';
    const sessions = this.all('SELECT * FROM sessions WHERE date >= ? AND date <= ?', [start, end]);

    const activeTargets = new Set();
    let total = 0;

    for (const session of sessions) {
      if (session.endTime == null) {
        activeTargets.add(`${session.targetType}:${session.targetId}`);
        total += (Date.now() - new Date(session.startTime).getTime()) / 1000;
      } else {
        total += Number(session.duration || 0);
      }
    }

    return { total, active: activeTargets.size };
  }
}

module.exports = TickTrackDatabase;

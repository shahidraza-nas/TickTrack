const fs = require('fs');
const path = require('path');

class TickTrackDatabaseJsonLegacy {
  constructor(filepath) {
    this.filepath = filepath;
  }

  exists() {
    return fs.existsSync(this.filepath);
  }

  load() {
    return JSON.parse(fs.readFileSync(this.filepath, 'utf-8'));
  }

  backup() {
    if (!this.exists()) return null;
    const backupPath = `${this.filepath}.bak.${Date.now()}`;
    fs.copyFileSync(this.filepath, backupPath);
    return backupPath;
  }

  delete() {
    if (!this.exists()) return false;
    fs.unlinkSync(this.filepath);
    return true;
  }
}

module.exports = TickTrackDatabaseJsonLegacy;

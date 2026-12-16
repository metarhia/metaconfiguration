'use strict';

const path = require('node:path');
const fsp = require('node:fs/promises');

const { readScript } = require('metavm');

// Matches: <section>.js and <section>.<mode>.js
const FILE_NAME = /^([^.]+)(?:\.([^.]+))?\.js$/;

const selectFiles = (files, names, mode) => {
  const selected = new Map();
  for (const file of files) {
    const match = FILE_NAME.exec(file);
    if (!match) continue;
    const [, section, fileMode] = match;
    if (names.size > 0 && !names.has(section)) continue;
    if (fileMode && fileMode !== mode) continue;
    // File for the current mode overrides the base one
    if (fileMode || !selected.has(section)) selected.set(section, file);
  }
  return selected;
};

class Config {
  constructor(dirPath, options) {
    return Config.create(dirPath, options);
  }

  static async create(dirPath, options = {}) {
    const { names, mode, context } = options;
    const files = await fsp.readdir(dirPath);
    const selected = selectFiles(files, new Set(names || []), mode);
    const loadSection = async ([section, file]) => {
      const filePath = path.join(dirPath, file);
      const { exports } = await readScript(filePath, { context });
      return [section, exports];
    };
    const sections = await Promise.all(Array.from(selected, loadSection));
    return Object.fromEntries(sections);
  }
}

module.exports = { Config };

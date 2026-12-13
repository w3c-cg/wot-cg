#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const DATA_DIR = path.join(__dirname, '..', 'Adopters', 'data');
const MEETUPS_DIR = path.join(__dirname, '..', 'Meetups');

// Data file -> the lists its entries use (an entry needs at least one of them), and whether its
// entries need a 'kind' tag.
const FILES = {
  'industry.yaml': { lists: ['solutions', 'contributions'] },
  'standard-development-organizations.yaml': { lists: ['standards', 'projects'] },
  'open-source.yaml': { lists: ['projects'], kind: true },
  'research.yaml': { lists: ['projects', 'contributions'] },
};
const COMMON_FIELDS = ['name', 'description', 'meetups', 'presentations', 'sources', 'verified'];
// The one-line description shown under the name in the popup.
const MAX_DESCRIPTION = 100;
const KINDS = ['Implementation', 'Tool', 'Built on WoT'];
const HTTP_RE = /^https?:\/\/\S+$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const isText = v => typeof v === 'string' && v.trim() !== '';

// Field checks, each returning an error message or null.
const text = v => (isText(v) ? null : 'must be a non-empty string');
const url = v => (HTTP_RE.test(String(v ?? '')) ? null : `must be an http(s) URL, got: '${v}'`);
const month = v => {
  if (v == null) return 'is missing, use a month like 2026-12';
  return MONTH_RE.test(String(v)) ? null : `must be a month like 2026-12, got: '${v}'`;
};

// Same folder names as Adopters/meetups.js.
function meetupFolder(n) {
  return path.join(MEETUPS_DIR, n === 0 ? '0' : String(n).padStart(2, '0'));
}

// Checks fields (name -> check) of a mapping. Fields marked optional may be left out;
// any field that isn't listed is an error. where names the mapping in messages, e.g. sources[0].
function checkFields(item, fields, optional, where, errors) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    errors.push(`${where || 'entry'} must be a mapping`);
    return;
  }
  for (const [field, check] of Object.entries(fields)) {
    if (!(field in item) && optional.includes(field)) continue;
    const message = check(item[field]);
    if (message) errors.push(where ? `${where}.${field} ${message}` : `'${field}' ${message}`);
  }
  for (const key of Object.keys(item)) {
    if (!(key in fields)) errors.push(where ? `${where} has unknown field '${key}'` : `unknown field '${key}'`);
  }
}

// Checks that entry[field] is a non-empty list of mappings with the given fields.
function checkList(entry, field, fields, optional, errors) {
  const list = entry[field];
  if (!Array.isArray(list) || list.length === 0) {
    errors.push(`'${field}' must be a non-empty list`);
    return;
  }
  list.forEach((item, i) => checkFields(item, fields, optional, `${field}[${i}]`, errors));
}

function validateEntry(entry, { lists, kind }) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return ['must be a mapping'];
  const errors = [];

  for (const key of Object.keys(entry)) {
    if (!COMMON_FIELDS.includes(key) && !lists.includes(key) && !(kind && key === 'kind')) {
      errors.push(`unknown field '${key}'`);
    }
  }

  if (!isText(entry.name)) errors.push("'name' must be a non-empty string");
  if ('description' in entry) {
    if (!isText(entry.description)) errors.push("'description' must be a non-empty string");
    else if (entry.description.length > MAX_DESCRIPTION) {
      errors.push(`'description' must be at most ${MAX_DESCRIPTION} characters, has ${entry.description.length}`);
    }
  }
  // The month someone last checked the entry, shown in the popup.
  const verified = month(entry.verified);
  if (verified) errors.push(`'verified' ${verified}`);
  if (kind && !KINDS.includes(entry.kind)) {
    errors.push(`'kind' must be one of ${KINDS.map(k => `'${k}'`).join(', ')}, got: '${entry.kind}'`);
  }

  const present = lists.filter(f => f in entry);
  if (present.length === 0) errors.push(`needs ${lists.map(f => `'${f}'`).join(' or ')}`);
  for (const field of present) checkList(entry, field, { title: text, description: text, link: url }, ['description', 'link'], errors);

  if ('meetups' in entry) {
    if (!Array.isArray(entry.meetups) || entry.meetups.length === 0) {
      errors.push("'meetups' must be a non-empty list of meetup numbers, e.g. [6, 29]");
    } else {
      for (const n of entry.meetups) {
        if (!Number.isInteger(n) || n < 0) errors.push(`meetup '${n}' must be a whole number`);
        else if (!fs.existsSync(meetupFolder(n))) errors.push(`meetup ${n} has no folder in Meetups/`);
      }
    }
  }

  // Public presentations other than WoT CG meetups, shown together with the meetups.
  if ('presentations' in entry) checkList(entry, 'presentations', { title: text, date: month, link: url }, [], errors);
  if ('sources' in entry) checkList(entry, 'sources', { label: text, link: url }, [], errors);

  return errors;
}

// Returns the list in a data file, or null after printing why it couldn't be read.
function loadList(file) {
  let list;
  try {
    list = yaml.load(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
  } catch (e) {
    console.log(`FAIL  ${file}\n      - ${e.message}`);
    return null;
  }
  if (!Array.isArray(list)) {
    console.log(`FAIL  ${file}\n      - file must contain a list`);
    return null;
  }
  return list;
}

// Validates every item of a list and checks that names are unique (case ignored).
// seen maps the names found so far to the file they are in.
function validateFile(file, list, validate, seen) {
  const errors = [];
  list.forEach((item, i) => {
    const label = isText(item?.name) ? item.name : `entry ${i + 1}`;
    for (const m of validate(item)) errors.push(`${label}: ${m}`);
    if (!isText(item?.name)) return;
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) errors.push(`${label}: duplicate name, already in ${seen.get(key)}`);
    else seen.set(key, file);
  });
  return errors;
}

function report(file, errors, summary) {
  if (errors.length > 0) {
    console.log(`FAIL  ${file}`);
    errors.forEach(m => console.log(`      - ${m}`));
    return false;
  }
  console.log(`OK    ${file} (${summary})`);
  return true;
}

let allValid = true;
let total = 0;
// Adopter names must be unique across all files.
const adopterNames = new Map();

for (const [file, settings] of Object.entries(FILES)) {
  const entries = loadList(file);
  if (!entries) { allValid = false; continue; }
  const errors = validateFile(file, entries, entry => validateEntry(entry, settings), adopterNames);
  total += entries.length;
  if (!report(file, errors, `${entries.length} adopters`)) allValid = false;
}

const bindings = loadList('bindings.yaml');
if (!bindings) {
  allValid = false;
} else {
  const validateBinding = b => {
    const errors = [];
    checkFields(b, { name: text, link: url }, [], '', errors);
    return errors;
  };
  const errors = validateFile('bindings.yaml', bindings, validateBinding, new Map());
  if (!report('bindings.yaml', errors, `${bindings.length} bindings`)) allValid = false;
}

if (!allValid) {
  console.log('\nValidation failed.');
  process.exit(1);
}

console.log(`\nAll ${total} adopters and the bindings are valid.`);

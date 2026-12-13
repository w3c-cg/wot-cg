// Meetup title, date and video link, read from Meetups/<nn>/metadata.yaml on main.

import { load as parseYaml } from './vendor/js-yaml.mjs';

const RAW_URL = 'https://raw.githubusercontent.com/w3c-cg/wot-cg/main/Meetups/';
const FOLDER_URL = 'https://github.com/w3c-cg/wot-cg/tree/main/Meetups/';

// Folders are "0", "01" to "09", then "10" onwards.
function folderName(number) {
  return number === 0 ? '0' : String(number).padStart(2, '0');
}

export function meetupFolderUrl(number) {
  return FOLDER_URL + folderName(number);
}

// One request per meetup.
const cache = new Map();

// Resolves to { title, date, url }, or null if the file can't be loaded.
// The date is turned from DD-MM-YYYY into YYYY-MM-DD, and url is the YouTube recording, if any.
export function loadMeetup(number) {
  if (!cache.has(number)) {
    cache.set(number, fetch(`${RAW_URL}${folderName(number)}/metadata.yaml`)
      .then(res => (res.ok ? res.text() : Promise.reject()))
      .then(text => {
        const data = parseYaml(text);
        const date = String(data.date ?? '').split('-').reverse().join('-');
        return { title: data.title, date, url: data.youtube_url ?? null };
      })
      .catch(() => null));
  }
  return cache.get(number);
}

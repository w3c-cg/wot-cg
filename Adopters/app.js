import { load as parseYaml } from './vendor/js-yaml.mjs';
import { tileLabel, initials } from './labels.js';
import { loadMeetup, meetupFolderUrl } from './meetups.js';

// data-group in index.html -> data file.
const FILES = {
  industry: 'data/industry.yaml',
  sdo: 'data/standard-development-organizations.yaml',
  oss: 'data/open-source.yaml',
  research: 'data/research.yaml',
};
const BINDINGS_FILE = 'data/bindings.yaml';
// Written on deploy (adopters-deploy.yml), missing when running locally.
const LAST_UPDATED_FILE = 'data/last-updated.txt';

const GROUP_LABELS = {
  industry: 'Company',
  sdo: 'Standard development organization',
  oss: 'Open-source project',
  research: 'Research organization',
};
// Lists of titled items, each shown in the popup section with the same name.
const ITEM_LISTS = ['solutions', 'standards', 'projects', 'contributions'];

// ?embed shows the embedded view outside an iframe too, e.g. to preview it.
const isEmbedded = window.parent !== window || new URLSearchParams(location.search).has('embed');
const byId = id => document.getElementById(id);
const popup = byId('detail');
const tooltip = byId('tip');
let tooltipButton = null;

function fromTemplate(id) {
  return byId(id).content.firstElementChild.cloneNode(true);
}

function sectionOf(group) {
  return document.querySelector(`.panel[data-group="${group}"]`);
}

// "2026-11" or "2026-11-07" -> "November 2026", or "Nov 2026" with length 'short'.
// Returns '' if it isn't a date.
function formatMonth(date, length = 'long') {
  const [year, month] = String(date ?? '').trim().split('-').map(Number);
  if (!year || !month) return '';
  return new Date(year, month - 1).toLocaleDateString('en-US', { month: length, year: 'numeric' });
}

async function loadList(file) {
  const res = await fetch(file);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return parseYaml(await res.text()) ?? [];
}

async function loadAdopters(group) {
  const adopters = await loadList(FILES[group]);
  return adopters.sort((a, b) => tileLabel(a.name).localeCompare(tileLabel(b.name), undefined, { sensitivity: 'base' }));
}

async function showLastUpdated() {
  try {
    const res = await fetch(LAST_UPDATED_FILE);
    if (!res.ok) return;
    const date = formatMonth(await res.text());
    if (!date) return;
    byId('updated').textContent = date;
    byId('updated-note').hidden = false;
  } catch {}
}

function createTile(adopter, group) {
  const tile = fromTemplate('tile-template');
  const label = tileLabel(adopter.name);
  tile.title = adopter.name;
  tile.querySelector('.tile-logo').textContent = initials(label);
  tile.querySelector('.tile-name').textContent = label;
  tile.addEventListener('click', () => openPopup(adopter, group));
  return tile;
}

function createBinding(binding) {
  const card = fromTemplate('binding-template');
  card.href = binding.link;
  card.textContent = binding.name;
  return card;
}

function fillSection(group, cards) {
  sectionOf(group).querySelector('.grid').append(...cards);
  sectionOf(group).querySelector('.count').textContent = cards.length;
}

// Collapsing sections. The animation is done in CSS.

function toggleSection(section) {
  const collapsed = section.classList.toggle('is-collapsed');
  section.querySelector('.chev').setAttribute('aria-expanded', String(!collapsed));
  // inert keeps the hidden tiles out of the tab order.
  section.querySelector('.panel-body').inert = collapsed;
  hideTooltip();
}

// ?sections=industry,research shows only those sections (data-group names), e.g. to embed just
// the companies. Without it, or if none of the names match, all sections are shown.
function showOnlyRequestedSections() {
  const requested = new URLSearchParams(location.search).get('sections')?.split(',').map(s => s.trim()) ?? [];
  const panels = [...document.querySelectorAll('.panel')];
  if (!panels.some(p => requested.includes(p.dataset.group))) return;
  for (const p of panels) p.hidden = !requested.includes(p.dataset.group);
  const pair = document.querySelector('.pair');
  pair.hidden = [...pair.children].every(p => p.hidden);
}

function setUpSectionHeaders() {
  for (const header of document.querySelectorAll('.panel-head')) {
    header.addEventListener('click', e => {
      if (e.target.closest('.info, a')) return;
      toggleSection(header.closest('.panel'));
    });
  }
}

// Tooltip for the "?" buttons. All buttons share one element.

function showTooltip(button) {
  tooltipButton = button;
  tooltip.textContent = button.dataset.tip;
  tooltip.hidden = false;

  // Below the button and inside the viewport, or above it if there is no room below.
  const gap = 8;
  const box = button.getBoundingClientRect();
  const maxLeft = window.innerWidth - tooltip.offsetWidth - gap;
  const left = Math.min(Math.max(gap, box.left + box.width / 2 - tooltip.offsetWidth / 2), maxLeft);
  let top = box.bottom + gap;
  if (top + tooltip.offsetHeight > window.innerHeight - gap) {
    top = Math.max(gap, box.top - tooltip.offsetHeight - gap);
  }
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideTooltip() {
  tooltipButton = null;
  tooltip.hidden = true;
}

function setUpTooltips() {
  for (const button of document.querySelectorAll('.info')) {
    button.setAttribute('aria-describedby', 'tip');
    button.addEventListener('mouseenter', () => showTooltip(button));
    button.addEventListener('mouseleave', hideTooltip);
    button.addEventListener('focus', () => showTooltip(button));
    button.addEventListener('blur', hideTooltip);
    // Enter or Space (detail is 0) toggles it, a mouse click always shows it.
    button.addEventListener('click', e => {
      if (e.detail === 0 && tooltipButton === button) hideTooltip();
      else showTooltip(button);
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTooltip(); });
  document.addEventListener('click', e => { if (!e.target.closest('.info')) hideTooltip(); });
  window.addEventListener('scroll', hideTooltip, { passive: true });
  window.addEventListener('resize', hideTooltip);
}

// Popup

// The title links to the product or project page, if there is one.
function createItem(item) {
  const li = fromTemplate('item-template');
  const title = li.querySelector('.item-title');
  title.textContent = item.link ? `${item.title} ↗` : item.title;
  if (item.link) title.href = item.link;
  const desc = li.querySelector('.item-desc');
  desc.textContent = item.description ?? '';
  desc.hidden = !item.description;
  return li;
}

function createSource(source) {
  const li = fromTemplate('source-template');
  const link = li.querySelector('a');
  link.href = source.link;
  link.textContent = `${source.label} ↗`;
  return li;
}

// One row in "Public presentations". The date (YYYY-MM or YYYY-MM-DD) is kept for sorting.
function createPresentation(title, detail, date, link) {
  const li = fromTemplate('presentation-template');
  li.querySelector('.presentation').href = link;
  li.querySelector('.presentation-title').textContent = title;
  li.querySelector('.presentation-detail').textContent = detail ? ` · ${detail}` : '';
  li.querySelector('.presentation-date').textContent = formatMonth(date, 'short');
  li.dataset.date = date ?? '';
  return li;
}

// A WoT CG meetup links to its YouTube recording, or to its GitHub folder if there is none.
// The square next to it always links to the GitHub folder.
function createMeetup(number, meetup) {
  const folder = meetupFolderUrl(number);
  const li = createPresentation(`Meetup ${number}`, meetup?.title, meetup?.date, meetup?.url ?? folder);
  const github = fromTemplate('github-template');
  github.href = folder;
  github.setAttribute('aria-label', `Meetup ${number} on GitHub`);
  li.append(github);
  return li;
}

// Meetups and other presentations, newest first. The meetups are listed by number until their
// metadata has loaded, then the list is rebuilt with their titles and dates.
function fillPresentations(adopter) {
  const numbers = [...(adopter.meetups ?? [])].sort((a, b) => b - a);
  const fill = meetups => {
    const items = [
      ...numbers.map((n, i) => createMeetup(n, meetups[i])),
      ...(adopter.presentations ?? []).map(p => createPresentation(p.title, null, String(p.date), p.link)),
    ];
    fillPopupList('detail-presentations', items.sort((a, b) => b.dataset.date.localeCompare(a.dataset.date)));
  };
  fill([]);
  if (numbers.length === 0) return;
  Promise.all(numbers.map(loadMeetup)).then(meetups => {
    // Skip if the popup has been closed or another one opened in the meantime.
    if (popup.open && byId('detail-name').textContent === adopter.name) fill(meetups);
  });
}

// Empty lists hide their section.
function fillPopupList(id, items) {
  const section = byId(id);
  section.querySelector('ul').replaceChildren(...items);
  section.hidden = items.length === 0;
}

function openPopup(adopter, group) {
  popup.dataset.group = group;
  byId('detail-logo').textContent = initials(tileLabel(adopter.name));
  byId('detail-name').textContent = adopter.name;
  // The one-line description, or the kind of adopter if there is none.
  byId('detail-type').textContent = adopter.description ?? GROUP_LABELS[group];
  byId('detail-tag').textContent = adopter.kind ?? '';
  byId('detail-tag').hidden = !adopter.kind;

  // Research entries only list named research projects there.
  byId('detail-projects').querySelector('h3').textContent = group === 'research' ? 'Research projects' : 'Projects';
  for (const list of ITEM_LISTS) fillPopupList(`detail-${list}`, (adopter[list] ?? []).map(createItem));
  fillPresentations(adopter);
  fillPopupList('detail-sources', (adopter.sources ?? []).map(createSource));
  const verified = formatMonth(adopter.verified);
  byId('detail-verified').textContent = verified && `Last verified ${verified}`;
  byId('detail-verified').hidden = !verified;

  hideTooltip();
  popup.showModal();
  byId('detail-body').scrollTop = 0;
  if (isEmbedded) placePopup();
}

// When embedded, the iframe is as tall as the page, so a centered popup can be off screen.
// IntersectionObserver gives the part of the page that is visible (also cross-origin),
// and the popup is placed in there.
function visibleRect() {
  return new Promise(resolve => {
    const observer = new IntersectionObserver(([entry]) => {
      observer.disconnect();
      resolve(entry.intersectionRect);
    });
    observer.observe(document.documentElement);
  });
}

// When embedded, the dialog covers the whole iframe (see .is-embedded .detail), so the card
// inside it is the part that is moved.
async function placePopup() {
  const gap = 28;
  const card = popup.querySelector('.detail-card');
  const visible = await visibleRect();
  card.style.maxHeight = `${Math.min(760, Math.max(240, visible.height - 2 * gap))}px`;
  const top = Math.max(visible.top + gap, visible.top + (visible.height - card.offsetHeight) / 2);
  card.style.marginTop = `${top}px`;
}

function setUpPopup() {
  byId('detail-close').addEventListener('click', () => popup.close());
  // A click on the backdrop has the dialog itself as target.
  popup.addEventListener('click', e => { if (e.target === popup) popup.close(); });
}

// Lets the parent page resize the iframe, see the README.
// .wrap is measured because the document is never shorter than the iframe.
function postHeight() {
  const height = Math.ceil(document.querySelector('.wrap').getBoundingClientRect().height);
  window.parent.postMessage({ type: 'wot-adopters:height', height }, '*');
}

async function start() {
  showLastUpdated();
  if (isEmbedded) document.documentElement.classList.add('is-embedded');

  const groups = Object.keys(FILES);
  let bindings, adopters;
  try {
    [bindings, ...adopters] = await Promise.all([loadList(BINDINGS_FILE), ...groups.map(loadAdopters)]);
  } catch {
    byId('load-msg').textContent =
      'Could not load the adopter data. If you opened index.html directly, serve the folder with a local web server instead.';
    return;
  }

  groups.forEach((group, i) => fillSection(group, adopters[i].map(a => createTile(a, group))));
  fillSection('bindings', bindings.map(createBinding));
  showOnlyRequestedSections();

  setUpSectionHeaders();
  setUpTooltips();
  setUpPopup();

  byId('load-msg').hidden = true;
  byId('sections').hidden = false;

  if (isEmbedded) new ResizeObserver(postHeight).observe(document.querySelector('.wrap'));
}

start();

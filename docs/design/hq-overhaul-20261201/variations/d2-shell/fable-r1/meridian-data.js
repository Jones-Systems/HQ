/* Meridian mockup data: icons, synthetic fixtures and navigation trees. Fictional content only. */
'use strict';

const ICON = {
  design: '<path d="M8 3v18M16 3v18M3 8h18M3 16h18"/>',
  social: '<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
  work: '<rect x="4" y="4" width="4.5" height="13" rx="1.2"/><rect x="9.75" y="4" width="4.5" height="16" rx="1.2"/><rect x="15.5" y="4" width="4.5" height="9" rx="1.2"/>',
  wiki: '<path d="M12 6.5C10 5 7.5 4.5 4 4.5V18c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V4.5c-3.5 0-6 .5-8 2zM12 6.5V20"/>',
  settings: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9 4.5v15"/>',
  inspector: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M15 4.5v15"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  forward: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  chevR: '<path d="m9 6 6 6-6 6"/>',
  chevL: '<path d="m15 6-6 6 6 6"/>',
  chevLL: '<path d="m12 6-6 6 6 6M18 6l-6 6 6 6"/>',
  select: '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16v4"/>',
  sources: '<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5V12c0 1.7 3.1 3 7 3s7-1.3 7-3V6.5M5 12v5.5c0 1.7 3.1 3 7 3s7-1.3 7-3V12"/>',
  home: '<path d="M4 11 12 4.5 20 11v8.5h-5.5V14h-5v5.5H4z"/>',
  folder: '<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 17 4.5-4 3.5 3 3-2.5 5 4"/>',
  flow: '<rect x="3.5" y="4" width="6" height="5" rx="1.2"/><rect x="14.5" y="15" width="6" height="5" rx="1.2"/><path d="M6.5 9v4.5a2 2 0 0 0 2 2h6"/>',
  component: '<path d="M12 3.5 15.5 7 12 10.5 8.5 7zM7 8.5l3.5 3.5L7 15.5 3.5 12zM17 8.5l3.5 3.5-3.5 3.5-3.5-3.5zM12 13.5l3.5 3.5-3.5 3.5L8.5 17z"/>',
  compare: '<rect x="3.5" y="5" width="7" height="14" rx="1.5"/><rect x="13.5" y="5" width="7" height="14" rx="1.5"/>',
  note: '<path d="M5 5.5h14A1.5 1.5 0 0 1 20.5 7v8a1.5 1.5 0 0 1-1.5 1.5h-6l-4 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/>',
  heart: '<path d="M12 19.5s-7-4.2-7-9.5a4 4 0 0 1 7-2.5 4 4 0 0 1 7 2.5c0 5.3-7 9.5-7 9.5z"/>',
  inbox: '<path d="M4 13.5 6.5 5.5h11l2.5 8v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13.5h4.5a3.5 3.5 0 0 0 7 0H20"/>',
  play: '<circle cx="12" cy="12" r="8.5"/><path d="m10.5 8.5 5 3.5-5 3.5z"/>',
  flask: '<path d="M9.5 3.5h5M10.5 3.5v6L5 18.5a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2l-5.5-9v-6M7.5 15h9"/>',
  library: '<rect x="4" y="4.5" width="3.5" height="15" rx=".8"/><rect x="9.5" y="4.5" width="3.5" height="15" rx=".8"/><path d="m15.3 6.2 3-.8 3.2 13.4-3 .8z"/>',
  calendar: '<rect x="3.5" y="5.5" width="17" height="14.5" rx="2"/><path d="M3.5 10h17M8 3.5v4M16 3.5v4"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4.5v4h4M12 8v4.5l3 1.8"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  timeline: '<path d="M4 6.5h9M8 12h12M4 17.5h7"/>',
  review: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.5 2.5 4.5-5"/>',
  archive: '<rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9v9.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  week: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M8 5.5v13M12.2 5.5v13M16.4 5.5v13"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  server: '<rect x="4" y="4.5" width="16" height="6" rx="1.5"/><rect x="4" y="13.5" width="16" height="6" rx="1.5"/><path d="M7.5 7.5h.01M7.5 16.5h.01"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/>',
  download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4.5V9H15"/>',
  alert: '<path d="M12 4.5 21 19.5H3zM12 10v4.5M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
  undo: '<path d="M8 6 4 10l4 4M4 10h10a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m16 6 4 4-4 4M20 10H10a5 5 0 0 0 0 10h3"/>',
  zoomIn: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3M8.5 11h5M11 8.5v5"/>',
  zoomOut: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3M8.5 11h5"/>',
  fit: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  filter: '<path d="M4 6.5h16M7 12h10M10 17.5h4"/>',
  page: '<path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM14 3.5V8h4.5"/>',
  card: '<rect x="4" y="5.5" width="16" height="13" rx="2"/><path d="M7.5 10h9M7.5 14h5"/>',
  pen: '<path d="m4 20 1-4.5L16.5 4 20 7.5 8.5 19z"/>',
  bolt: '<path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12z"/>',
  keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17.5 10.5h.01M8 14h8"/>',
  flag: '<path d="M5.5 20.5v-16M5.5 5.5h11l-2 4 2 4h-11"/>',
  enter: '<path d="M19 6v6a2 2 0 0 1-2 2H6M9.5 10.5 6 14l3.5 3.5"/>',
  tag: '<path d="M4 5h7l9 9-7 7-9-9zM8 9h.01"/>',
  message: '<path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 3.5z"/>',
};

const DOMAINS = [
  { id: 'design', label: 'Design', icon: 'design', tone: 'success', status: 'On this device', summary: 'Autumn launch · 5 items', blurb: 'Projects, references and live design work' },
  { id: 'social', label: 'Social', icon: 'social', tone: 'info', status: 'Sample data', summary: '2 runs need attention', blurb: 'Draft, plan and publish posts' },
  { id: 'work', label: 'Work', icon: 'work', tone: 'info', status: 'Sample data', summary: '14 cards · 1 overdue', blurb: 'Planning board and calendar' },
  { id: 'wiki', label: 'Wiki', icon: 'wiki', tone: 'busy', status: 'Indexing', summary: '13 pages · 2 repositories', blurb: 'Your local knowledge base' },
];
const ORDER = ['design', 'social', 'work', 'wiki', 'settings'];
const DEFAULT_SECTION = { design: 'canvas', social: 'overview', work: 'board', wiki: 'home' };

/* Navigator trees. Design's five areas are its five groups, straight from the registry's nav ids. */
const NAV = {
  design: {
    title: 'Design',
    scope: { label: 'Project', name: 'Autumn launch', avatar: 'AL' },
    groups: [
      { label: 'Projects', key: 'Alt 1', items: [
        { id: 'projects', label: 'Projects', icon: 'folder', count: 3 },
        { id: 'discovery', label: 'Discovery', icon: 'compass' } ] },
      { label: 'Resources', key: 'Alt 2', items: [
        { id: 'references', label: 'References', icon: 'image', count: 12 },
        { id: 'flows', label: 'Flows', icon: 'flow', count: 4 },
        { id: 'components', label: 'Components', icon: 'component' } ] },
      { label: 'Review', key: 'Alt 3', items: [
        { id: 'canvas', label: 'Canvas', icon: 'design' },
        { id: 'compare', label: 'Compare', icon: 'compare' },
        { id: 'annotations', label: 'Annotations', icon: 'note', count: 5 },
        { id: 'taste', label: 'Taste', icon: 'heart' } ] },
      { label: 'Requests', key: 'Alt 4', items: [
        { id: 'requests', label: 'Requests', icon: 'message', count: 2 },
        { id: 'imports', label: 'Imports', icon: 'inbox' } ] },
      { label: 'Runs', key: 'Alt 5', items: [
        { id: 'runs', label: 'Runs', icon: 'play' } ] },
    ],
    foot: { tone: 'success', text: 'Saved on this device', link: 'About data' },
  },
  social: {
    title: 'Social',
    scope: { label: 'Brand', name: 'All brands', avatar: null },
    groups: [
      { label: '', items: [
        { id: 'overview', label: 'Overview', icon: 'home' },
        { id: 'sources', label: 'Sources', icon: 'sources' },
        { id: 'workbenches', label: 'Workbenches', icon: 'flask' },
        { id: 'library', label: 'Library', icon: 'library', count: 8 },
        { id: 'calendar', label: 'Calendar', icon: 'calendar' },
        { id: 'runs', label: 'Run history', icon: 'history', count: 2, countTone: 'warning' } ] },
      { label: 'Later', items: [
        { id: 'channels', label: 'Channels & accounts', icon: 'link', tag: 'Later' } ] },
    ],
    foot: { tone: 'info', text: 'Sample data · not set up', link: 'Set up' },
  },
  work: {
    title: 'Work',
    groups: [
      { label: 'Views', items: [
        { id: 'glance', label: 'Glance', icon: 'clock', key: '1' },
        { id: 'list', label: 'List', icon: 'list', key: '3' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar', key: '4' },
        { id: 'timeline', label: 'Timeline', icon: 'timeline', key: '5' },
        { id: 'review', label: 'Review', icon: 'review', key: '6', count: 10 },
        { id: 'archive', label: 'Archive', icon: 'archive' } ] },
      { label: 'Boards', items: [
        { id: 'board', label: 'Status board', icon: 'work', key: '2', count: 2 },
        { id: 'by-date', label: 'By date', icon: 'list' },
        { id: 'week', label: 'Plan week', icon: 'week' } ] },
      { label: 'Planner', items: [
        { id: 'planner', label: 'Planner settings', icon: 'settings' } ] },
    ],
    foot: { tone: 'info', text: 'Sample data · not set up', link: 'Set up' },
  },
  wiki: {
    title: 'Wiki',
    field: 'Search the Wiki',
    groups: [
      { label: '', items: [{ id: 'home', label: 'Home', icon: 'home' }] },
      { label: 'Repositories', items: [
        { id: 'field-notes', label: 'Field Notes', icon: 'wiki', count: 9, pip: 'success' },
        { id: 'shop-handbook', label: 'Shop Handbook', icon: 'wiki', count: 4, pip: 'busy' } ] },
      { label: 'Recent pages', items: [
        { id: 'p1', label: 'Market stall checklist', icon: 'page' },
        { id: 'p2', label: 'Seasonal planting calendar', icon: 'page' },
        { id: 'p3', label: 'Tea storage and shelf life', icon: 'page' } ] },
    ],
    foot: { tone: 'busy', text: 'Indexing 9 of 13 pages' },
  },
  settings: {
    title: 'Settings',
    groups: [
      { label: 'Data sources', items: [
        { id: 'overview', label: 'Overview', icon: 'grid' },
        { id: 'services', label: 'Social & Work', icon: 'server', pip: 'info' },
        { id: 'wiki', label: 'Local Wiki', icon: 'wiki', pip: 'busy' },
        { id: 'projects', label: 'Projects & Jones', icon: 'folder', pip: 'neutral' } ] },
      { label: 'App', items: [
        { id: 'appearance', label: 'Appearance', icon: 'contrast' },
        { id: 'updates', label: 'Updates', icon: 'download', tag: '0.15.0' } ] },
    ],
  },
};

/* Design's tab row (the head of the Design sheet) holds the views of the current section, never navigation.
   These modes exist today but are reachable only through the palette (baseline summary, issue 20). */
const VIEWS = {
  'design:compare': [['strip', 'Strip'], ['before-after', 'Before / after'], ['swipe', 'Swipe stage'], ['matrix', 'Matrix']],
  'design:flows': [['player', 'Player'], ['storyboards', 'Storyboards'], ['outline', 'Outline']],
  'design:components': [['tokens', 'Tokens'], ['motion', 'Motion']],
  'design:references': [['grid', 'Grid'], ['list', 'List']],
};

/* What a domain shows when its service cannot be reached. Words first; the pip is the same shape everywhere. */
const OFFLINE = { tone: 'danger', status: 'Can’t reach Work', summary: 'Last loaded 10:42 AM', foot: 'Offline · loaded 10:42 AM', link: 'Retry' };

const PROJECTS = [
  { id: 'autumn', name: 'Autumn launch', avatar: 'AL', meta: '5 items · edited 2 min ago' },
  { id: 'fair', name: 'Winter fair signage', avatar: 'WF', meta: '3 items · edited Nov 27' },
  { id: 'refresh', name: 'Larkspur site refresh', avatar: 'LS', meta: '11 items · edited Nov 20' },
];

/* The shortcut sheet (opened with ? or from the bar) lists what is bound today, plus the two proposed here. */
const SHORTCUTS = [
  ['Search HQ or run a command', ['mod', 'K']], ['Design, Social, Work, Wiki', ['mod', '1–4']], ['Settings', ['mod', ',']],
  ['Back', ['Alt', '←']], ['Show or hide the navigator', ['mod', '\\']], ['Show or hide the inspector', ['mod', '⇧', '\\']],
  ['Move between rail, navigator, page and inspector', ['F6']], ['Design areas', ['Alt', '1–5']], ['This list', ['?']],
];

const SETUP_STEPS = [
  { id: 'look', title: 'Look around the sample data', sub: 'Fictional examples, this session only' },
  { id: 'work', title: 'Connect Work (Planner)', sub: 'Work shows sample data until you add the Planner address.', act: 'Connect Work…' },
  { id: 'social', title: 'Connect Social', sub: 'Sample data until then', act: 'Connect Social…' },
  { id: 'wiki', title: 'Add a Wiki repository', sub: 'Indexing…' },
  { id: 'palette', title: 'Jump anywhere with the bar', sub: 'Search and go to anything', act: 'Try it' },
];

/* Things the bar can find. Titles are fictional; kinds match describeReference() in navigation/search.ts. */
const ENTITIES = [
  { domain: 'design', kind: 'project', icon: 'folder', title: 'Autumn launch', detail: 'Design project' },
  { domain: 'design', kind: 'version', icon: 'image', title: 'Home · v3', detail: 'Design version · Autumn launch' },
  { domain: 'design', kind: 'reference', icon: 'image', title: 'Calico pattern board', detail: 'Design reference' },
  { domain: 'social', kind: 'draft', icon: 'pen', title: 'Steeping times thread', detail: 'Social draft · Larkspur Tea Co.' },
  { domain: 'social', kind: 'draft', icon: 'pen', title: 'Local calendar roundup', detail: 'Social draft · Atlas Weekend Market' },
  { domain: 'social', kind: 'brand', icon: 'tag', title: 'Larkspur Tea Co.', detail: 'Social brand' },
  { domain: 'social', kind: 'brand', icon: 'tag', title: 'Atlas Weekend Market', detail: 'Social brand' },
  { domain: 'work', kind: 'item', icon: 'card', title: 'Calendar cleanup for the spring market', detail: 'Work card · Considering' },
  { domain: 'work', kind: 'item', icon: 'card', title: 'Sing at the winter fair', detail: 'Work card · Next' },
  { domain: 'work', kind: 'item', icon: 'card', title: 'Order tea tins for the stall', detail: 'Work card · Inbox' },
  { domain: 'wiki', kind: 'page', icon: 'page', title: 'Seasonal planting calendar', detail: 'Wiki page · Field Notes' },
  { domain: 'wiki', kind: 'page', icon: 'page', title: 'Market stall checklist', detail: 'Wiki page · Field Notes' },
  { domain: 'wiki', kind: 'page', icon: 'page', title: 'Tea storage and shelf life', detail: 'Wiki page · Shop Handbook' },
];

/* Dark palettes, copied from packages/hq-ui/src/palettes.ts (PALETTE_PRESETS). The page applies them through
   tokens/palettes.css and the data-palette attribute; these copies only feed labels and that generated file. */
const PRESETS = {
  slate: { name: 'Slate', description: 'Neutral grey-blue with a cornflower action', colors: { canvas: '#2C3038', nav: '#30353E', surface: '#363C46', raised: '#414854', accent: '#86B6FF', onAccent: '#0D1D36', control: '#454D5A', controlBorder: '#8D97A6', selected: '#3D4C64', selectedText: '#FFFFFF', text: '#F3F5F8', muted: '#C9D0DA', accentText: '#A6C9FF', sunken: '#282C33', border: '#4E5664', controlHover: '#505968', controlPressed: '#5A6474', controlBorderHover: '#A3ACBA', disabledFill: '#3A404A', disabled: '#7F8794', subtle: '#B3BBC7', accentHover: '#A3C7FF', accentPressed: '#6FA3F2', focus: '#A6C9FF', success: '#7CD9A8', warning: '#F2C063', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' } },
  graphite: { name: 'Warm Graphite', description: 'Warm brown-grey with an apricot action', colors: { canvas: '#33302D', nav: '#383431', surface: '#3E3A36', raised: '#4A4540', accent: '#F2A27C', onAccent: '#2E1408', control: '#4E4843', controlBorder: '#9C9389', selected: '#614A3D', selectedText: '#FFF6EC', text: '#F7F2EC', muted: '#D6CCC1', accentText: '#F5B494', sunken: '#2E2B28', border: '#59524B', controlHover: '#5A534D', controlPressed: '#665E57', controlBorderHover: '#B3AA9F', disabledFill: '#433F3B', disabled: '#8A8075', subtle: '#C3B8AC', accentHover: '#F6B697', accentPressed: '#E48D65', focus: '#F5B494', success: '#9AD6A0', warning: '#EBCB6B', danger: '#FF9A8E', dangerFill: '#C43C2C', info: '#8DBBFF' } },
  harbor: { name: 'Harbor', description: 'Cool blue-grey with a teal action', colors: { canvas: '#273241', nav: '#2B3747', surface: '#313E4F', raised: '#3A495C', accent: '#5ED3C6', onAccent: '#062B27', control: '#3E4E63', controlBorder: '#8396AE', selected: '#2F5458', selectedText: '#F2FFFD', text: '#EEF4FB', muted: '#C4D2E2', accentText: '#73DDD1', sunken: '#232D3A', border: '#495A70', controlHover: '#485A71', controlPressed: '#53667F', controlBorderHover: '#9AACC2', disabledFill: '#344253', disabled: '#75859D', subtle: '#ABBBCE', accentHover: '#7FE0D5', accentPressed: '#47BFB2', focus: '#73DDD1', success: '#8FE0B0', warning: '#F0C46A', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' } },
  sage: { name: 'Sage', description: 'Lighter olive-grey with a pale lime action', colors: { canvas: '#363C35', nav: '#3B4139', surface: '#41483F', raised: '#4B5348', accent: '#BFDB86', onAccent: '#1F2A0B', control: '#4F584C', controlBorder: '#9AA593', selected: '#515E3B', selectedText: '#FAFFF0', text: '#F3F6EE', muted: '#D1D9C8', accentText: '#C8E295', sunken: '#30352F', border: '#5A6356', controlHover: '#5A6456', controlPressed: '#667162', controlBorderHover: '#B0BAA8', disabledFill: '#454C43', disabled: '#858F7D', subtle: '#BEC8B3', accentHover: '#D0E8A0', accentPressed: '#AACB6D', focus: '#C8E295', success: '#A8DDB0', warning: '#F2C46B', danger: '#FFB1A8', dangerFill: '#C43C2C', info: '#A0C7FF' } },
};
const PALETTE_IDS = ['slate', 'graphite', 'harbor', 'sage'];

function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; }
/* Same mapping as paletteTokens() in palettes.ts. */
function paletteTokens(c) {
  return {
    '--hq-canvas': c.canvas, '--hq-nav': c.nav, '--hq-surface': c.surface, '--hq-surface-raised': c.raised, '--hq-surface-overlay': c.raised,
    '--hq-surface-sunken': c.sunken, '--hq-surface-hover': hexA(c.text, 0.07), '--hq-surface-pressed': hexA(c.text, 0.12), '--hq-surface-selected': c.selected,
    '--hq-border': c.border, '--hq-border-strong': c.border, '--hq-border-control': c.controlBorder, '--hq-border-control-hover': c.controlBorderHover,
    '--hq-control': c.control, '--hq-control-hover': c.controlHover, '--hq-control-pressed': c.controlPressed, '--hq-control-disabled': c.disabledFill,
    '--hq-text': c.text, '--hq-text-muted': c.muted, '--hq-text-subtle': c.subtle, '--hq-text-disabled': c.disabled, '--hq-text-selected': c.selectedText,
    '--hq-accent': c.accent, '--hq-accent-hover': c.accentHover, '--hq-accent-pressed': c.accentPressed, '--hq-accent-edge': hexA(c.accent, 0),
    '--hq-on-accent': c.onAccent, '--hq-accent-text': c.accentText, '--hq-accent-strong': c.accent, '--hq-accent-soft': hexA(c.accent, 0.14), '--hq-focus': c.focus,
    '--hq-selection': hexA(c.accent, 0.3), '--hq-success': c.success, '--hq-success-soft': hexA(c.success, 0.14), '--hq-warning': c.warning,
    '--hq-warning-soft': hexA(c.warning, 0.14), '--hq-danger': c.danger, '--hq-danger-soft': hexA(c.danger, 0.14), '--hq-danger-fill': c.dangerFill,
    '--hq-on-danger': '#FFFFFF', '--hq-info': c.info, '--hq-info-soft': hexA(c.info, 0.14), '--hq-skeleton': hexA(c.text, 0.07),
    '--hq-skeleton-sheen': hexA(c.text, 0.12), '--hq-scrim': 'rgba(0, 0, 0, 0.5)',
  };
}

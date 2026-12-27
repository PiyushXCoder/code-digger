// Every kind a diagram may use. Shared by the page (drawing, legend) and by `digger check`.
const c = (fill, line) => ({ fill, line });
const green = c('#d5e8d4', '#5f8f45'), blue = c('#dae8fc', '#4f74ad'), red = c('#f8cecc', '#b85450');
const yellow = c('#fff2cc', '#b8962e'), purple = c('#e1d5e7', '#8a63a0'), grey = c('#f3f3f3', '#777777');
const orange = c('#ffe6cc', '#c77f1a'), teal = c('#d4ecec', '#4a8c8c'), white = c('#ffffff', '#777777');

// shape: box | person | cylinder | class | start | end | round | boundary
// needsSource: false for things that have no line of code behind them
export const NODE_KINDS = {
  person:    { name: 'Person', shape: 'person', ...green, needsSource: false },
  system:    { name: 'Our system', shape: 'box', ...blue, opens: 'c4-context' },
  external:  { name: 'External system', shape: 'box', ...red },
  container: { name: 'Container (runs separately)', shape: 'box', ...blue, opens: 'c4-container' },
  component: { name: 'Component', shape: 'box', ...yellow, opens: 'c4-component' },
  database:  { name: 'Database', shape: 'cylinder', ...teal },
  queue:     { name: 'Queue or topic', shape: 'box', ...purple },
  boundary:  { name: 'Boundary', shape: 'boundary', ...c('none', '#777777'), needsSource: false },
  class:     { name: 'Class or struct', shape: 'class', ...yellow },
  interface: { name: 'Interface or trait', shape: 'class', ...purple },
  function:  { name: 'Function', shape: 'class', ...grey },
  cluster:   { name: 'Cluster or host', shape: 'boundary', ...c('none', '#4f74ad') },
  network:   { name: 'Network', shape: 'boundary', ...c('none', '#5f8f45') },
  pod:       { name: 'Pod or process', shape: 'box', ...blue },
  proxy:     { name: 'Proxy or load balancer', shape: 'box', ...orange },
  volume:    { name: 'Volume', shape: 'cylinder', ...teal },
  egress:    { name: 'Egress', shape: 'box', ...red },
  state:     { name: 'State', shape: 'round', ...blue },
  start:     { name: 'Start', shape: 'start', ...c('#333333', '#333333'), needsSource: false },
  end:       { name: 'End', shape: 'end', ...c('#333333', '#333333'), needsSource: false },
  process:   { name: 'Process', shape: 'round', ...yellow },
  store:     { name: 'Data store', shape: 'cylinder', ...teal },
};
export const FIELD_KINDS = {
  header:   { name: 'Header', ...blue },
  length:   { name: 'Length or count', ...yellow },
  pointer:  { name: 'Pointer or offset', ...purple },
  flags:    { name: 'Flags', ...orange },
  checksum: { name: 'Checksum', ...red },
  data:     { name: 'Data', ...green },
  reserved: { name: 'Reserved, padding or free', ...grey },
};
export const BLOCK_KINDS = {
  retry:   { name: 'Retry or loop', ...c('#fffaf0', '#c77f1a') },
  alt:     { name: 'One of these happens', ...c('#f6f9fe', '#4f74ad') },
  failure: { name: 'Failure path', ...c('#fdf3f2', '#b85450') },
};
export const STATUSES = { new: 'New', changed: 'Changed', removed: 'Removed' };
export const isBoundary = (k) => NODE_KINDS[k]?.shape === 'boundary';

const c4 = ['person', 'system', 'external', 'container', 'component', 'database', 'queue', 'boundary'];
export const TYPES = {
  'c4-context':   { name: 'C4 system context', renderer: 'graph', kinds: c4 },
  'c4-container': { name: 'C4 containers', renderer: 'graph', kinds: c4 },
  'c4-component': { name: 'C4 components', renderer: 'graph', kinds: c4 },
  'c4-code':      { name: 'C4 code', renderer: 'graph', kinds: ['class', 'interface', 'function', 'database', 'external', 'component', 'boundary'] },
  deployment:     { name: 'Deployment', renderer: 'graph', kinds: ['cluster', 'network', 'pod', 'proxy', 'volume', 'egress', 'database', 'queue', 'external', 'person'] },
  state:          { name: 'State machine', renderer: 'graph', kinds: ['start', 'state', 'end', 'boundary'] },
  dataflow:       { name: 'Dataflow', renderer: 'graph', kinds: ['process', 'store', 'external', 'person', 'queue', 'boundary'] },
  sequence:       { name: 'Sequence', renderer: 'sequence', kinds: ['person', 'system', 'external', 'container', 'component', 'database', 'queue'] },
  layout:         { name: 'Layout', renderer: 'layout', kinds: Object.keys(FIELD_KINDS) },
};

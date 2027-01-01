import { find } from './panels.js';
onmessage = ({ data: { id, data, W, H } }) => postMessage({ id, list: find(data, W, H) });

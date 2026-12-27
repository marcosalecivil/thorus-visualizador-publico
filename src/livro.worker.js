import { atendente } from './livro.js';
const atende = atendente(); self.onmessage = ({ data }) => postMessage(atende(data)); postMessage({ oi: true });

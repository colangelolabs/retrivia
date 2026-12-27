import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { listenForInstall } from './lib/phone';
import './styles.css';
import './views/game.css';

listenForInstall();
const crowd = /^#(bots|bench)-?([A-Z0-9]*)-?(\d*)$/.exec(window.location.hash);
if (crowd) void import('./trialCrowd').then((c) => (crowd[1] === 'bots' ? c.joinBots(crowd[2], Number(crowd[3])) : c.bench(Number(crowd[2]) || 12)));
else createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

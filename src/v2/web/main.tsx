import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { Boundary } from './boundary.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <Boundary>
    <App />
  </Boundary>
);

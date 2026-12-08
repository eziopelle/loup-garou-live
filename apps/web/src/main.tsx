import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Home } from './pages/Home';
import { Join } from './pages/Join';
import { Mj } from './pages/Mj';
import { Plan } from './pages/Plan';
import { Play } from './pages/Play';
import { Spectators } from './pages/Spectators';
import './fonts';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/join" element={<Join />} />
        <Route path="/join/:code" element={<Join />} />
        <Route path="/play/:code" element={<Play />} />
        <Route path="/mj/:code" element={<Mj />} />
        <Route path="/plan/:code" element={<Plan />} />
        <Route path="/spectateurs/:code" element={<Spectators />} />
        <Route path="/tv/:code" element={<Spectators />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

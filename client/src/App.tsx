import React, { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { AuthModal } from './components/AuthModal';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { LobbyPage } from './pages/LobbyPage';
import { MeetingRoomPage } from './pages/MeetingRoomPage';

export const App: React.FC = () => {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'guest'>('login');

  const openAuth = (mode: 'login' | 'signup' | 'guest' = 'login') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage onOpenAuth={openAuth} />} />
            <Route path="/dashboard" element={<DashboardPage onOpenAuth={openAuth} />} />
            <Route path="/lobby/:code" element={<LobbyPage />} />
            <Route path="/room/:code" element={<MeetingRoomPage />} />
            <Route path="*" element={<LandingPage onOpenAuth={openAuth} />} />
          </Routes>
          <AuthModal
            isOpen={authModalOpen}
            initialMode={authMode}
            onClose={() => setAuthModalOpen(false)}
          />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;

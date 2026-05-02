import React from 'react';
import { Routes, Route } from 'react-router-dom';
import EngineTuner from './components/admin/EngineTuner';
import { Home } from './pages/Home';
import { Auth } from './pages/Auth';
import { Dashboard } from './pages/Dashboard';
import { Overview } from './components/dashboard/Overview';
import { Explore } from './components/dashboard/Explore';
import { Analytics } from './components/dashboard/Analytics';
import { Roadmap } from './components/dashboard/Roadmap';
import { Profile } from './components/dashboard/Profile';
import { CreateRoadmap } from './components/dashboard/CreateRoadmap';

import { ToastProvider } from './context/ToastContext';

function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/auth" element={<Auth />} />
        
        <Route path="/dashboard" element={<Dashboard />}>
          <Route index element={<Overview />} />
          <Route path="explore" element={<Explore />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="roadmap" element={<Roadmap />} />
          <Route path="profile" element={<Profile />} />
          <Route path="create" element={<CreateRoadmap />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}

export default App;

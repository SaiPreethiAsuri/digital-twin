import React from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from '../components/Header';
import EngineTuner from '../components/admin/EngineTuner';
import './Dashboard.css';

export const Dashboard: React.FC = () => {
  return (
    <div className="dashboard-layout">
      <Header />
      <main className="dashboard-content">
        <Outlet />
      </main>
      <EngineTuner />
    </div>
  );
};


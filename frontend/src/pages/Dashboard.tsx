import { Outlet, useLocation } from 'react-router-dom';
import { Header } from '../components/Header';
import EngineTuner from '../components/admin/EngineTuner';
import './Dashboard.css';

export const Dashboard: React.FC = () => {
  const location = useLocation();
  const isRoadmapPage = location.pathname === '/dashboard/roadmap';

  return (
    <div className="dashboard-layout">
      <Header />
      <main className="dashboard-content">
        <Outlet />
      </main>
      {isRoadmapPage && <EngineTuner />}
    </div>
  );
};


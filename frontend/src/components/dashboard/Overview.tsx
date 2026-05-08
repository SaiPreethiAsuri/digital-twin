import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './Overview.css';

export const Overview: React.FC = () => {
  const navigate = useNavigate();
  const [roadmaps, setRoadmaps] = useState<any[]>([]); // Using empty array for new users
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkRoadmaps = async () => {
      const userId = localStorage.getItem('userId');
      if (!userId) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`http://localhost:5000/api/roadmap/user/enrolled?userId=${userId}`);
        const data = await response.json();
        
        if (response.ok && Array.isArray(data)) {
          setRoadmaps(data);
        } else {
          setRoadmaps([]);
        }
      } catch (err) {
        console.error('Failed to check roadmaps:', err);
      } finally {
        setLoading(false);
      }
    };

    checkRoadmaps();
  }, []);

  const openRoadmapDetail = (id: string) => {
    navigate(`/dashboard/roadmap?id=${id}`);
  };

  const openCreateRoadmap = () => {
    navigate('/dashboard/create');
  };

  const userId = localStorage.getItem('userId');
  const userName = localStorage.getItem('userName') || 'Alex';

  if (loading) {
    return (
      <div className="analytics-loading">
        <span className="material-symbols-outlined rotating">progress_activity</span>
        <p>Architecting your overview...</p>
      </div>
    );
  }

  const handleUnenroll = async (rmId: string) => {
    if (!userId) return;
    if (!window.confirm("Are you sure you want to remove this roadmap? Your progress will be lost.")) return;

    try {
      const response = await fetch('http://localhost:5000/api/roadmap/unenroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, roadmapId: rmId }),
      });

      if (response.ok) {
        // Refresh the list
        const res = await fetch(`http://localhost:5000/api/roadmap/user/enrolled?userId=${userId}`);
        const data = await res.json();
        setRoadmaps(data);
      }
    } catch (err) {
      console.error("Unenroll failed:", err);
    }
  };

  const handleResumeLastSession = async () => {
    if (!userId) return;

    try {
      const response = await fetch(`http://localhost:5000/api/user/resume?userId=${userId}`);
      const data = await response.json();

      if (response.ok && data.roadmapId) {
        // Build navigation path with state to highlight the correct topic
        navigate(`/dashboard/roadmap?id=${data.roadmapId}`, {
            state: { 
                autoOpenTopic: data.topicId,
                autoOpenStep: data.stepId 
            }
        });
      } else {
          // If no specific session found, just go to the first roadmap
          if (roadmaps.length > 0) {
              navigate(`/dashboard/roadmap?id=${roadmaps[0].roadmapId}`);
          }
      }
    } catch (err) {
      console.error("Resume failed:", err);
    }
  };

  return (
    <div className="dashboard-overview">
      <header className="overview-header">
        <div className="overview-header-content">
          <div>
            <h1 className="overview-title">Welcome back, {userName}.</h1>
            <p className="overview-subtitle">Your journey is unique , and every step brings you closer to your goals. Lets keep the momentum going</p>
          </div>
          <div className="overview-tabs-wrapper">
            <button className="overview-tab-btn">Created Roadmaps ({roadmaps.length})</button>
            <button className="overview-tab-btn" onClick={openCreateRoadmap}>Create New Roadmap</button>
          </div>
        </div>
      </header>

      <section className="overview-grid">
        {/* Left Column */}
        <div className="overview-left-col">
          <div className="quick-actions-card bg-lowest">
            <h3 className="quick-actions-title">
              <span className="material-symbols-outlined text-secondary">auto_awesome</span>
              Quick Actions
            </h3>
            <div className="quick-actions-list">
              <button 
                className={`quick-action-btn card-glass ${roadmaps.length > 0 ? 'hoverable' : 'disabled-action'}`}
                disabled={roadmaps.length === 0}
                onClick={handleResumeLastSession}
              >
                <span className="fw-medium">Resume Last Session</span>
                <span className="material-symbols-outlined text-primary action-icon">arrow_forward</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="overview-right-col">
           <div className="roadmaps-grid">
             {roadmaps.length === 0 ? (
               <div className="empty-roadmaps-hero bg-lowest">
                 <div className="empty-icon-ring">
                   <span className="material-symbols-outlined text-outline">map</span>
                 </div>
                 <h2 className="empty-title">No roadmaps enrolled</h2>
                 <p className="empty-subtitle">Your learning journey starts here. Design your first roadmap to begin your transformation.</p>
                 <button className="btn-primary-gradient mt-1" onClick={openCreateRoadmap}>Get Started</button>
               </div>
             ) : (
               <>
                 {roadmaps.map((rm) => {
                   const progressPercent = rm.totalSteps > 0 ? Math.round(((rm.completedSteps || 0) / rm.totalSteps) * 100) : 0;
                   return (
                     <div key={rm.roadmapId} className="roadmap-card bg-lowest">
                        <div className="roadmap-cover">
                          <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuCfmPzhUaASc9XVxxd1VRmLPN6SAV3ynME6fK517mH_XjGeivad7c3ZKkgLQuKIlM-WL3WDssoX4FYYrWzpUDs2c3skhe0wVBFuoTlj2bq677KK-dTXbX40Os-qMd4KtcH5rTOk6j-SY-8H5uwPgObaYyobvQjraAKfrBKIuApCeUilVZ65X0ZtZIFdDhvpmnRxkQWF6deSN2xyUhZvN3lU4s85hZ7hoIGJMV8TN29Pahps66Fj-8SZuP04hWMBYiu2uG6XwFo-PxA" alt="Active Roadmap" />
                        </div>
                        <div className="roadmap-body">
                           <div className="roadmap-header">
                             <span className="badge badge-secondary">{rm.status || 'Active'}</span>
                             <span 
                               className="material-symbols-outlined icon-btn" 
                               onClick={(e) => { e.stopPropagation(); handleUnenroll(rm.roadmapId); }}
                               style={{ cursor: 'pointer', fontSize: '18px' }}
                               title="Quit Path"
                             >
                               close
                             </span>
                           </div>
                           <h3 className="roadmap-title">{rm.title}</h3>
                           <div className="roadmap-progress">
                             <div className="progress-labels">
                               <span className="label-title">Status</span>
                               <span className="label-value">{rm.completedSteps || 0} / {rm.totalSteps} steps completed</span>
                             </div>
                             <div className="progress-track">
                               <div className="progress-fill fill-secondary" style={{ width: `${progressPercent}%` }}>
                                 <div className="progress-glow"></div>
                               </div>
                             </div>
                           </div>
                        </div>
                        <button className="roadmap-btn gradient-primary" onClick={() => openRoadmapDetail(rm.roadmapId)}>Continue Learning</button>
                     </div>
                   );
                 })}
               </>
             )}

             {/* Create New Block */}
             <div className="create-roadmap-block" onClick={openCreateRoadmap}>
               <div className="create-icon-wrapper">
                 <span className="material-symbols-outlined text-primary text-large">add</span>
               </div>
               <h3 className="create-title">Architect New Journey</h3>
               <p className="create-desc">Ready to expand your horizon? Define your goals and let our AI build your sanctuary.</p>
             </div>
           </div>
        </div>
      </section>
    </div>
  );
};

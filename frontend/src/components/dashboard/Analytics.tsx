import React, { useState, useEffect } from 'react';
import './Analytics.css';

export const Analytics: React.FC = () => {
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      const userId = localStorage.getItem('userId');
      if (!userId) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(`http://localhost:5000/api/user/analytics?userId=${userId}`);
        const data = await res.json();
        
        const histRes = await fetch(`http://localhost:5000/api/user/history?userId=${userId}`);
        const histData = await histRes.json();
        
        setAnalytics({ ...data, history: histData });
      } catch (err) {
        console.error('Failed to fetch analytics:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // 📡 Live Sync: Listen for simulation updates from the Engine Tuner
    const handleRefresh = () => fetchData();
    window.addEventListener('REFRESH_VITALS', handleRefresh);
    window.addEventListener('REFRESH_ROADMAP', handleRefresh);
    
    return () => {
        window.removeEventListener('REFRESH_VITALS', handleRefresh);
        window.removeEventListener('REFRESH_ROADMAP', handleRefresh);
    };
  }, []);



  if (loading) {
     return <div className="analytics-loading">Synchronizing your achievements...</div>;
  }

  // If no summary data, show pending state
  if (!analytics || !analytics.summary) {
    return (
      <div className="analytics-empty-state font-body">
         <div className="empty-state-card bento-glass shadow-accent">
            <span className="material-symbols-outlined icon-display-lg text-primary-fixed mb-4">insights</span>
            <h1 className="empty-title">Analytics Pending</h1>
            <p className="empty-subtitle">We need a few more sessions to build your learning blueprint. Keep exploring your roadmaps to unlock personalized insights.</p>
            <div className="empty-stats-grid">
               <div className="mini-stat-box">
                  <span className="mini-stat-label">Topics Mastered</span>
                  <span className="mini-stat-value">0</span>
               </div>
               <div className="mini-stat-box">
                  <span className="mini-stat-label">Hours Studied</span>
                   <span className="mini-stat-value">0</span>
               </div>
            </div>
         </div>
      </div>
    );
  }

  const { summary, activity } = analytics;

  return (
    <div className="analytics-container font-body">
      {/* Hero Section */}
      <section className="analytics-hero">
        <h1 className="analytics-headline">Learning Intelligence</h1>
        <p className="analytics-sub-headline">
          You've put in {Math.round(summary.totalMinutes / 60 * 10) / 10} hours of focus time across {summary.roadmapCount} roadmap{summary.roadmapCount !== 1 ? 's' : ''}.
        </p>
      </section>

      {/* Bento Grid Analytics */}
      <div className="analytics-grid">
        {/* Summary Stats */}
        <div className="stat-card">
          <div>
            <span className="stat-type text-primary">Hours Studied</span>
            <div className="stat-value-group">
              <span className="stat-number">{Math.round(summary.totalMinutes / 60 * 10) / 10}</span>
              <span className="stat-unit">hours</span>
            </div>
          </div>
          <div className="stat-footer">
            <div className="stat-footer-content">
              <span>Engagement</span>
              <span className="text-secondary fw-bold">Live Activity</span>
            </div>
          </div>
        </div>

        {/* Cognitive Reliability (Success Rate) - NEW */}
        <div className="stat-card shadow-accent border-primary">
          <div>
            <span className="stat-type text-primary">Success Momentum</span>
            <div className="stat-value-group">
              <span className="stat-number">{(summary.overallSuccessRate * 100).toFixed(0)}</span>
              <span className="stat-unit">% success</span>
            </div>
          </div>
          <div className="stat-footer">
             <div className="stat-footer-content">
                <span>Mastery Score: <strong>{summary.masteryScore?.toFixed(2)}</strong></span>
                <span className="text-success fw-bold flex items-center">
                   <span className="material-symbols-outlined icon-xs">trending_up</span> 
                   Reliability
                </span>
             </div>
          </div>
        </div>

        {/* 🚀 NEW: Growth Insights Card */}
        <div className="stat-card shadow-glow-sm bg-gradient-to-br from-primary-900 to-black border-accent">
           <div>
              <span className="stat-type text-accent">Growth Insight</span>
              {summary.lastReward ? (
                <div className="mt-3">
                   <h4 className="text-white text-[1.1rem] font-bold">
                      {summary.lastReward.reward > 0 ? 'Mastery Boost' : 'Learning Lesson'}
                   </h4>
                   <p className="text-[0.8rem] opacity-80 mt-2 leading-relaxed">
                      Your last <strong>{summary.lastReward.contentType?.replace('_', ' ')}</strong> session contributed 
                      <span className="text-accent fw-black mx-1">+{summary.lastReward.masteryContribution?.toFixed(3)}</span> 
                      to your global expertise.
                   </p>
                   <div className="mt-4 p-3 rounded bg-white bg-opacity-5 border border-white border-opacity-10">
                      <div className="flex items-center text-[0.7rem] font-bold">
                         <span className="material-symbols-outlined text-accent mr-2 icon-xs">psychology_alt</span>
                         PEDAGOGICAL FEEDBACK
                      </div>
                      <p className="text-[0.75rem] mt-2 italic opacity-90">
                         {summary.lastReward.reward > 0.8 
                            ? "High efficiency detected. You are resonating well with this content style."
                            : "Steady progress. Consider exploring a secondary style to deepen your conceptual anchor."}
                      </p>
                   </div>
                </div>
              ) : (
                <div className="mt-3 opacity-50 italic text-[0.8rem]">
                   No interaction data yet. Start a topic to see your first growth insight.
                </div>
              )}
           </div>
        </div>

        <div className="stat-card glass-premium bento-col-8">
           <div className="flex flex-col h-full">
              <div className="flex justify-between items-start mb-8">
                 <div>
                    <span className="stat-type text-primary-fixed opacity-70">Cognitive Distribution</span>
                    <h4 className="text-[1.6rem] font-black mt-1">Performance by Style</h4>
                 </div>
                 <div className={`style-pill ${summary.preferredContentType}`}>
                    <span className="material-symbols-outlined mr-2">
                       {summary.preferredContentType === 'hands_on' ? 'build' : summary.preferredContentType === 'visual' ? 'visibility' : 'menu_book'}
                    </span>
                    Primary: {summary.preferredContentType ? summary.preferredContentType.replace('_', ' ') : 'Visual'}
                 </div>
              </div>

              <div className="style-performance-grid">
                 {[
                   { id: 'visual', label: 'Visual (Video)', icon: 'visibility', color: '#3b82f6' },
                   { id: 'conceptual', label: 'Conceptual (Theory)', icon: 'menu_book', color: '#a855f7' },
                   { id: 'hands_on', label: 'Hands-on (Code)', icon: 'build', color: '#10b981' },
                   { id: 'article', label: 'Technical (Reading)', icon: 'description', color: '#94a3b8' }
                 ].map(style => {
                    const rate = summary.categorySuccessRates?.[style.id] || 0;
                    return (
                       <div key={style.id} className="style-row">
                          <div className="style-info">
                             <span className="material-symbols-outlined style-icon" style={{ color: style.color }}>{style.icon}</span>
                             <span className="style-label">{style.label}</span>
                             <span className="style-percentage">{(rate * 100).toFixed(0)}%</span>
                          </div>
                          <div className="style-progress-bg">
                             <div 
                                className="style-progress-fill" 
                                style={{ width: `${Math.max(rate * 100, 2)}%`, backgroundColor: style.color }}
                             ></div>
                          </div>
                       </div>
                    );
                 })}
              </div>
           </div>
        </div>
        {/* Interaction Frequency Bar Chart */}
        <div className="chart-card bento-col-8">
          <div className="chart-header">
            <div>
              <h3 className="chart-title">Interaction Frequency</h3>
              <p className="chart-subtitle">Daily study activity across the last 7 days</p>
            </div>
          </div>
          
          {(() => {
             const maxDuration = Math.max(...activity.map((d: any) => d.duration), 0);
             const chartMax = Math.max(maxDuration, 120); // Scale to at least 2 hours
             
             return (
               <div className="bar-chart-workspace mt-4">
                  <div className="y-axis-labels">
                     <span>{chartMax}m</span>
                     <span>{Math.round(chartMax / 2)}m</span>
                     <span>0m</span>
                  </div>
                  <div className="chart-area-main">
                     <div className="grid-lines">
                        <div className="grid-line"></div>
                        <div className="grid-line"></div>
                        <div className="grid-line"></div>
                     </div>
                     <div className="bars-container">
                        {activity.map((day: any, i: number) => {
                            const height = (day.duration / chartMax) * 100;
                            return (
                               <div key={i} className="bar-wrapper">
                                  <div className="bar-interactive-group">
                                     <div className="bar-label-top">{day.duration}m</div>
                                     <div 
                                        className={`bar-core ${day.duration > 0 ? 'active' : 'idle'}`} 
                                        style={{ height: `${day.duration > 0 ? Math.max(height, 8) : 4}%` }}
                                     >
                                        <div className="bar-glow"></div>
                                     </div>
                                  </div>
                                  <span className="bar-date-label">{day.day}</span>
                               </div>
                            );
                        })}
                     </div>
                  </div>
               </div>
             );
          })()}
        </div>

        {/* Global Recent Activity Section */}
        <div className="history-card bento-col-12">
           <div className="history-header">
              <h3 className="history-title">Recent Activity</h3>
              <p className="history-subtitle">Your last 30 learning events</p>
           </div>
           <div className="history-list">
              {analytics.history?.length > 0 ? (
                 analytics.history.map((item: any, i: number) => (
                    <div key={i} className="history-item">
                        <div className="history-meta">
                           <span className={`badge ${item.result === 'PASSED' ? 'bg-success' : item.result === 'FAILED' ? 'bg-error' : 'bg-surface-variant'}`}>{item.result}</span>
                           <span className="history-date">{new Date(item.date).toLocaleDateString()}</span>
                        </div>
                        <div className="history-desc">
                           <span className="topic-id">Milestone: {item.topicTitle || item.topicId}</span>
                           <div className="type-duration">
                              <span className="material-symbols-outlined icon-sm">{item.type === 'video' || item.type === 'visual' ? 'play_circle' : 'article'}</span>
                               {item.duration}m focused
                           </div>
                        </div>
                    </div>
                 ))
              ) : (
                <div className="no-history">No activity logged yet. Start a session to see your history.</div>
              )}
           </div>
        </div>

        {/* Topics Wall */}
        <div className="mastery-card bento-col-4">
           <div className="mastery-header">
              <h3 className="mastery-title">Topics Overview</h3>
              <p className="mastery-subtitle">Clarity and Confusion areas</p>
           </div>
           
           <div className="mastery-wall" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto' }}>
              <h4 className="text-[0.7rem] uppercase font-bold text-success mt-2">Clarity</h4>
              {analytics.profile?.recentTopics?.clarity?.length > 0 ? (
                analytics.profile.recentTopics.clarity.map((topic: string, i: number) => (
                  <div key={`c-${i}`} className="skill-badge animate-in bg-success bg-opacity-10 border border-success border-opacity-30" style={{ animationDelay: `${i * 0.1}s` }}>
                     <span className="material-symbols-outlined skill-icon text-success">verified</span>
                     <span className="skill-name text-success">{topic}</span>
                  </div>
                ))
              ) : (
                <p className="text-[0.8rem] opacity-50 mb-2">No clarity topics yet.</p>
              )}
              
              <h4 className="text-[0.7rem] uppercase font-bold text-error mt-4">Confusion</h4>
              {analytics.profile?.recentTopics?.confusion?.length > 0 ? (
                analytics.profile.recentTopics.confusion.map((topic: string, i: number) => (
                  <div key={`err-${i}`} className="skill-badge animate-in bg-error bg-opacity-10 border border-error border-opacity-30" style={{ animationDelay: `${i * 0.1}s` }}>
                     <span className="material-symbols-outlined skill-icon text-error">error</span>
                     <span className="skill-name text-error">{topic}</span>
                  </div>
                ))
              ) : (
                <p className="text-[0.8rem] opacity-50">No confusion topics yet.</p>
              )}
           </div>
        </div>


        {/* Focus Intensity */}
        <div className="daily-tracker-card bento-col-12">
           <div className="tracker-split">
              <div className="tracker-info">
                 <h3 className="tracker-title">Interaction Pattern</h3>
                 <p className="tracker-subtitle">Volume of daily learning events</p>
              </div>
              <div className="tracker-bars">
                 {activity.map((day: any, i: number) => {
                     const maxCount = Math.max(...activity.map((d: any) => d.count), 0);
                     const height = day.count > 0 ? (day.count / (maxCount || 1)) * 90 : 5;
                     return (
                        <div key={i} className="tracker-col">
                            <div className={`tracker-bar ${day.count > 0 ? 'bg-secondary-static shadow-secondary active' : 'bg-surface-variant-20'}`} style={{ height: `${height}%` }}></div>
                            <div className="flex flex-col items-center mt-2">
                               <span className={`tracker-label ${day.count > 0 ? 'fw-bold text-secondary' : 'opacity-40'}`}>{day.count}x</span>
                               <span className="text-[0.6rem] uppercase opacity-40 mt-1">{day.day}</span>
                            </div>
                        </div>
                     );
                 })}
              </div>
           </div>
        </div>

      </div>
    </div>
  );
};

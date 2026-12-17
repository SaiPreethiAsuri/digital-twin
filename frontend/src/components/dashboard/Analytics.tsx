import React, { useState, useEffect } from 'react';
import './Analytics.css';

export const Analytics: React.FC = () => {
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activityPage, setActivityPage] = useState(0);
  const ACTIVITY_PAGE_SIZE = 5;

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

        {/* Growth Insights Card */}
        <div className="stat-card growth-insight-card">
          <div className="gi-header">
            <span className="material-symbols-outlined gi-header-icon">auto_graph</span>
            <span className="gi-header-label">Growth Insight</span>
          </div>
          {summary.lastReward ? (
            <>
              <div className="gi-title">Total Session Growth</div>
              <div className="gi-stat-grid">
                <div className="gi-stat-row">
                  <span className="gi-style-tag">Global Progress</span>
                  <div className="gi-contribution-group">
                    <span className="gi-contribution mastery text-primary">
                      <span className="gi-contribution-sign">+</span>
                      {summary.lastReward.totalMastery?.toFixed(2)}
                      <span className="gi-contribution-label"> mastery</span>
                    </span>
                    <span className="gi-contribution clarity text-success">
                      <span className="gi-contribution-sign">+</span>
                      {(summary.lastReward.totalClarity || 0).toFixed(2)}
                      <span className="gi-contribution-label"> clarity</span>
                    </span>
                  </div>
                </div>
              </div>
              <div className="gi-divider" />
              <div className="gi-feedback-block">
                <div className="gi-feedback-header">
                  <span className="material-symbols-outlined gi-feedback-icon">psychology_alt</span>
                  <span className="gi-feedback-title">Pedagogical Feedback</span>
                </div>
                <p className="gi-feedback-text">
                  {summary.lastReward.totalMastery > 5.0
                    ? "Exceptional consistency! You have built a solid conceptual foundation across multiple styles."
                    : summary.lastReward.totalMastery > 2.0
                    ? "Strong progress. Your cognitive bridge is stabilizing as you master more diverse topics."
                    : "Steady start. Keep interacting with different content styles to accelerate your mastery curve."}
                </p>
              </div>
            </>
          ) : (
            <p className="gi-empty">No interaction data yet. Start a topic to see your first growth insight.</p>
          )}
        </div>

        <div className="stat-card bento-col-8 cogdist-card">
          <div className="cogdist-header">
            <div>
              <span className="stat-type text-primary">Cognitive Distribution</span>
              <h4 className="cogdist-title">Performance by Style</h4>
            </div>
            <div className={`style-pill ${summary.preferredContentType}`}>
              <span className="material-symbols-outlined" style={{ marginRight: '0.5rem', fontSize: '1rem' }}>
                {summary.preferredContentType === 'hands_on' ? 'build' : summary.preferredContentType === 'visual' ? 'visibility' : 'menu_book'}
              </span>
              Primary: {summary.preferredContentType ? summary.preferredContentType.replace('_', ' ').toUpperCase() : 'VISUAL'}
            </div>
          </div>

          <div className="cogdist-grid">
            {[
              { id: 'visual',     label: 'Visual',     sublabel: 'Video content',   icon: 'visibility',  color: '#3b82f6', glow: 'rgba(59,130,246,0.25)' },
              { id: 'conceptual', label: 'Conceptual', sublabel: 'Theory & reading', icon: 'menu_book',   color: '#a855f7', glow: 'rgba(168,85,247,0.25)' },
              { id: 'hands_on',   label: 'Hands-on',   sublabel: 'Code & projects', icon: 'build',        color: '#10b981', glow: 'rgba(16,185,129,0.25)' },
              { id: 'article',    label: 'Technical',  sublabel: 'Documentation',   icon: 'description', color: '#f59e0b', glow: 'rgba(245,158,11,0.25)' },
            ].map(style => {
              const rate = summary.categorySuccessRates?.[style.id] || 0;
              const pct = Math.round(rate * 100);
              const isPrimary = summary.preferredContentType === style.id;
              return (
                <div key={style.id} className={`cogdist-row${isPrimary ? ' cogdist-row--primary' : ''}`}>
                  <div className="cogdist-row-left">
                    <div className="cogdist-icon-wrap" style={{ background: style.glow }}>
                      <span className="material-symbols-outlined cogdist-icon" style={{ color: style.color }}>{style.icon}</span>
                    </div>
                    <div className="cogdist-labels">
                      <span className="cogdist-label">{style.label}</span>
                      <span className="cogdist-sublabel">{style.sublabel}</span>
                    </div>
                  </div>
                  <div className="cogdist-bar-col">
                    <div className="cogdist-bar-bg">
                      <div
                        className="cogdist-bar-fill"
                        style={{
                          width: `${Math.max(pct, pct > 0 ? 3 : 0)}%`,
                          background: `linear-gradient(90deg, ${style.color}cc, ${style.color})`,
                          boxShadow: pct > 0 ? `0 0 12px ${style.glow}` : 'none',
                        }}
                      />
                    </div>
                  </div>
                  <span className="cogdist-pct" style={{ color: pct > 0 ? style.color : 'var(--on-surface-variant)' }}>
                    {pct}%
                  </span>
                </div>
              );
            })}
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
             const chartMax = Math.max(maxDuration, 10); // Baseline range of 10m
             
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

        {/* Recent Activity — paginated */}
        <div className="history-card bento-col-12">
          <div className="history-header">
            <div>
              <h3 className="history-title">Recent Activity</h3>
              <p className="history-subtitle">Your last {analytics.history?.length || 0} learning events</p>
            </div>
            {analytics.history?.length > ACTIVITY_PAGE_SIZE && (
              <div className="history-pagination">
                <span className="history-page-info">
                  Page {activityPage + 1} of {Math.ceil(analytics.history.length / ACTIVITY_PAGE_SIZE)}
                </span>
                <button
                  className="history-page-btn"
                  disabled={activityPage === 0}
                  onClick={() => setActivityPage(p => p - 1)}
                >
                  <span className="material-symbols-outlined">chevron_left</span>
                </button>
                <button
                  className="history-page-btn"
                  disabled={(activityPage + 1) * ACTIVITY_PAGE_SIZE >= analytics.history.length}
                  onClick={() => setActivityPage(p => p + 1)}
                >
                  <span className="material-symbols-outlined">chevron_right</span>
                </button>
              </div>
            )}
          </div>
          <div className="history-list">
            {analytics.history?.length > 0 ? (
              analytics.history
                .slice(activityPage * ACTIVITY_PAGE_SIZE, (activityPage + 1) * ACTIVITY_PAGE_SIZE)
                .map((item: any, i: number) => (
                  <div key={i} className="history-item">
                    <div className="history-meta">
                      <span className={`badge ${item.result === 'PASSED' ? 'bg-success' : item.result === 'FAILED' ? 'bg-error' : 'bg-surface-variant'}`}>
                        {item.result}
                      </span>
                      <span className="history-date">{new Date(item.date).toLocaleDateString()}</span>
                    </div>
                    <div className="history-desc">
                      <span className="topic-id">Milestone: {item.topicTitle || item.topicId}</span>
                      <div className="type-duration">
                        <span className="material-symbols-outlined icon-sm">
                          {item.type === 'video' || item.type === 'visual' ? 'play_circle' : 'article'}
                        </span>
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


        {/* Interaction Pattern — SVG line/area graph */}
        {(() => {
          const W = 560, H = 200;
          const PAD = { top: 20, right: 24, bottom: 40, left: 44 };
          const innerW = W - PAD.left - PAD.right;
          const innerH = H - PAD.top - PAD.bottom;
          const maxMins = Math.max(...activity.map((d: any) => d.duration), 10); // Baseline range of 10m
          const n = activity.length;
          const xOf = (i: number) => PAD.left + (n > 1 ? (i / (n - 1)) * innerW : innerW / 2);
          const yOf = (v: number) => PAD.top + innerH - (v / maxMins) * innerH;
          const yMid = Math.round(maxMins / 2);
          const pts = activity.map((d: any, i: number) => `${xOf(i)},${yOf(d.duration)}`).join(' ');
          const areaD = [
            `M ${xOf(0)},${yOf(0)}`,
            `L ${xOf(0)},${yOf(activity[0].duration)}`,
            ...activity.slice(1).map((d: any, i: number) => `L ${xOf(i + 1)},${yOf(d.duration)}`),
            `L ${xOf(n - 1)},${yOf(0)}`,
            'Z'
          ].join(' ');

          return (
            <div className="ip-card bento-col-12 glass-premium">
              <div className="ip-header">
                <div>
                  <h3 className="ip-title">Interaction Pattern</h3>
                  <p className="ip-subtitle">Daily learning events — last 7 days</p>
                </div>
                <div className="ip-legend">
                  <div className="ip-legend-glow"></div>
                  <span className="ip-legend-label">Duration (Minutes)</span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="ip-svg"
                aria-label="Interaction frequency line chart"
              >
                <defs>
                  <linearGradient id="ip-area-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00a896" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#00a896" stopOpacity="0" />
                  </linearGradient>
                  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>

                {/* Horizontal grid lines + Y labels */}
                {[0, yMid, maxMins].map((tick, ti) => (
                  <g key={ti}>
                    <line
                      x1={PAD.left} y1={yOf(Number(tick))}
                      x2={W - PAD.right} y2={yOf(Number(tick))}
                      stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="4 4"
                    />
                    <text
                      x={PAD.left - 8} y={yOf(Number(tick)) + 4}
                      textAnchor="end"
                      fontSize="11" fontWeight="700"
                      fill="var(--on-surface-variant)"
                    >{tick}m</text>
                  </g>
                ))}

                {/* Curved Path Logic */}
                {(() => {
                  if (n < 2) return null;
                  let d = `M ${xOf(0)},${yOf(activity[0].duration)}`;
                  for (let i = 0; i < n - 1; i++) {
                    const x1 = xOf(i), y1 = yOf(activity[i].duration);
                    const x2 = xOf(i + 1), y2 = yOf(activity[i + 1].duration);
                    const cx = (x1 + x2) / 2;
                    d += ` C ${cx},${y1} ${cx},${y2} ${x2},${y2}`;
                  }
                  const areaPath = d + ` L ${xOf(n-1)},${yOf(0)} L ${xOf(0)},${yOf(0)} Z`;
                  return (
                    <>
                      <path d={areaPath} fill="url(#ip-area-grad)" />
                      <path d={d} fill="none" stroke="#00a896" strokeWidth="3" strokeLinecap="round" filter="url(#glow)" className="animate-draw-path" />
                    </>
                  );
                })()}

                {/* Data points + X labels */}
                {activity.map((d: any, i: number) => (
                  <g key={i} className="ip-point-group">
                    {/* Pulsing Outer Ring */}
                    {d.duration > 0 && (
                      <circle cx={xOf(i)} cy={yOf(d.duration)} r="8"
                        fill="#00a896" fillOpacity="0.15" className="animate-pulse-slow" />
                    )}
                    {/* Inner core */}
                    <circle cx={xOf(i)} cy={yOf(d.duration)} r="4"
                      fill={d.duration > 0 ? '#00a896' : 'var(--outline-variant)'}
                      className="transition-all duration-300"
                    />
                    {/* Floating minutes label */}
                    {d.duration > 0 && (
                      <g className="ip-tooltip-label">
                         <rect x={xOf(i) - 14} y={yOf(d.duration) - 24} width="28" height="16" rx="4" fill="#00a896" />
                         <text
                            x={xOf(i)} y={yOf(d.duration) - 13}
                            textAnchor="middle"
                            fontSize="9" fontWeight="900"
                            fill="#ffffff"
                         >{d.duration}m</text>
                      </g>
                    )}
                    {/* X axis day label */}
                    <text
                      x={xOf(i)} y={H - 6}
                      textAnchor="middle"
                      fontSize="10" fontWeight="800"
                      fill={d.duration > 0 ? 'var(--on-surface)' : 'var(--on-surface-variant)'}
                      style={{ opacity: d.duration > 0 ? 1 : 0.4 }}
                    >{d.day}</text>
                  </g>
                ))}

                {/* X axis baseline */}
                <line
                  x1={PAD.left} y1={PAD.top + innerH}
                  x2={W - PAD.right} y2={PAD.top + innerH}
                  stroke="rgba(255,255,255,0.12)" strokeWidth="1"
                />
              </svg>
            </div>
          );
        })()}

      </div>
    </div>
  );
};

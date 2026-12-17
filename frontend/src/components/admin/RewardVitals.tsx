import React, { useState, useEffect } from 'react';
import './RewardVitals.css';

interface RewardLog {
  _id: string;
  reward: number;
  masteryContribution: number;
  confusionContribution: number;
  strategyContribution: number;
  alignmentContribution: number;
  completionContribution: number;
  result: string;
  contentType: string;
  createdAt: string;
  activeWeights?: {
    B1: number;
    B2: number;
    B3: number;
    B4: number;
    B5: number;
  };
  rawDeltas?: {
    dM: number;
    dC: number;
    S_t: number;
    D_t: number;
    L_t: number;
  };
  durationSeconds: number;
}

interface ProfileState {
  confusionLevel: number;
  confusionCount: number;
  clarityCount: number;
  recentTopics: {
    confusion: string[];
    clarity: string[];
  };
}

interface Recommendation {
    label: string;
    desc: string;
    contentType: string;
    pathType: string;
}

interface VitalsResponse {
  latestLogs: RewardLog[];
  profile: ProfileState;
  recommendations: Recommendation[];
  isPivotActive?: boolean;
  pivotReason?: string;
  topicProgress?: {
      status: string;
      lastAttemptResult: string;
      adaptiveStrategyReason: string;
  }
}


interface RewardVitalsProps {
  targetTopicId?: string;
}

const RewardVitals: React.FC<RewardVitalsProps> = ({ targetTopicId }) => {
  const [vitals, setVitals] = useState<VitalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulse, setPulse] = useState(false);
  const [lastSync, setLastSync] = useState<string>("");

  const lastLogId = React.useRef<string | null>(null);
  const lastTopicId = React.useRef<string | undefined>(targetTopicId);

  useEffect(() => {
    const userId = localStorage.getItem('userId') || 'bootstrap_user';
    
    // 🎯 STICKY TOPIC LOGIC: If the parent briefly sends null (during roadmap refresh), 
    // we stick to the last known ID to prevent the "flicker-back" to global stats.
    const effectiveTopicId = targetTopicId || lastTopicId.current;
    if (targetTopicId) lastTopicId.current = targetTopicId;

    const fetchVitals = async () => {
      try {
        const url = new URL(`http://localhost:5000/api/vitals/${userId}`);
        if (effectiveTopicId) url.searchParams.append('topicId', effectiveTopicId);
        
        const res = await fetch(url.toString());
        const data = await res.json();
        
        if (data.latestLogs?.[0]?._id && data.latestLogs[0]._id !== lastLogId.current) {
          lastLogId.current = data.latestLogs[0]._id;
          setPulse(true);
          setTimeout(() => setPulse(false), 2000);
        }
        
        setVitals(data);
        setLastSync(new Date().toLocaleTimeString());
      } catch (err) {
        console.error("Vitals poll failed:", err);
      } finally {
        setLoading(false);
      }
    };

    const handleRefresh = () => fetchVitals();
    window.addEventListener('REFRESH_VITALS', handleRefresh);

    fetchVitals();
    return () => {
        window.removeEventListener('REFRESH_VITALS', handleRefresh);
    };
  }, [targetTopicId]);

  if (loading || !vitals) return <div className="vitals-loading">Syncing Telemetry...</div>;

  const latest = vitals.latestLogs[0];

  return (
    <div className={`reward-vitals-container ${pulse ? 'pulse-active' : ''}`}>
      <div className="vitals-header">
        <div className="vitals-title-group">
            <h4><span className="material-symbols-outlined">analytics</span> Live Learner Telemetry</h4>
            <span className="sync-time">Last Sync: {lastSync}</span>
        </div>
        <div className={`status-dot ${pulse ? 'active' : ''}`}></div>
      </div>

      <div className="vitals-body">
          {vitals.isPivotActive && (
              <div className="strategic-pivot-alert animate-bounce-subtle">
                  <div className="pivot-alert-header">
                      <span className="material-symbols-outlined">psychology</span>
                      <strong>Let's try a fresh perspective</strong>
                  </div>
                  <p className="pivot-alert-desc">{vitals.pivotReason || "Strategy changed to resolve student confusion."}</p>
              </div>
          )}

          {/* TOPIC SPECIFIC VITALS (Replacing Global Stats) */}
          <div className="profile-stats-grid mb-4">
               <div className="profile-stat-box">
                  <span className="stat-label">Topic Status</span>
                  <span className={`stat-value ${vitals.topicProgress?.status === 'COMPLETED' ? 'text-success' : 'text-warning'}`}>
                    {vitals.topicProgress?.status || 'IN PROGRESS'}
                  </span>
               </div>
               <div className="profile-stat-box">
                  <span className="stat-label">Last Result</span>
                  <span className={`stat-value ${vitals.topicProgress?.lastAttemptResult === 'PASSED' ? 'text-success' : vitals.topicProgress?.lastAttemptResult === 'FAILED' ? 'text-error' : 'text-secondary'}`}>
                    {vitals.topicProgress?.lastAttemptResult || 'NONE'}
                  </span>
               </div>
               <div className="profile-stat-box">
                  <span className="stat-label">Confusion Score</span>
                  <span className={`stat-value ${vitals.profile.confusionLevel > 0 ? 'text-error' : ''}`}>
                    {vitals.profile.confusionLevel}
                  </span>
               </div>
          </div>

          {latest ? (
            <div className="latest-reward-breakdown animate-fade-in">
              <h5>Last Interaction: 
                <span className={`text-secondary ml-2 style-badge-small ${latest.contentType}`}>
                  {latest.contentType === 'video' || latest.contentType === 'visual' ? 'Visual' : 
                   latest.contentType === 'article' ? 'Technical Article' : 
                   latest.contentType === 'hands_on' ? 'Hands-on Lab' : latest.contentType}
                </span>
              </h5>
              <div className="formula-display">
                  <div className="formula-total">
                    Reward (R<sub>t</sub>): <span className={latest.reward > 0 ? 'text-success' : 'text-error'}>{latest.reward.toFixed(3)}</span>
                  </div>

                  <div className="reward-math-grid">
                    {/* Mastery */}
                    <div className="math-row">
                      <div className="math-component">
                        <span className="math-label">B1 (Weight)</span>
                        <span className="math-val">{(latest.activeWeights?.B1 || 0.4).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">×</span>
                      <div className="math-component">
                        <span className="math-label">dM (Score)</span>
                        <span className="math-val">{(latest.rawDeltas?.dM ?? 0).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">=</span>
                      <div className="math-component highlight">
                        <span className="math-label">Score</span>
                        <span className="math-val">{(latest.masteryContribution || 0).toFixed(3)}</span>
                      </div>
                    </div>

                    {/* Confusion */}
                    <div className="math-row">
                      <div className="math-component">
                        <span className="math-label">B2 (Weight)</span>
                        <span className="math-val">{(latest.activeWeights?.B2 || 0.3).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">×</span>
                      <div className="math-component">
                        <span className="math-label">dC (Clarity)</span>
                        <span className={`math-val ${(latest.rawDeltas?.dC ?? 0) < 0 ? 'text-error' : 'text-success'}`}>
                          {(latest.rawDeltas?.dC ?? 0)}
                        </span>
                      </div>
                      <span className="math-operator">=</span>
                      <div className="math-component highlight">
                        <span className="math-label">Score</span>
                        <span className={`math-val ${latest.confusionContribution < 0 ? 'text-error' : 'text-success'}`}>
                          {(latest.confusionContribution || 0).toFixed(3)}
                        </span>
                      </div>
                    </div>

                    {/* Strategy */}
                    <div className="math-row">
                      <div className="math-component">
                        <span className="math-label">B3 (Weight)</span>
                        <span className="math-val">{(latest.activeWeights?.B3 || 0.15).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">×</span>
                      <div className="math-component">
                        <span className="math-label">S<sub>t</sub> (Style)</span>
                        <span className="math-val">{(latest.rawDeltas?.S_t ?? 0).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">=</span>
                      <div className="math-component highlight">
                        <span className="math-label">Score</span>
                        <span className="math-val">{(latest.strategyContribution || 0).toFixed(3)}</span>
                      </div>
                    </div>

                    {/* Alignment */}
                    <div className="math-row">
                      <div className="math-component">
                        <span className="math-label">B4 (Weight)</span>
                        <span className="math-val">{(latest.activeWeights?.B4 || 0.1).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">×</span>
                      <div className="math-component">
                        <span className="math-label">D<sub>t</sub> (ZPD)</span>
                        <span className="math-val">{(latest.rawDeltas?.D_t ?? 0).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">=</span>
                      <div className="math-component highlight">
                        <span className="math-label">Score</span>
                        <span className="math-val">{(latest.alignmentContribution || 0).toFixed(3)}</span>
                      </div>
                    </div>

                    {/* Loop */}
                    <div className="math-row">
                      <div className="math-component">
                        <span className="math-label">B5 (Weight)</span>
                        <span className="math-val">{(latest.activeWeights?.B5 || 0.05).toFixed(2)}</span>
                      </div>
                      <span className="math-operator">×</span>
                      <div className="math-component">
                        <span className="math-label">L<sub>t</sub> (Done)</span>
                        <span className="math-val">{(latest.rawDeltas?.L_t ?? 0)}</span>
                      </div>
                      <span className="math-operator">=</span>
                      <div className="math-component highlight">
                        <span className="math-label">Contrib</span>
                        <span className="math-val">{(latest.completionContribution || 0).toFixed(3)}</span>
                      </div>
                    </div>
                  </div>
               </div>

              {/* 🧠 STRATEGIC EXPLAINER */}
              <div className="status-explainer mt-4 bg-indigo-50 border border-indigo-100 p-3 rounded-lg">
                  <h6 className="text-[0.65rem] font-bold text-indigo-900 uppercase tracking-widest mb-2 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[0.8rem]">info</span>
                      Why the brain chose this outcome:
                  </h6>
                  <p className="text-[0.7rem] leading-relaxed text-indigo-800">
                      {latest.result === 'PASSED' ? (
                          <>
                              <strong>Success (Reward &gt; 0.6):</strong> High Mastery ($dM$) and Loop ($L_t$) contributions overpowered the penalties. The AI brain is confident in this strategy and will <strong>Advance</strong> to the next topic using similar content types.
                          </>
                      ) : latest.result === 'FAILED' ? (
                          <>
                              <strong>Critical Failure:</strong> Low Quiz Score ($dM$) combined with Confusion penalties resulted in a negative reward. The brain has triggered an <strong>Adaptive Pivot</strong> to find a more effective learning style.
                          </>
                      ) : (
                          <>
                              <strong>Strengthening Required:</strong> 
                              {(latest.rawDeltas?.dC ?? 0) < 0 ? 
                                " The student skimmed (under 60s), triggering a B2 Confusion penalty. This suppressed the total reward, forcing a repeat to ensure depth." : 
                                " The Rigidity setting (B1) is high. While the user passed, the brain requires multi-style verification to guarantee technical mastery."
                              }
                              The journey <strong>stays on this topic</strong> but shifts content for reinforcement.
                          </>
                      )}
                  </p>
                  
                  {/* Mastery Threshold Indicators */}
                  <div className="threshold-pills mt-3 grid grid-cols-2 gap-2">
                      <div className={`threshold-pill ${(latest.rawDeltas?.dM ?? 0) >= 0.7 ? 'pass' : 'fail'}`}>
                         <span className="opacity-60 mr-1">Score:</span> {((latest.rawDeltas?.dM || 0) * 100).toFixed(0)}% / 70%
                      </div>
                      <div className={`threshold-pill ${latest.durationSeconds >= 60 ? 'pass' : 'fail'}`}>
                         <span className="opacity-60 mr-1">Time:</span> {latest.durationSeconds}s / 60s
                      </div>
                      <div className={`threshold-pill ${(latest.rawDeltas?.S_t ?? 0) >= 0.8 ? 'pass' : 'fail'}`}>
                         <span className="opacity-60 mr-1">Style Match:</span> {(latest.rawDeltas?.S_t ?? 0) >= 0.8 ? 'YES' : 'NO'}
                      </div>
                      <div className={`threshold-pill ${latest.reward >= 0.5 ? 'pass' : 'fail'}`}>
                         <span className="opacity-60 mr-1">Final R<sub>t</sub>:</span> {latest.reward.toFixed(2)}
                      </div>
                  </div>
              </div>
            </div>
          ) : (

            <div className="no-logs">Waiting for telemetry signal...</div>
          )}

          <div className="topic-delta-list mt-6">
             <h6>Recent Shifts</h6>
             <div className="delta-group">
                <span className="delta-label">Confusion</span>
                <div className="delta-tags">
                   {vitals.profile.recentTopics.confusion.map((t, i) => <span key={i} className="tag-error">{t}</span>)}
                </div>
             </div>
             <div className="delta-group">
                <span className="delta-label">Clarity</span>
                <div className="delta-tags">
                   {vitals.profile.recentTopics.clarity.map((t, i) => <span key={i} className="tag-success">{t}</span>)}
                </div>
             </div>
          </div>
      </div>
    </div>
  );
};

export default RewardVitals;

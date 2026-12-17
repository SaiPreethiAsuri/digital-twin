import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import StudyBuddy from './StudyBuddy';
import './Roadmap.css';

export const Roadmap: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [roadmap, setRoadmap] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activeTopicIdx, setActiveTopicIdx] = useState(0);
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [showPivotToast, setShowPivotToast] = useState(false);
  const [weights, setWeights] = useState<any>(null);


  const roadmapId = new URLSearchParams(location.search).get('id');
  const userId = localStorage.getItem('userId');

  const fetchRoadmap = async (isSim = false, forceEffectiveId: string | null = null) => {
    if (!userId) return;
    const effectiveId = roadmapId || 'latest';
    try {
      const response = await fetch(`http://localhost:5000/api/roadmap/${effectiveId}/learning-data?userId=${userId}`);
      const data = await response.json();
      
      const wResponse = await fetch('http://localhost:5000/api/system/weights');
      const wData = await wResponse.json();
      setWeights(wData);
      
      if (response.ok) {
        const state = (location.state as any) || {};
        
        let finalStepIdx = data.steps.findIndex((s: any) => s.status !== 'COMPLETED');
        if (finalStepIdx === -1) finalStepIdx = 0;

        let finalTopicIdx = (data.steps[finalStepIdx]?.topics || []).findIndex((t: any) => t.progress?.status !== 'COMPLETED');
        if (finalTopicIdx === -1) finalTopicIdx = 0;

        // 🎯 RESUME OVERRIDE: If we have explicit target state from 'Resume Last Session'
        if (state.autoOpenStep) {
            const sIdx = data.steps.findIndex((s: any) => s.stepId === state.autoOpenStep);
            if (sIdx !== -1) {
                finalStepIdx = sIdx;
                if (state.autoOpenTopic) {
                    const tIdx = data.steps[sIdx].topics.findIndex((t: any) => t.topicId === state.autoOpenTopic);
                    if (tIdx !== -1) finalTopicIdx = tIdx;
                }
            }
        }

        setRoadmap(data);

        // 🤫 SILENT REFRESH for weight updates
        if (isSim && forceEffectiveId === 'WEIGHT_UPDATE') {
          return; 
        }

        if (isSim) {
          const currentTopicProgress = (data.steps[finalStepIdx]?.topics || [])[finalTopicIdx]?.progress;
          const isPivot = currentTopicProgress?.lastAttemptResult === 'FAILED' ||
                          currentTopicProgress?.lastAttemptResult === 'STRENGTHENING';

          if (isPivot) {
            setShowPivotToast(true);
            setTimeout(() => setShowPivotToast(false), 6000);
            setActiveStepIdx(finalStepIdx);
            setActiveTopicIdx(finalTopicIdx);
          } else {
            setTimeout(() => {
              setActiveStepIdx(finalStepIdx);
              setActiveTopicIdx(finalTopicIdx);
            }, 1200);
          }
        } else {
          setActiveStepIdx(finalStepIdx);
          setActiveTopicIdx(finalTopicIdx);
        }
      }
    } catch (err) {
      console.error('Failed to fetch roadmap details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoadmap();
    
    const handleRefresh = (e: any) => {
        const simData = e.detail;
        console.log("[Roadmap] Refresh signal received:", simData);
        fetchRoadmap(true, simData?.nextEffectiveId || simData?.type);
    };
    window.addEventListener('REFRESH_ROADMAP', handleRefresh);
    return () => window.removeEventListener('REFRESH_ROADMAP', handleRefresh);
  }, [roadmapId, userId]);

  // 📡 Context Broadcaster: Lock the simulation target to the current topic AND selected style
  useEffect(() => {
    if (activeStepIdx !== undefined && roadmap?.steps[activeStepIdx]) {
      const step = roadmap.steps[activeStepIdx];
      const topic = step.topics[activeTopicIdx];
      const content = topic?.contents.find((c: any) => c.contentId === selectedContentId) || topic?.contents[0];
      
      if (topic) {
        window.dispatchEvent(new CustomEvent('SET_SIM_TARGET', {
          detail: {
            stepId: step.stepId,
            topicId: topic.topicId,
            topicTitle: topic.topicTitle,
            contentId: content?.contentId,
            contentType: content?.contentType || 'video'
          }
        }));
      }
    }
  }, [activeStepIdx, activeTopicIdx, selectedContentId, roadmap]);

  // Content selection logic: Auto-selection via precedence and Competitive Mode
  useEffect(() => {
    if (activeStepIdx !== undefined && roadmap?.steps[activeStepIdx]) {
      const step = roadmap.steps[activeStepIdx];
      const topic = step.topics[activeTopicIdx];
      if (topic?.contents) {
        // 🏎️ COMPETITIVE CHECK
        const w = weights || {};
        const pWeights = [
          parseFloat(w.masteryWeight || 0),
          parseFloat(w.confusionWeight || 0),
          parseFloat(w.strategyWeight || 0),
          parseFloat(w.difficultyWeight || 0),
          parseFloat(w.loopWeight || 0)
        ];
        const maxWeight = Math.max(...pWeights);
        const isCompetitive = parseFloat(w.loopWeight || 0) === maxWeight && maxWeight > 0;

        if (isCompetitive) {
          console.log(`[Roadmap] Competitive Mode Active. Selecting Shortest Content.`);
          const sorted = [...topic.contents].sort((a: any, b: any) => (a.durationSeconds || 300) - (b.durationSeconds || 300));
          setSelectedContentId(sorted[0]?.contentId);
          return;
        }

        // 🧪 STANDARD PRECEDENCE: 1. Pivot | 2. AI Recommended | 3. Index 0
        let target = topic.contents.find((c: any) => c.pathLabel === "Refined Strategy");
        if (!target) target = topic.contents.find((c: any) => c.isEffective);
        if (!target) target = topic.contents.find((c: any) => c.pathType === 'AI_RECOMMENDED');
        if (!target) target = topic.contents[0];
        
        setSelectedContentId(target?.contentId || null);
      }
    }
  }, [activeTopicIdx, roadmap, weights]);

  if (loading) return <div className="analytics-loading">Synchronizing your sanctuary...</div>;
  if (!roadmap) return <div className="analytics-loading">Roadmap not found.</div>;

  const currentStep = roadmap.steps[activeStepIdx];
  const currentTopic = currentStep?.topics[activeTopicIdx];
  const selectedContent = currentTopic?.contents.find((c: any) => c.contentId === selectedContentId) || currentTopic?.contents[0];
  const completedCount = roadmap.steps.filter((s:any)=>s.status==='COMPLETED').length;
  const progressPercent = Math.round((completedCount / roadmap.steps.length) * 100);

  const advanceToNextTopic = () => {
    if (currentStep && activeTopicIdx < currentStep.topics.length - 1) {
      setActiveTopicIdx(activeTopicIdx + 1);
    } else if (activeStepIdx < roadmap.steps.length - 1) {
      setActiveStepIdx(activeStepIdx + 1);
    }
  };

  const handleCompleteStep = async () => {
     if (!userId || !roadmapId || !currentTopic) return;
     try {
         const response = await fetch('http://localhost:5000/api/user/progress', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
                userId,
                roadmapId,
                topicId: currentTopic.topicId,
                contentId: selectedContent?.contentId,
                contentType: selectedContent?.contentType || "video",
                status: 'COMPLETED',
                quizScore: 1.0, 
                durationSeconds: 600,
                completionPercent: 100
             })
         });
         if (response.ok) {
            fetchRoadmap(); 
            advanceToNextTopic();
         }
     } catch (err) {
         console.error("Completion failed:", err);
     }
  };

  return (
    <div className="roadmap-container font-body">
      <div className="roadmap-layout">
        
        {/* LEFT SIDEBAR */}
        <aside className="roadmap-sidebar-nav">
          <div className="sidebar-card">
            <h2 className="sidebar-section-title">Path Roadmap</h2>
            <div className="steps-vertical-list">
              {roadmap.steps.map((step: any, idx: number) => {
                const isCompleted = step.status === 'COMPLETED';
                const isActive = idx === activeStepIdx;
                const isLocked = step.status === 'LOCKED';
                
                return (
                  <div key={step.stepId} className="step-nav-group">
                      <div className={`step-nav-item ${isActive ? 'active' : ''} ${isLocked ? 'locked' : ''}`} onClick={() => !isLocked && setActiveStepIdx(idx)}>
                        <div className="step-nav-marker">
                           <div className={`step-nav-circle ${isCompleted ? 'done' : isActive ? 'current' : 'todo'}`}>
                              {isCompleted ? <span className="material-symbols-outlined">check</span> : (idx + 1).toString().padStart(2, '0')}
                           </div>
                           {idx < roadmap.steps.length - 1 && <div className="step-nav-line"></div>}
                        </div>
                        <div className="step-nav-info">
                          <h4 className="step-nav-title">{step.title || step.topics?.[0]?.topicTitle}</h4>
                          <p className="step-nav-status">
                             {isCompleted ? 'Completed' : isActive ? 'Active Module' : isLocked ? `Locked` : 'Ready'}
                          </p>
                        </div>
                      </div>
                      {isActive && step.topics?.length > 0 && (
                                  <div className="sub-topic-selector">
                                      {step.topics.map((t: any, tidx: number) => {
                                          const isTopicDone = t.progress?.status === 'COMPLETED';
                                          const isStrengthening = t.progress?.lastAttemptResult === 'STRENGTHENING';

                                          return (
                                              <div 
                                                  key={t.topicId} 
                                                  className={`sub-topic-item ${activeTopicIdx === tidx ? 'selected' : ''} ${isTopicDone ? 'completed' : ''} ${isStrengthening ? 'strengthening' : ''}`}
                                                  onClick={() => setActiveTopicIdx(tidx)}
                                              >
                                                  {isTopicDone ? (
                                                      <span className="material-symbols-outlined topic-done-icon">check_circle</span>
                                                  ) : isStrengthening ? (
                                                       <span className="material-symbols-outlined topic-done-icon text-secondary animate-pulse">school</span>
                                                  ) : (
                                                      <span className="dot"></span>
                                                  )}
                                                  <div className="topic-meta-col">
                                                     <span className="topic-name-txt">{t.topicTitle}</span>
                                                     {isStrengthening && <span className="strengthening-label">Solidifying Mastery...</span>}
                                                  </div>
                                              </div>
                                          );
                                      })}
                                  </div>
                      )}
                  </div>
                );
              })}
            </div>
          </div>

          <StudyBuddy
            userId={userId || ""}
            roadmapId={roadmapId || ""}
            topicId={currentTopic?.topicId}
            topicTitle={currentTopic?.topicTitle || ""}
            contentType={selectedContent?.contentType || "video"}
            contentId={selectedContent?.contentId || null}
            onComplete={() => { fetchRoadmap(); advanceToNextTopic(); }}
            onClose={() => {}}
            isInline={true}
          />
        </aside>

        {/* MAIN CONTENT AREA */}
        <main className="roadmap-workspace">
           {showPivotToast && (
             <div className="strategic-pivot-toaster animate-slide-down">
                <div className="toaster-content">
                   <span className="material-symbols-outlined">psychology</span>
                   <div className="toaster-text">
                      <strong>Let's try a fresh perspective</strong>
                      <p>{roadmap.steps[activeStepIdx]?.topics[activeTopicIdx]?.progress?.adaptiveStrategyReason || "We've refined your path based on what's working best for you."}</p>
                   </div>
                </div>
                <button className="toaster-close" onClick={() => setShowPivotToast(false)}>&times;</button>
             </div>
           )}


           <header className="workspace-header">
              <span className="badge-journey">Current Journey</span>
              <div className="header-main-row">
                 <h1 className="workspace-roadmap-title">{roadmap.title}</h1>
                 <div className="header-progress-box">
                    <div className="progress-bar-container">
                       <div className="progress-bar-fill-accent" style={{ width: `${progressPercent}%` }}></div>
                    </div>
                    <span className="progress-percent-label">{progressPercent}% Done</span>
                 </div>
              </div>
              <p className="workspace-roadmap-desc">You're making great progress, keep it up! Only {roadmap.steps.length - completedCount} modules left until completion.</p>
           </header>

           <section className="learning-path-options">
              <h3 className="section-subtitle">Choose Your Learning Path</h3>
              <div className="path-cards-grid">
                  {(currentTopic?.contents || []).slice().sort((a: any, b: any) => {
                     const w = weights || {};
                     const pWeights = [parseFloat(w.masteryWeight||0), parseFloat(w.confusionWeight||0), parseFloat(w.strategyWeight||0), parseFloat(w.difficultyWeight||0), parseFloat(w.loopWeight||0)];
                     const isComp = parseFloat(w.loopWeight || 0) === Math.max(...pWeights) && Math.max(...pWeights) > 0;
                     return isComp ? (a.durationSeconds || 300) - (b.durationSeconds || 300) : 0;
                  }).map((c: any, i: number) => {
                     const w = weights || {};
                     const pWeights = [parseFloat(w.masteryWeight||0), parseFloat(w.confusionWeight||0), parseFloat(w.strategyWeight||0), parseFloat(w.difficultyWeight||0), parseFloat(w.loopWeight||0)];
                     const isComp = parseFloat(w.loopWeight || 0) === Math.max(...pWeights) && Math.max(...pWeights) > 0;
                     const isRecommended = isComp ? (i === 0) : c.pathType === 'AI_RECOMMENDED';
                     const isUserPref = !isComp && (c.pathType === 'USER_PREFERRED' || (i === 0 && !c.pathType));
                     
                     return (
                          <div key={c.contentId} className={`path-select-card ${selectedContentId === c.contentId ? 'active' : ''}`} onClick={() => setSelectedContentId(c.contentId)}>
                            <div className={`path-icon-box ${isRecommended ? 'bg-rec' : isUserPref ? 'bg-pref' : 'bg-opt'}`}>
                               <span className="material-symbols-outlined">
                                  {isRecommended ? 'auto_awesome' : isUserPref ? 'person' : 'info'}
                               </span>
                            </div>
                            <div className="path-text">
                                <div className="path-header-row">
                                    <h4>{(isComp && i === 0) ? "Competitive Sprint" : (c.pathLabel || (isRecommended ? 'AI Recommended' : isUserPref ? 'User Preferred' : 'Optional Context'))}</h4>
                                    <div className="path-meta-tags">
                                        <span className="path-duration-badge">
                                           <span className="material-symbols-outlined">schedule</span>
                                           {c.durationSeconds ? `${Math.floor(c.durationSeconds / 60)}m` : '5m'}
                                        </span>
                                        <span className="path-style-tag">{c.contentType?.replace("_", " ")}</span>
                                    </div>
                                </div>
                                <p>{(isComp && i === 0) ? "Optimal high-speed path selected for completion." : (c.pathDesc || (isRecommended ? 'Optimized strategy for you' : 'Based on your style preference'))}</p>
                            </div>
                         </div>
                     );
                  })}
              </div>
           </section>

           <section className="content-viewer-section">
              <div className="content-viewer-header">
                 <h3 className="section-subtitle">{(selectedContent?.contentType || 'video').toUpperCase()} Module</h3>
                 <span className="content-meta">{selectedContent?.durationSeconds ? `${Math.floor(selectedContent.durationSeconds/60)}:${(selectedContent.durationSeconds%60).toString().padStart(2,'0')}` : '15:00'} Duration</span>
              </div>
              
               <div className="main-content-card glass-card">
                  {selectedContent?.contentType === 'article' ? (
                     <div className="article-reader-view animate-fade-in">
                        <div className="article-decoration">
                           <span className="material-symbols-outlined">description</span>
                           <span className="text-sm opacity-50">Technical Reading</span>
                        </div>
                        <h2 className="article-view-title">{selectedContent.title}</h2>
                        <p className="article-view-snippet">
                           {selectedContent.snippet || "Explore this comprehensive technical guide to deepen your understanding of the topic."}
                        </p>
                        <div className="article-actions">
                           <a href={selectedContent.contentLink} target="_blank" rel="noopener noreferrer" className="btn-article-launch">
                              Read Full Documentation
                              <span className="material-symbols-outlined ml-2">open_in_new</span>
                           </a>
                        </div>
                     </div>
                  ) : selectedContent?.contentLink ? (
                    <div className="video-viewport">
                      <iframe 
                        src={`https://www.youtube.com/embed/${(() => {
                           const url = selectedContent.contentLink;
                           if (!url) return "";
                           const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
                           const match = url.match(regExp);
                           const videoId = (match && match[2].length === 11) ? match[2] : null;
                           return videoId || url.split('/').pop()?.split('v=')?.[1] || "ad79nYk2kEg";
                         })()}`} 
                        frameBorder="0" 
                        allowFullScreen 
                        title="Content"
                      ></iframe>
                    </div>
                  ) : (
                    <div className="no-content-placeholder">
                       <span className="material-symbols-outlined icon-xl">article</span>
                       <p>Select a learning path above to begin.</p>
                    </div>
                  )}
               </div>
           </section>

            <footer className="workspace-action-footer">
               {progressPercent === 100 ? (
                 <div className="congratulations-banner animate-bounce-subtle">
                   <div className="victory-icon">🏆</div>
                   <div className="victory-text">
                     <h3>Roadmap Completed!</h3>
                     <p>You've mastered all topics in this journey. Your Digital Twin has grown significantly.</p>
                   </div>
                 </div>
               ) : (
                 <>
                   <div className="footer-status-msg">
                      <div className="status-dot"></div>
                      <span>Ready to move forward? Ensure you've reviewed all materials.</span>
                   </div>
                   <button className="btn-complete-step" onClick={handleCompleteStep}>
                      {activeStepIdx === roadmap.steps.length - 1 ? 'Finalize Journey & Master' : 'Complete Step & Unlock Next'} 
                      <span className="material-symbols-outlined ml-2">
                        {activeStepIdx === roadmap.steps.length - 1 ? 'verified' : 'lock'}
                      </span>
                   </button>
                 </>
               )}
            </footer>
        </main>
      </div>
    </div>
  );
};

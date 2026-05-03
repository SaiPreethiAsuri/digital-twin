import React, { useState, useEffect } from 'react';
import { useToast } from '../../context/ToastContext';
import './EngineTuner.css';
import RewardVitals from './RewardVitals';


const EngineTuner: React.FC = () => {
    const [weights, setWeights] = useState({
        masteryWeight: 0.4,
        confusionWeight: 0.3,
        strategyWeight: 0.15,
        difficultyWeight: 0.1,
        loopWeight: 0.05
    });
    const [isOpen, setIsOpen] = useState(false);
    const [simTarget, setSimTarget] = useState<any>(null);
    const [saving, setSaving] = useState(false);
    const { showToast } = useToast();


    useEffect(() => {
        fetchWeights();

        // 🎯 Lock onto the active topic from the Roadmap
        const handleTargetChange = (e: any) => {
            console.log("[EngineTuner] Target Locked:", e.detail.topicTitle);
            setSimTarget(e.detail);
        };
        window.addEventListener('SET_SIM_TARGET', handleTargetChange);
        return () => window.removeEventListener('SET_SIM_TARGET', handleTargetChange);
    }, []);

    useEffect(() => {
        if (isOpen) {
            document.body.classList.add('tuner-open');
        } else {
            document.body.classList.remove('tuner-open');
        }
        return () => document.body.classList.remove('tuner-open');
    }, [isOpen]);

    const fetchWeights = async () => {
        try {
            const res = await fetch('http://localhost:5000/api/system/weights');
            const data = await res.json();
            if (data.configId) {
                setWeights(data);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch('http://localhost:5000/api/system/weights', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(weights)
            });
            if (res.ok) {
                showToast("AI Brain Personality Updated Targets Synchronized!", 'success');
                // 📡 Broadcast to Roadmap to re-fetch weights and re-sort UI
                window.dispatchEvent(new CustomEvent('REFRESH_ROADMAP', { detail: { type: 'WEIGHT_UPDATE' } }));
            }
        } catch (err) {
            console.error(err);
        } finally {
            setSaving(false);
        }
    };

    const updateWeight = (key: string, val: number) => {
        setWeights(prev => ({ ...prev, [key]: val }));
    }

    const triggerSimulation = async (type: 'SUCCESS' | 'FAILURE' | 'SKIM') => {
        const userId = localStorage.getItem('userId') || 'bootstrap_user';
        
        // Extract roadmap context from URL
        const searchParams = new URLSearchParams(window.location.search);
        const roadmapId = searchParams.get('id');

        try {
            console.log(`[EngineTuner] Launching ${type} simulation for topic: ${simTarget?.topicId}`);
            const res = await fetch('http://localhost:5000/api/vitals/simulate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    userId, 
                    type,
                    roadmapId, 
                    stepId: simTarget?.stepId,
                    topicId: simTarget?.topicId, 
                    contentType: simTarget?.contentType, // 🚀 NEW: Send the exact style being viewed
                    weights: {
                        B1: weights.masteryWeight,
                        B2: weights.confusionWeight,
                        B3: weights.strategyWeight,
                        B4: weights.difficultyWeight,
                        B5: weights.loopWeight
                    }
                })
            });

            const data = await res.json();

            if (data.success) {
                console.log("[EngineTuner] Simulation Successful. Synchronizing UI...");
                // Notify other components immediately after backend confirmation
                window.dispatchEvent(new CustomEvent('REFRESH_ROADMAP', { 
                    detail: { 
                        type, 
                        topicId: simTarget?.topicId,
                        pivot: data.context?.pivot,
                        nextEffectiveId: data.context?.nextEffectiveId
                    } 
                }));
                window.dispatchEvent(new CustomEvent('REFRESH_VITALS'));
                showToast("Simulation successful", 'success');
            } else {
                console.error("Simulation failed in backend:", data.error);
                showToast(`Simulation failed: ${data.error}`, 'error');
            }

        } catch (err) {
            console.error("Simulation trigger failed:", err);
        }
    };


    if (!isOpen) return (

        <button className="dev-mode-opener" onClick={() => setIsOpen(true)}>
             <span className="material-symbols-outlined">manufacturing</span> Admin Engine Tuner
        </button>
    );

    return (
            <div className="engine-tuner-panel animate-slide-in">
                <header>
                    <h3><span className="material-symbols-outlined">settings_b_roll</span> Engine Tuner</h3>
                    <button className="btn-close" onClick={() => setIsOpen(false)}>&times;</button>
                </header>

                {!simTarget?.isDone && (
                    <div className="tuner-target-bar">
                        <span className="material-symbols-outlined icon-sm">target</span>
                        <span className="target-label">Target Locked:</span>
                        <span className="target-name">{simTarget?.topicTitle || 'Auto-Discovery'}</span>
                    </div>
                )}


                <p className="tuner-desc">
                    Adjust the 5 Global Weights to enforce pedagogical precedence across all student learning loops.
                </p>



                <div className="sliders-list">
                    <div className="slider-item">
                        <label>Mastery Weight: {weights.masteryWeight}</label>
                        <div style={{position: 'relative', width: '100%'}}>
                            <input type="range" min="0" max="1" step="0.05" 
                                   value={weights.masteryWeight} 
                                   onChange={(e) => updateWeight('masteryWeight', parseFloat(e.target.value))} />
                            <div style={{position: 'absolute', top: '15px', left: '75%', width: '2px', height: '10px', backgroundColor: '#3b82f6', transform: 'translateX(-50%)'}} title="High Rigidity Threshold"></div>
                        </div>
                    </div>

                    <div className="slider-item">
                        <label>Confusion Weight: {weights.confusionWeight}</label>
                        <div style={{position: 'relative', width: '100%'}}>
                            <input type="range" min="0" max="1" step="0.05" 
                                   value={weights.confusionWeight} 
                                   onChange={(e) => updateWeight('confusionWeight', parseFloat(e.target.value))} />
                            <div style={{position: 'absolute', top: '15px', left: '60%', width: '2px', height: '10px', backgroundColor: '#ec4899', transform: 'translateX(-50%)'}} title="High Empathy Threshold"></div>
                        </div>
                    </div>

                    <div className="slider-item">
                        <label>Strategy weight: {weights.strategyWeight}</label>
                        <input type="range" min="0" max="1" step="0.05" 
                               value={weights.strategyWeight} 
                               onChange={(e) => updateWeight('strategyWeight', parseFloat(e.target.value))} />
                    </div>

                    <div className="slider-item">
                        <label>Difficulty Weight: {weights.difficultyWeight}</label>
                        <input type="range" min="0" max="1" step="0.05" 
                               value={weights.difficultyWeight} 
                               onChange={(e) => updateWeight('difficultyWeight', parseFloat(e.target.value))} />
                    </div>

                    <div className="slider-item">
                        <label>Loop Weight: {weights.loopWeight}</label>
                        <input type="range" min="0" max="1" step="0.05" 
                               value={weights.loopWeight} 
                               onChange={(e) => updateWeight('loopWeight', parseFloat(e.target.value))} />
                    </div>
                </div>


                <div className="sum-check">
                    Sum: {(weights.masteryWeight + weights.confusionWeight + weights.strategyWeight + weights.difficultyWeight + weights.loopWeight).toFixed(2)}
                </div>

                <button className="btn-primary-gradient mt-2 w-full" onClick={handleSave} disabled={saving}>
                    {saving ? 'Synchronizing...' : 'Apply Global Weights'}
                </button>


                {/* 🕸️ REAL-TIME ENGINE RADAR */}
                <div className="engine-radar-container mt-2">
                    <svg viewBox="0 0 100 100" className="engine-radar-svg">
                        {/* Background Circles */}
                        <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(0,0,0,0.05)" strokeWidth="0.5" />
                        <circle cx="50" cy="50" r="20" fill="none" stroke="rgba(0,0,0,0.05)" strokeWidth="0.5" />
                        
                        {/* Axis Lines */}
                        <line x1="50" y1="10" x2="50" y2="90" stroke="rgba(0,0,0,0.1)" strokeWidth="0.5" />
                        <line x1="10" y1="50" x2="90" y2="50" stroke="rgba(0,0,0,0.1)" strokeWidth="0.5" />

                        {/* Labels */}
                        <text x="50" y="8" textAnchor="middle" className="radar-label">Rigidity (B1)</text>
                        <text x="92" y="35" textAnchor="start" className="radar-label">Velocity (B5)</text>
                        <text x="75" y="95" textAnchor="middle" className="radar-label">Agency (B4)</text>
                        <text x="25" y="95" textAnchor="middle" className="radar-label">Style (B3)</text>
                        <text x="8" y="35" textAnchor="end" className="radar-label">Empathy (B2)</text>

                        {/* The Active Shape (Pentagon) */}
                        {(() => {
                            const size = 35;
                            const center = 50;
                            
                            // Pentagon Angles (in radians)
                            const angles = [
                                -Math.PI / 2,           // Top (Rigidity)
                                -Math.PI / 2 + (2 * Math.PI / 5), // Top Right (Velocity)
                                -Math.PI / 2 + (4 * Math.PI / 5), // Bottom Right (Agency)
                                -Math.PI / 2 + (6 * Math.PI / 5), // Bottom Left (Style)
                                -Math.PI / 2 + (8 * Math.PI / 5)  // Top Left (Empathy)
                            ];

                            // Map weights to points
                            const values = [
                                weights.masteryWeight,     // B1
                                weights.loopWeight * 5,    // B5 (Boosted visibility)
                                weights.difficultyWeight * 2, // B4
                                weights.strategyWeight * 1.5, // B3
                                weights.confusionWeight    // B2
                            ];

                            const points = angles.map((angle, i) => {
                                const r = values[i] * size;
                                return {
                                    x: center + r * Math.PI * Math.cos(angle) / 3, // Normalized scaling
                                    y: center + r * Math.PI * Math.sin(angle) / 3
                                };
                            });
                            
                            // Ensure points are actually at least at center if 0
                            const validPoints = points.map(p => ({
                                x: isNaN(p.x) ? center : p.x,
                                y: isNaN(p.y) ? center : p.y
                            }));

                            const path = `M ${validPoints[0].x} ${validPoints[0].y} L ${validPoints[1].x} ${validPoints[1].y} L ${validPoints[2].x} ${validPoints[2].y} L ${validPoints[3].x} ${validPoints[3].y} L ${validPoints[4].x} ${validPoints[4].y} Z`;
                            
                            return (
                                <g>
                                    <path d={path} className="radar-polygon" />
                                    {validPoints.map((p, i) => (
                                        <circle key={i} cx={p.x} cy={p.y} r="2" fill={['#3b82f6', '#10b981', '#6366f1', '#f59e0b', '#ec4899'][i]} />
                                    ))}
                                </g>
                            );
                        })()}
                    </svg>
                </div>


                {/* 🧠 AI PERSONALITY INSIGHTS */}
                <div className="personality-insight-panel mt-6">
                    <h4 className="flex items-center gap-2 text-indigo-400">
                        <span className="material-symbols-outlined">psychology_alt</span>
                        Pedagogical Personality
                    </h4>

                    {(() => {
                        const { masteryWeight, confusionWeight, strategyWeight } = weights;
                        let persona = { title: "Balanced Mentor", color: "#6366f1", desc: "A standard blend of mastery verification and comfort." };
                        
                        if (masteryWeight > 0.7) {
                            persona = { title: "Rigorous Architect", color: "#3b82f6", desc: "Strict gatekeeping. Multi-style validation is mandatory before unlocking next topics." };
                        } else if (confusionWeight > 0.6) {
                            persona = { title: "Empathic Guide", color: "#ec4899", desc: "Highly sensitive to friction. Aggressive content pivots at the first sign of struggle." };
                        } else if (strategyWeight > 0.5) {
                            persona = { title: "Strategic Strategist", color: "#10b981", desc: "Prioritizes path diversity. Encourages exploring multiple viewpoints over repetitive drilling." };
                        } else if (masteryWeight < 0.2 && confusionWeight < 0.2) {
                            persona = { title: "Speedster Shell", color: "#f59e0b", desc: "Low friction. Permissive progression. High risk of superficial learning." };
                        }

                        return (
                            <div className="persona-display mt-2 p-3 rounded-xl bg-opacity-5 border border-white border-opacity-10" style={{ backgroundColor: `${persona.color}10` }}>
                                <div className="flex justify-between items-center">
                                    <span className="font-bold underline decoration-2 underline-offset-4" style={{ color: persona.color }}>{persona.title}</span>
                                    <span className="material-symbols-outlined opacity-30">verified_user</span>
                                </div>
                                <p className="text-[0.7rem] opacity-70 mt-2 italic leading-relaxed">
                                    "{persona.desc}"
                                </p>
                            </div>
                        );
                    })()}


                </div>

                <div className="simulation-triggers mt-4 flex flex-col gap-2">
                    <span className="text-[0.65rem] opacity-50 uppercase tracking-widest font-bold">Live Simulation Triggers</span>
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                            className="btn-sim success" 
                            onClick={() => triggerSimulation('SUCCESS')}
                        >
                            <span className="material-symbols-outlined">check_circle</span>
                            Simulate Success
                        </button>
                        <button 
                            className="btn-sim failure"
                            onClick={() => triggerSimulation('FAILURE')}
                        >
                            <span className="material-symbols-outlined">error</span>
                            Simulate Failure
                        </button>
                    </div>
                    <button 
                        className="btn-sim skimmer w-full"
                        onClick={() => triggerSimulation('SKIM')}
                    >
                        <span className="material-symbols-outlined">bolt</span>
                        Simulate Skimming (Speed Run)
                    </button>
                </div>

        <RewardVitals targetTopicId={simTarget?.topicId} />
      </div>
    );
};


export default EngineTuner;

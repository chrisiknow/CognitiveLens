import { useState, useEffect } from 'react'
import axios from 'axios'
import './index.css'

// ── Icons ────────────────────────────────────────────────────────────────────

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
      <path d="M13.5 10.5A6.5 6.5 0 015.5 2.5a6.5 6.5 0 108 8z"
        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
      {[[8,1,8,3],[8,13,8,15],[1,8,3,8],[13,8,15,8],[3.2,3.2,4.6,4.6],[11.4,11.4,12.8,12.8],[12.8,3.2,11.4,4.6],[4.6,11.4,3.2,12.8]].map(([x1,y1,x2,y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      ))}
    </svg>
  )
}

// ── Tiny helpers ────────────────────────────────────────────────────────────

function Label({ children }) {
  return <p className="section-label">{children}</p>
}

function Bullet({ children, color }) {
  return (
    <div className="bullet-item">
      <span className="bullet-dot" style={color ? { color } : undefined}>·</span>
      <span>{children}</span>
    </div>
  )
}

function EmptyState({ icon, text }) {
  return (
    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}>
      <div style={{ fontSize: 28, marginBottom: 10 }}>{icon}</div>
      <p style={{ fontSize: 13, lineHeight: 1.6, margin: 0 }}>{text}</p>
    </div>
  )
}

// ── Main App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [notesText, setNotesText]   = useState('')
  const [generated, setGenerated]   = useState(null)
  const [mySummary, setMySummary]   = useState('')
  const [aiSummary, setAiSummary]   = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isGenSummary, setIsGenSummary] = useState(false)
  const [error, setError]           = useState(null)
  const [isDark, setIsDark]         = useState(false)
  const [sensorData, setSensorData] = useState(null)
  const [isScanning, setIsScanning] = useState(false)

  useEffect(() => {
    async function fetchSensor() {
      try {
        const { data } = await axios.get('/api/sensor-data')
        setSensorData(data)
      } catch {
        // no data yet — keep null
      }
    }
    fetchSensor()
    const id = setInterval(fetchSensor, 30000)
    return () => clearInterval(id)
  }, [])

  async function handleScanNow() {
    if (isScanning) return
    setIsScanning(true)
    try {
      // POST to Pi directly (proxied via /pi → raspberrypi.local:8001)
      // Blocks until the Pi finishes the full scan (~10-15s)
      await axios.post('/pi/scan', {}, { timeout: 60000 })
      // Pi has already posted fresh data to the Mac backend — fetch it now
      const { data } = await axios.get('/api/sensor-data')
      setSensorData(data)
    } catch (err) {
      console.error('Scan failed:', err)
    } finally {
      setIsScanning(false)
    }
  }

  function toggleDark() {
    const next = !isDark
    setIsDark(next)
    document.documentElement.classList.toggle('dark', next)
  }

  async function handleGenerate() {
    if (!notesText.trim() || isGenerating) return
    setIsGenerating(true)
    setError(null)
    try {
      const { data } = await axios.post('/api/generate', { notes_text: notesText })
      setGenerated(data)
      setAiSummary(null)
    } catch {
      setError('Could not reach the backend. Make sure it is running on port 8000.')
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleAiSummary() {
    if (!notesText.trim() || isGenSummary) return
    setIsGenSummary(true)
    setError(null)
    try {
      const { data } = await axios.post('/api/ai_summary', { notes_text: notesText })
      setAiSummary(data)
    } catch {
      setError('Could not generate AI summary.')
    } finally {
      setIsGenSummary(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 60 }}>

      {/* ── Header ─────────────────────────────────────────────────── */}
      <header
        className="glass-header"
        style={{ position: 'sticky', top: 0, zIndex: 100, padding: '13px 32px' }}
      >
        <div style={{
          maxWidth: 1200, margin: '0 auto',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 30, height: 30, borderRadius: 9,
              background: 'linear-gradient(135deg, #0071e3 0%, #34aadc 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(0, 113, 227, 0.3)',
            }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="6.5" cy="6.5" r="4" stroke="white" strokeWidth="1.6" />
                <line x1="9.5" y1="9.5" x2="14" y2="14" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
            <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
              CognitiveLens
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '-0.01em' }}>
              Cornell Notes Dashboard
            </span>
            <button
              className="btn-toggle"
              onClick={toggleDark}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>
      </header>

      {/* ── Page body ──────────────────────────────────────────────── */}
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '28px 32px' }}>

        {/* Error banner */}
        {error && (
          <div className="fade-in" style={{
            background: 'var(--error-bg)',
            border: '1px solid var(--error-border)',
            borderRadius: 12, padding: '11px 16px', marginBottom: 20,
            fontSize: 13, color: 'var(--error-text)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--error-text)', fontSize: 18, lineHeight: 1 }}
            >×</button>
          </div>
        )}

        {/* Two-column grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 288px', gap: 20, alignItems: 'start' }}>

          {/* ── LEFT COLUMN ─────────────────────────────────────────── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* Raw Notes */}
            <div className="glass-card" style={{ padding: 24 }}>
              <Label>Input</Label>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h2 className="section-title">Raw Notes</h2>
                <button
                  className="btn-primary"
                  onClick={handleGenerate}
                  disabled={isGenerating || !notesText.trim()}
                >
                  {isGenerating
                    ? <><span className="spinner" />Analyzing…</>
                    : 'Generate Cornell Notes'}
                </button>
              </div>
              <textarea
                className="notes-textarea"
                rows={7}
                value={notesText}
                onChange={e => setNotesText(e.target.value)}
                placeholder="Paste or type your raw notes here…"
              />
            </div>

            {/* Cornell Notes */}
            <div className="glass-card" style={{ padding: 24 }}>
              <Label>Cornell Format</Label>
              <h2 className="section-title" style={{ marginBottom: 18 }}>Cornell Notes</h2>

              {!generated ? (
                <EmptyState icon="✦" text="Generate your notes above to see the Cornell structure" />
              ) : (
                <div className="fade-in" style={{ display: 'flex', gap: 0 }}>
                  <div style={{ width: 196, flexShrink: 0, paddingRight: 20 }}>
                    <Label>Cues & Questions</Label>
                    {generated.cues.map((cue, i) => (
                      <div key={i} className="cue-item">{cue}</div>
                    ))}
                  </div>
                  <div className="cornell-divider" />
                  <div style={{ flex: 1, paddingLeft: 20 }}>
                    <Label>Notes</Label>
                    {generated.cornell_notes.map((note, i) => (
                      <Bullet key={i}>{note}</Bullet>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* My Summary */}
            <div className="glass-card" style={{ padding: 24 }}>
              <Label>Your Work</Label>
              <h2 className="section-title" style={{ marginBottom: 4 }}>My Summary</h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14, letterSpacing: '-0.01em' }}>
                Write your own summary — this is how learning happens.
              </p>
              <textarea
                className="notes-textarea"
                rows={5}
                value={mySummary}
                onChange={e => setMySummary(e.target.value)}
                placeholder="Summarize the key ideas in your own words…"
              />
            </div>

            {/* AI Summary */}
            <div className="glass-card" style={{ padding: 24 }}>
              <Label>Reflection</Label>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <div>
                  <h2 className="section-title">AI Summary</h2>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Compare with your own summary</p>
                </div>
                <button
                  className="btn-secondary"
                  onClick={handleAiSummary}
                  disabled={isGenSummary || !notesText.trim()}
                >
                  {isGenSummary
                    ? <><span className="spinner spinner-blue" />Generating…</>
                    : 'Generate AI Summary'}
                </button>
              </div>

              {!aiSummary ? (
                <div style={{
                  background: 'var(--empty-bg)', border: '1px dashed var(--empty-border)',
                  borderRadius: 12, padding: 20, textAlign: 'center',
                  color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.6,
                }}>
                  Click "Generate AI Summary" to see an AI-generated summary and what you might have missed.
                </div>
              ) : (
                <div className="fade-in">
                  <p style={{ fontSize: 14, color: 'var(--text-body)', lineHeight: 1.75, marginBottom: 16 }}>
                    {aiSummary.ai_summary}
                  </p>
                  {aiSummary.missed && aiSummary.missed.length > 0 && (
                    <div style={{
                      background: 'rgba(255, 149, 0, 0.06)',
                      border: '1px solid rgba(255, 149, 0, 0.22)',
                      borderRadius: 12, padding: '14px 16px',
                    }}>
                      <p style={{
                        fontSize: 10.5, fontWeight: 600, letterSpacing: '0.08em',
                        textTransform: 'uppercase', color: '#d97706', marginBottom: 10,
                      }}>
                        What you might have missed
                      </p>
                      {aiSummary.missed.map((m, i) => (
                        <Bullet key={i} color="#d97706">{m}</Bullet>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>{/* end left column */}

          {/* ── RIGHT COLUMN: Study Support ─────────────────────────── */}
          <div style={{ position: 'sticky', top: 76, display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* Study Space Monitor */}
            <div className="glass-card" style={{ padding: 24 }}>
              <Label>Live · Raspberry Pi</Label>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h2 className="section-title" style={{ margin: 0 }}>Study Space Monitor</h2>
                <button
                  className="btn-secondary"
                  onClick={handleScanNow}
                  disabled={isScanning}
                  style={{ fontSize: 12, padding: '5px 12px' }}
                >
                  {isScanning ? <><span className="spinner spinner-blue" />Scanning…</> : 'Scan Now'}
                </button>
              </div>
              {!sensorData ? (
                <EmptyState icon="⬡" text="Waiting for sensor data from Raspberry Pi…" />
              ) : (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

                  {/* Overall score */}
                  <div style={{ textAlign: 'center', padding: '10px 0 6px' }}>
                    <div style={{
                      fontSize: 36, fontWeight: 700, letterSpacing: '-0.04em',
                      color: sensorData.overall_score >= 7 ? '#28a745'
                           : sensorData.overall_score >= 4 ? '#d97706' : '#dc3545',
                    }}>
                      {sensorData.overall_score}<span style={{ fontSize: 16, fontWeight: 400, color: 'var(--text-muted)' }}>/10</span>
                    </div>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0', letterSpacing: '-0.01em' }}>
                      Overall Study Space Score
                    </p>
                  </div>

                  <div style={{ borderTop: '1px solid var(--separator)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {[
                      { label: 'eCO₂', value: `${sensorData.eco2} ppm` },
                      { label: 'TVOC', value: `${sensorData.tvoc} ppb` },
                      { label: 'Air Quality (AQI)', value: ['', 'Excellent', 'Good', 'Moderate', 'Poor', 'Unhealthy'][sensorData.aqi] ?? sensorData.aqi },
                      { label: 'Clutter Score', value: `${sensorData.clutter_score}/10` },
                    ].map(({ label, value }) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
                        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{value}</span>
                      </div>
                    ))}
                  </div>

                  {sensorData.clutter_reason && (
                    <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.55, margin: 0, fontStyle: 'italic' }}>
                      "{sensorData.clutter_reason}"
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="glass-card" style={{ padding: 24 }}>
              <Label>AI-Powered</Label>
              <h2 className="section-title" style={{ marginBottom: 20 }}>Study Support</h2>

              {!generated ? (
                <EmptyState
                  icon="◈"
                  text="Generate your notes to unlock personalized study support"
                />
              ) : (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>

                  {/* Recommendations */}
                  <div>
                    <p style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0071e3', marginBottom: 10 }}>
                      Study Recommendations
                    </p>
                    {generated.study_recommendations.map((r, i) => (
                      <div key={i} style={{
                        fontSize: 13, color: 'var(--text-body)', lineHeight: 1.55,
                        display: 'flex', gap: 9, padding: '7px 0',
                        borderBottom: i < generated.study_recommendations.length - 1
                          ? '1px solid var(--separator)' : 'none',
                      }}>
                        <span style={{ color: '#0071e3', fontWeight: 600, flexShrink: 0 }}>{i + 1}.</span>
                        {r}
                      </div>
                    ))}
                  </div>

                  {/* Practice Questions */}
                  <div>
                    <p style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#28a745', marginBottom: 10 }}>
                      Practice Questions
                    </p>
                    {generated.practice_questions.map((q, i) => (
                      <div key={i} style={{
                        fontSize: 13, color: 'var(--text-body)',
                        background: 'var(--pq-bg)',
                        border: '1px solid var(--pq-border)',
                        borderRadius: 10, padding: '10px 12px',
                        marginBottom: 8, lineHeight: 1.55,
                      }}>
                        {q}
                      </div>
                    ))}
                  </div>

                  {/* Future Topics */}
                  <div>
                    <p style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#7c3aed', marginBottom: 10 }}>
                      Explore Next
                    </p>
                    {generated.future_topics.map((t, i) => (
                      <div key={i} style={{
                        fontSize: 13, color: 'var(--future-text)',
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '7px 0',
                        borderBottom: i < generated.future_topics.length - 1
                          ? '1px solid var(--future-border)' : 'none',
                      }}>
                        <span style={{ color: '#7c3aed', fontSize: 11 }}>→</span>
                        {t}
                      </div>
                    ))}
                  </div>

                </div>
              )}
            </div>
          </div>{/* end right column */}

        </div>{/* end grid */}
      </div>
    </div>
  )
}

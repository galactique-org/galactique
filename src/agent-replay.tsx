import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Boxes,
  Building2,
  FileSearch,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import type { Recording } from '../shared/agent-recordings'
import { Modal } from './common'
import './agent-replay.css'

const icons = { launch: Building2, checkout: FileSearch, licenses: Boxes, reply: Mail }
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Render only the captured text. A replay never enters the Agent conversation or submit path.
export function AgentReplay({ recordings }: { recordings: Recording[] }) {
  const [index, select] = useState(0)
  const [stage, reveal] = useState(() => (reducedMotion() ? 2 : 0))
  const [paused, pause] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const answer = useRef<HTMLDivElement>(null)
  const current = recordings[index]
  const done = stage === 2

  function start(next: number, replay = false) {
    select(next)
    reveal(!replay && reducedMotion() ? 2 : 0)
    pause(false)
    body.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    // With little space, make the start of the answer visible without scrolling past it.
    if (!done || !answer.current || !body.current) return
    const panel = body.current
    const offset = answer.current.getBoundingClientRect().top - panel.getBoundingClientRect().top
    if (offset > panel.clientHeight - 70) panel.scrollTop += offset - 12
  }, [done, index])
  useEffect(() => {
    if (paused || done) return
    const timer = setTimeout(() => reveal(stage + 1), stage === 0 ? 1250 : 1850)
    return () => clearTimeout(timer)
  }, [index, paused, done, stage])
  useEffect(() => {
    function onVisibility() {
      if (document.hidden) pause(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  return (
    <Modal wide title="Recorded AI demos">
      <div className="replayMenu" role="group" aria-label="Choose an example">
        {recordings.map(({ id, title }, i) => {
          const Icon = icons[id]
          return (
            <button
              key={id}
              aria-pressed={index === i}
              onClick={() => {
                if (index !== i) start(i)
              }}
            >
              <Icon size={17} />
              {title}
            </button>
          )
        })}
      </div>
      <div
        className="replayBody"
        ref={body}
        tabIndex={0}
        role="region"
        aria-label="Recording transcript"
      >
        <div className="replayPrompt" key={current.id}>
          {current.question}
        </div>
        <div className="replayLine">
          <Sparkles size={17} />
          Galactique Agent
          <span>{current.lookups} recorded lookups</span>
        </div>
        <div className="replayFindings">
          {current.findings.map((f) => (
            <div key={f.label}>
              <span>{f.label}</span>
              <strong>{stage ? f.value : '…'}</strong>
              {f.record && <code>{f.record}</code>}
            </div>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          {done && (
            <div className="replayResult" ref={answer}>
              <p>{current.answer}</p>
              {current.workflow && (
                <div className="replayPlan">
                  <h3>Proposed workflow · Unpublished</h3>
                  <div className="replaySteps">
                    {[...current.workflow.parallel, current.workflow.final].map(
                      ({ title, group }, i) => (
                        <div key={title}>
                          {i === 2 && <ArrowDown size={16} aria-label="After both tasks" />}
                          <strong>{title}</strong>
                          <span>{group}</span>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              )}
              {current.draft && (
                <div className="replayPlan">
                  <h3>Customer reply · Unsent draft</h3>
                  <p>{current.draft}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="replayFooter">
        <span>Recorded with fictional Harbor data. No live AI calls or changes to your demo.</span>
        <button className="btn" onClick={() => (done ? start(index, true) : pause(!paused))}>
          {done ? (
            <>
              <RotateCcw /> Replay
            </>
          ) : paused ? (
            <>
              <Play /> Resume
            </>
          ) : (
            <>
              <Pause /> Pause
            </>
          )}
        </button>
        <button
          className="btn primary"
          onClick={() => (done ? start((index + 1) % recordings.length) : reveal(2))}
        >
          {done ? 'Next demo' : 'Show answer'} <ArrowRight />
        </button>
      </div>
    </Modal>
  )
}

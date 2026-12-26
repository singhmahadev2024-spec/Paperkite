import { useState } from 'react'
import { Kit } from './Kit'
import { useStore } from './store'

const SLIDES = [
  ['Meet Kit', 'Paperkite turns paper into tidy PDFs. Kit is here with hints along the way.'],
  ['Scan or import', 'Point the camera at a page and hold still, or bring in photos you already have.'],
  ['Find it again', 'Folders, tags and search across the words on your pages keep things close.'],
  ['Stays with you', 'Your files are processed and stored on this device. Export the ones you want to keep safe.'],
] as const

export function Onboarding() {
  const { change } = useStore()
  const [i, setI] = useState(0)
  const done = () => change(s => ({ ...s, settings: { ...s.settings, onboarded: true } }))
  return <main className="onboarding">
    <Kit size={140} />
    <h1>{SLIDES[i][0]}</h1><p>{SLIDES[i][1]}</p>
    <p aria-label={`Step ${i + 1} of ${SLIDES.length}`}>{SLIDES.map((_, k) => k === i ? '●' : '○').join(' ')}</p>
    <div className="actions"><button onClick={done}>Skip</button>{i > 0 && <button onClick={() => setI(i - 1)}>Back</button>}
      <button className="primary" onClick={() => i === SLIDES.length - 1 ? done() : setI(i + 1)}>{i === SLIDES.length - 1 ? 'Get started' : 'Next'}</button></div>
  </main>
}

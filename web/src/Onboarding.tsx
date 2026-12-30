import { t } from './i18n'
import { useState } from 'react'
import { Kit } from './Kit'
import { useStore } from './store'
import { LANGUAGES } from './i18n'
import type { Lang } from './i18n'

const SLIDES = [
  ['Meet Kit', 'Paperkite turns paper into tidy PDFs. Kit is here with hints along the way.'],
  ['Scan or import', 'Point the camera at a page and hold still, or bring in photos you already have.'],
  ['Find it again', 'Folders, tags and search across the words on your pages keep things close.'],
  ['Your language', 'You can change this later in Settings.'],
  ['The camera', 'Scanning needs the camera. You can also import photos instead.'],
  ['Stays with you', 'Your files are processed and stored on this device. Export the ones you want to keep safe.'],
] as const

export function Onboarding() {
  const { state, change } = useStore()
  const [i, setI] = useState(0), [camera, setCamera] = useState('')
  const done = () => change(s => ({ ...s, settings: { ...s.settings, onboarded: true } }))
  return <main className="onboarding">
    <Kit size={140} />
    <h1>{t(SLIDES[i][0])}</h1><p>{t(SLIDES[i][1])}</p>
    {SLIDES[i][0] === 'Your language' && <label>App language / {t("Your language")}<select value={state.settings.lang} onChange={e => change(s => ({ ...s, settings: { ...s.settings, lang: e.target.value as Lang | 'system' } }))}>
      <option value="system">{t("Follow system")}</option>{LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>}
    {SLIDES[i][0] === 'The camera' && <><button onClick={() => Promise.resolve().then(() => navigator.mediaDevices.getUserMedia({ video: true })).then(s => { s.getTracks().forEach(x => x.stop()); setCamera(t("Camera allowed.")) }, () => setCamera(t("The camera was not allowed. You can allow it later.")))}>{t("Allow camera")}</button><p role="status">{camera}</p></>}
    <p aria-label={t("Step {0} of {1}", i + 1, SLIDES.length)}>{SLIDES.map((_, k) => k === i ? '●' : '○').join(' ')}</p>
    <div className="actions"><button onClick={done}>{t("Skip")}</button>{i > 0 && <button onClick={() => setI(i - 1)}>{t("Back")}</button>}
      <button className="primary" onClick={() => i === SLIDES.length - 1 ? done() : setI(i + 1)}>{i === SLIDES.length - 1 ? t("Get started") : t("Next")}</button></div>
  </main>
}

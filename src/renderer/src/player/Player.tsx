import { useEffect, useRef, useState } from 'react'
import { Slide } from '../shared/Slide'
import { Pings, usePings } from '../shared/Pings'
import { BandeauTour } from '../shared/BandeauTour'
import { DesSurTable } from '../shared/DesSurTable'
import { CartesCompetence } from '../shared/CartesCompetence'
import { montreLaCarte } from '@shared/scene'
import { FenetreChasseVue } from '../shared/chasse/FenetreChasse'
import type {
  CalqueBrouillard,
  DisplayState,
  Pointer,
  SlidePayload,
  Transition
} from '@shared/types'

/**
 * Fenêtre des joueurs. Elle ne décide de rien : elle reflète l'état
 * de diffusion envoyé par le processus principal.
 *
 * La bascule entre les deux emplacements de la régie se joue ici : l'ancienne
 * image reste dessous le temps que la nouvelle apparaisse par-dessus.
 */
export function Player(): JSX.Element {
  const [state, setState] = useState<DisplayState | null>(null)
  // Le pointeur arrive par son propre canal : il bouge trop vite pour
  // rediffuser tout l'état de la régie à chaque frémissement.
  const [pointer, setPointer] = useState<Pointer | null>(null)
  const ondes = usePings()
  const [under, setUnder] = useState<{ slide: SlidePayload; ms: number; mode: Transition; plan: boolean } | null>(
    null
  )
  const lastTransition = useRef(0)
  /* L'image d'avant était-elle un plan ? Le fond de ses bords reste le temps de l'enchaînement. */
  const etaitPlan = useRef(false)
  /*
   * Les murs et les lumières du lieu à l'antenne.
   *
   * La fenêtre des joueurs va les chercher elle-même : les faire voyager dans
   * l'état de diffusion l'alourdirait à chaque frémissement de pion, alors
   * qu'ils ne changent qu'entre deux scènes. On relit à chaque changement
   * d'état — le MJ vient peut-être de percer une porte.
   */
  const [calque, setCalque] = useState<CalqueBrouillard | null>(null)
  const placeId = state?.placeId ?? null
  useEffect(() => {
    let vivant = true
    if (placeId == null) {
      setCalque(null)
      return
    }
    void window.jdr.murs.calque(placeId).then((c) => {
      if (vivant) setCalque(c)
    })
    return () => {
      vivant = false
    }
    /* `calqueRev` avance dès qu'une lampe ou une porte change : c'est ce qui
       rallume la pièce chez les joueurs sans qu'on rediffuse la scène. */
  }, [placeId, state?.calqueRev, state?.slide, state?.pions])

  useEffect(() => {
    void window.jdr.display.state().then(setState)
    const offState = window.jdr.display.onState(setState)
    const offPointer = window.jdr.display.onPointer(setPointer)
    const offPing = window.jdr.display.onPing(ondes.ajouter)
    return () => {
      offState()
      offPointer()
      offPing()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tId = state?.transition?.id ?? 0
  useEffect(() => {
    const t = state?.transition
    if (!t || t.id === lastTransition.current) return
    lastTransition.current = t.id
    if (t.ms <= 0 || !state?.previous) {
      setUnder(null)
      return
    }
    setUnder({ slide: state.previous, ms: t.ms, mode: t.mode ?? 'fondu', plan: etaitPlan.current })
    const timer = setTimeout(() => setUnder(null), t.ms)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tId])

  const surCarte = state ? montreLaCarte(state.slide, state.carteDuLieu) : false
  /* Après l'effet de la bascule, qui lit encore la valeur d'avant. */
  useEffect(() => {
    etaitPlan.current = surCarte && placeId != null
  })

  return (
    <div className="pv-root">
      <div className="pv-stage">
        {state ? (
          <>
            {/* L'enchaînement se joue ici, et nulle part ailleurs : cette
                fenêtre est la seule à tenir les deux images en même temps.
                La manière vient de la régie ; les deux calques portent la
                même classe, chacun jouant sa moitié du mouvement. */}
            {under ? (
              <div
                className={`pv-under m-${under.mode}`}
                style={{ animationDuration: `${under.ms}ms` }}
              >
                <Slide slide={under.slide} animate={false} fondVoile={state.fondVoile} fondAutour={under.plan} />
              </div>
            ) : null}
            <div
              className={under ? `pv-over m-${under.mode}` : undefined}
              style={under ? { animationDuration: `${under.ms}ms` } : undefined}
              key={under ? lastTransition.current : 'live'}
            >
              <Slide
                slide={state.slide}
                animate={!under}
                /* Les pions et l'ombre du lieu ne vont que sur sa carte : une
                   lettre montrée par-dessus ne se couvre pas de ses jetons. */
                brouillard={surCarte ? calque : null}
                chasse={surCarte ? state.chasse : undefined}
                /* Plein jour : la carte entière, sans ombre ; les murs retiennent
                   toujours le pas, ils sont seulement tus. */
                ombre={state.vision !== 'jour'}
                jour={state.vision === 'jour'}
                pions={surCarte ? state.pions : undefined}
                pionSize={state.pionSize}
                focusPionId={state.focusPionId}
                pionEnJeuId={state.tour?.pionEnJeuId ?? null}
                pionLabels={state.pionLabels}
                pionPv={state.pionPv}
                fondVoile={state.fondVoile}
                horloge={state.horloge}
                // EN COMMENTAIRE — décompte de minuit (Nouvel An)
                // nouvelAn={state.nouvelAn}
                joueurs={state.joueurs}
                encart={state.encart}
                fenetres={state.fenetres}
                pointer={pointer}
              />
            </div>

            {/* Le livre, la planche ou le tarot que le MJ montre : une fenêtre par-dessus le plan. */}
            {state.fenetreChasse ? <FenetreChasseVue f={state.fenetreChasse} /> : null}

            {state.tour ? <BandeauTour tour={state.tour} /> : null}

            {/* Le QR d'appairage, par-dessus la scène. Il ne la remplace pas :
                on le tend le temps que chacun scanne, puis il s'efface. */}
            {/* Ce qu'un joueur montre du doigt depuis son téléphone. */}
            <Pings pings={ondes.pings} />

            {/* Les d20 lancés depuis un téléphone, au centre, jusqu'au « Vu » du MJ. */}
            {/* Les fiches compétence qu'un joueur montre, jusqu'à ce qu'il (ou le MJ) les retire. */}
            <CartesCompetence cartes={state.cartesCompetence ?? []} />
            <DesSurTable des={state.des ?? []} annonces={state.annoncesSm ?? []} />

            {state.qr ? (
              <div className="pv-qr">
                <div className="pv-qr-carte">
                  <span className="pv-qr-titre">Vos portables</span>
                  <img src={state.qr.dataUrl} alt="" />
                  <span className="pv-qr-url">{state.qr.url}</span>
                  <span className="pv-qr-note">
                    Scannez, puis choisissez votre nom. Une seule fois : votre téléphone s’en
                    souviendra.
                  </span>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="pv-idle">écran du maître</div>
        )}
      </div>
    </div>
  )
}

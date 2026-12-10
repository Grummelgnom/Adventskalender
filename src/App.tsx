/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Grid2x2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChristmasMusicPlayer } from './audio/christmasMusic';
import { getDoorContent, type DoorContent } from './calendar/adventData';
import {
  checkDoorUnlock,
  checkRiddleAnswer,
  formatGermanDate,
  getAvailableDoorCount,
  resolveActiveDate,
  toggleDoorState,
} from './calendar/adventLogic';
import {
  clearAdventProgress,
  loadAdventProgress,
  saveAdventProgress,
} from './calendar/adventStorage';
import { AdventTreeScene } from './scene/AdventTreeScene';

interface NoticeState {
  type: 'locked' | 'info';
  text: string;
}

function getInitialTestDate(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const datum = params.get('datum') || params.get('testDate');
  return datum || null;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<AdventTreeScene | null>(null);
  const musicRef = useRef<ChristmasMusicPlayer | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const [initialProgress] = useState(() => loadAdventProgress());
  const [openDoors, setOpenDoors] = useState<Set<number>>(
    () => new Set(initialProgress.openDoors),
  );
  const [solvedDoors, setSolvedDoors] = useState<Set<number>>(
    () => new Set(initialProgress.solvedDoors),
  );
  const [openedHistory, setOpenedHistory] = useState<Set<number>>(
    () => new Set(initialProgress.openedHistory),
  );
  const [activeDoor, setActiveDoor] = useState<DoorContent | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showDoorGrid, setShowDoorGrid] = useState(false);
  const [riddleState, setRiddleState] = useState<{
    door: DoorContent;
    focusCamera: boolean;
  } | null>(null);
  const [riddleFeedback, setRiddleFeedback] = useState<string | null>(null);
  const [rewardDoor, setRewardDoor] = useState<DoorContent | null>(null);
  const [audioLoadError, setAudioLoadError] = useState(false);

  const activeDate = useMemo(() => resolveActiveDate(getInitialTestDate()), []);
  const availableCount = useMemo(
    () => getAvailableDoorCount(activeDate),
    [activeDate],
  );

  // Halte aktuelle Referenzen für Event-Callbacks aus dem WebGL-Loop
  const activeDateRef = useRef(activeDate);
  activeDateRef.current = activeDate;
  const openDoorsRef = useRef(openDoors);
  openDoorsRef.current = openDoors;
  const solvedDoorsRef = useRef(solvedDoors);
  solvedDoorsRef.current = solvedDoors;
  const openedHistoryRef = useRef(openedHistory);
  openedHistoryRef.current = openedHistory;

  const showNotice = useCallback((type: NoticeState['type'], text: string) => {
    setNotice({ type, text });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3600);
  }, []);

  const openDoorNow = useCallback(
    (day: number, focusCamera: boolean, extraSolvedDay?: number) => {
      const result = toggleDoorState(
        openDoorsRef.current,
        day,
        activeDateRef.current,
      );
      if (result.action === 'locked') return;

      const nextSolved = new Set(solvedDoorsRef.current);
      if (extraSolvedDay !== undefined) {
        nextSolved.add(extraSolvedDay);
      }

      const nextHistory = new Set(openedHistoryRef.current);
      if (result.action === 'opened') {
        nextHistory.add(day);
      }

      setOpenDoors(result.nextOpenDoors);
      setOpenedHistory(nextHistory);
      openDoorsRef.current = result.nextOpenDoors;
      openedHistoryRef.current = nextHistory;
      solvedDoorsRef.current = nextSolved;

      saveAdventProgress({
        openDoors: Array.from(result.nextOpenDoors),
        solvedDoors: Array.from(nextSolved),
        openedHistory: Array.from(nextHistory),
      });

      const content = getDoorContent(day);
      if (result.action === 'opened') {
        setShowDoorGrid(false);
        musicRef.current?.playDoorOpenChime();
        setNotice(null);
        if (focusCamera) {
          sceneRef.current?.focusDoor(day);
        }
        if (content.reward) {
          setAudioLoadError(false);
          setRewardDoor(content);
          setActiveDoor(null);
        } else {
          setActiveDoor(content);
        }
      } else {
        setActiveDoor((prev) => (prev?.day === day ? null : prev));
        setRewardDoor((prev) => (prev?.day === day ? null : prev));
      }
    },
    [],
  );

  const handleDoorInteract = useCallback(
    (day: number, focusCamera = false) => {
      const currentDate = activeDateRef.current;
      const unlockStatus = checkDoorUnlock(day, currentDate);

      if (!unlockStatus.unlocked) {
        sceneRef.current?.triggerLockedWobble(day);
        musicRef.current?.playLockedFeedback();
        showNotice('locked', unlockStatus.message);
        return;
      }

      const content = getDoorContent(day);
      const isCurrentlyOpen = openDoorsRef.current.has(day);

      // Rätsel-Abfrage vor jedem Öffnen, falls für dieses Türchen hinterlegt
      if (!isCurrentlyOpen && content.riddle) {
        setShowDoorGrid(false);
        setRiddleFeedback(null);
        setRiddleState({ door: content, focusCamera });
        return;
      }

      openDoorNow(day, focusCamera);
    },
    [openDoorNow, showNotice],
  );

  const handleRiddleOptionSelect = (optionId: string) => {
    if (!riddleState?.door.riddle) return;
    const { door, focusCamera } = riddleState;
    const check = checkRiddleAnswer(
      optionId,
      door.riddle!.correctOptionId,
      door.riddle!.wrongHint,
    );

    if (!check.correct) {
      musicRef.current?.playLockedFeedback();
      setRiddleFeedback(check.feedback);
      return;
    }

    // Richtige Antwort: Rätsel schließen, als gelöst markieren, Tür in 3D öffnen & Belohnung zeigen
    setSolvedDoors((prev) => {
      const next = new Set(prev);
      next.add(door.day);
      return next;
    });
    setRiddleState(null);
    setRiddleFeedback(null);
    openDoorNow(door.day, focusCamera, door.day);
  };

  const handleDoorInteractRef = useRef(handleDoorInteract);
  handleDoorInteractRef.current = handleDoorInteract;

  // WebGL-Szene und Spieluhr genau einmal initialisieren
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const music = new ChristmasMusicPlayer();
    musicRef.current = music;
    music.start();

    const treeScene = new AdventTreeScene(container, {
      onDoorClick: (day) => handleDoorInteractRef.current(day, false),
      onDoorHover: (day) => setHoveredDay(day),
    });
    sceneRef.current = treeScene;
    treeScene.syncOpenDoors(openDoorsRef.current, true);

    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      treeScene.dispose();
      sceneRef.current = null;
      music.dispose();
      musicRef.current = null;
    };
  }, []);

  // Synchronisiere geöffnete Türchen mit der 3D-Szene
  useEffect(() => {
    sceneRef.current?.syncOpenDoors(openDoors);
  }, [openDoors]);

  // Beim Start sicherstellen, dass gespeicherte Türchen zum aktuellen Kalendertag passen
  useEffect(() => {
    setOpenDoors((prev) => {
      let changed = false;
      const filtered = new Set<number>();
      for (const day of prev) {
        if (checkDoorUnlock(day, activeDate).unlocked) {
          filtered.add(day);
        } else {
          changed = true;
        }
      }
      return changed ? filtered : prev;
    });
  }, [activeDate]);

  // Tastenkürzel 'H' für Zen-Modus (Steuerung ein-/ausblenden)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    musicRef.current?.setMuted(nextMuted);
  };

  const handleCloseAll = () => {
    const empty = new Set<number>();
    setOpenDoors(empty);
    openDoorsRef.current = empty;
    setActiveDoor(null);
    setRewardDoor(null);
    setRiddleState(null);
    musicRef.current?.setTemporarilyPaused(false);
    saveAdventProgress({
      openDoors: [],
      solvedDoors: Array.from(solvedDoorsRef.current),
      openedHistory: Array.from(openedHistoryRef.current),
    });
  };

  const handleResetProgress = () => {
    const empty = new Set<number>();
    setOpenDoors(empty);
    setSolvedDoors(empty);
    setOpenedHistory(empty);
    openDoorsRef.current = empty;
    solvedDoorsRef.current = empty;
    openedHistoryRef.current = empty;
    setActiveDoor(null);
    setRewardDoor(null);
    setRiddleState(null);
    setRiddleFeedback(null);
    setShowDoorGrid(false);
    musicRef.current?.setTemporarilyPaused(false);
    clearAdventProgress();
    showNotice('info', 'Fortschritt & Speicher zurückgesetzt.');
  };

  const hoveredStatus = useMemo(() => {
    if (hoveredDay === null) return null;
    const status = checkDoorUnlock(hoveredDay, activeDate);
    const isOpen = openDoors.has(hoveredDay);
    return {
      day: hoveredDay,
      unlocked: status.unlocked,
      isOpen,
    };
  }, [hoveredDay, activeDate, openDoors]);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#091326] text-[#f5efe6]"
      data-open-count={openDoors.size}
      data-available-count={availableCount}
      data-muted={muted ? 'true' : 'false'}
    >
      {/* Isolierter WebGL-Canvas-Container */}
      <div
        ref={mountRef}
        data-testid="advent-canvas"
        className="absolute inset-0 w-full h-full"
        aria-label="Interaktiver 3D-Weihnachtsbaum mit 24 Türchen"
      />

      {/* Festlich geschmückte Kopfzeile mittig über der Szene */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-10 flex justify-center px-3.5 pt-2 sm:px-7 sm:pt-2.5">
        <div className="pointer-events-auto flex max-w-[min(820px,94vw)] flex-col items-center text-center">
          <svg
            className="mb-[-2px] h-5 w-[min(460px,86vw)] overflow-visible pointer-events-none sm:h-6 sm:w-[min(560px,76vw)] drop-shadow-[0_2px_6px_rgba(4,9,20,0.75)]"
            viewBox="0 0 640 32"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="tinsel-gold-app" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#e5b84b" />
                <stop offset="25%" stopColor="#fff0b3" />
                <stop offset="50%" stopColor="#f4c767" />
                <stop offset="75%" stopColor="#ffe7a3" />
                <stop offset="100%" stopColor="#e5b84b" />
              </linearGradient>
              <linearGradient id="lametta-silver-app" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff6d6" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#e2e8f0" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#f4c767" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <path d="M 14 23 Q 320 0 626 23" stroke="#195937" strokeWidth="5.2" strokeLinecap="round" />
            <path d="M 14 23 Q 320 0 626 23" stroke="#2a7a4f" strokeWidth="2.4" strokeDasharray="4 7" strokeLinecap="round" />
            <path d="M 20 24 Q 320 2 620 24" stroke="url(#tinsel-gold-app)" strokeWidth="1.6" strokeLinecap="round" />
            <g stroke="url(#lametta-silver-app)" strokeWidth="1.45" strokeLinecap="round">
              <line className="lametta-strand" x1="18" y1="23" x2="15" y2="40" />
              <line className="lametta-strand lametta-strand--alt" x1="28" y1="22" x2="26" y2="37" />
              <line className="lametta-strand" x1="38" y1="21" x2="39" y2="39" />
              <line className="lametta-strand lametta-strand--alt" x1="50" y1="20" x2="48" y2="34" />
              <line className="lametta-strand" x1="62" y1="19" x2="63" y2="35" />
              <line className="lametta-strand lametta-strand--alt" x1="78" y1="17" x2="77" y2="31" />
              <line className="lametta-strand" x1="98" y1="16" x2="96" y2="27" />
              <line className="lametta-strand lametta-strand--alt" x1="126" y1="14" x2="127" y2="24" />
              <line className="lametta-strand" x1="162" y1="13" x2="161" y2="21" />
              <line className="lametta-strand lametta-strand--alt" x1="478" y1="13" x2="479" y2="21" />
              <line className="lametta-strand" x1="514" y1="14" x2="513" y2="24" />
              <line className="lametta-strand lametta-strand--alt" x1="542" y1="16" x2="544" y2="27" />
              <line className="lametta-strand" x1="562" y1="17" x2="563" y2="31" />
              <line className="lametta-strand lametta-strand--alt" x1="578" y1="19" x2="577" y2="35" />
              <line className="lametta-strand" x1="590" y1="20" x2="592" y2="34" />
              <line className="lametta-strand lametta-strand--alt" x1="602" y1="21" x2="601" y2="39" />
              <line className="lametta-strand" x1="612" y1="22" x2="614" y2="37" />
              <line className="lametta-strand lametta-strand--alt" x1="622" y1="23" x2="625" y2="40" />
            </g>
            <circle cx="48" cy="22" r="3.4" fill="#e64856" />
            <circle cx="114" cy="17" r="3.1" fill="#fbd369" />
            <circle cx="204" cy="14" r="3.2" fill="#e64856" />
            <path d="M 320 4 L 322.1 9.4 L 327.6 11.5 L 322.1 13.6 L 320 19 L 317.9 13.6 L 312.4 11.5 L 317.9 9.4 Z" fill="#ffe794" />
            <circle cx="436" cy="14" r="3.2" fill="#e64856" />
            <circle cx="526" cy="17" r="3.1" fill="#fbd369" />
            <circle cx="592" cy="22" r="3.4" fill="#e64856" />
          </svg>

          <h1 className="font-display text-balance text-xl sm:text-[1.72rem] lg:text-[2rem] font-bold tracking-[0.01em] leading-[1.15] text-[#ffe38e]">
            {['Rumpelqueens', 'Adventskalender', '2026'].map((word, wIdx, arr) => {
              const offset = arr
                .slice(0, wIdx)
                .reduce((sum, w) => sum + w.length, 0);
              return (
                <Fragment key={word}>
                  <span className="inline-block whitespace-nowrap">
                    {word.split('').map((ch, cIdx) => (
                      <span
                        key={`${wIdx}-${cIdx}`}
                        className="title-char"
                        style={{ animationDelay: `${(offset + cIdx) * -0.24}s` }}
                      >
                        {ch}
                      </span>
                    ))}
                  </span>
                  {wIdx < arr.length - 1 ? ' ' : ''}
                </Fragment>
              );
            })}
          </h1>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs sm:text-sm font-medium text-[#d7e3f7]">
            <span className="font-semibold text-[#f6cf78]">
              {formatGermanDate(activeDate)}
            </span>
            <span aria-hidden="true" className="text-[0.72rem] text-[#f4c767]/75">
              ✦
            </span>
            <span className="tabular-nums font-semibold text-[#9beec3]">
              {openDoors.size} von 24 geöffnet
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[0.72rem] text-[#f4c767]/75">
              ✦
            </span>
            <span className="text-[#d4e2f8]">Drehen &amp; Zoomen mit der Maus</span>
          </div>
        </div>

        {/* Dezenter Hover-Hinweis oben rechts */}
        {hoveredStatus && (
          <div
            role="status"
            className="pointer-events-none absolute top-20 right-3 sm:top-4 sm:right-6 rounded-lg border border-[#e7c172]/30 bg-[#0b1529]/90 px-3.5 py-2 text-xs text-[#fdf6e7]"
          >
            <span className="font-semibold text-[#f4c767]">
              Türchen {hoveredStatus.day}
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#7f93b8]">
              ·
            </span>
            <span>
              {!hoveredStatus.unlocked
                ? `Gesperrt bis ${hoveredStatus.day}. Dez`
                : hoveredStatus.isOpen
                  ? 'Klicken zum Schließen'
                  : 'Klicken zum Öffnen'}
            </span>
          </div>
        )}
      </header>

      {/* Dezenter Hinweis bei zukünftiger Tür ("Noch ein bisschen Geduld!") */}
      {notice && (
        <div
          role="alert"
          data-testid="door-notice"
          className="pointer-events-none absolute top-24 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-[#e7c172]/45 bg-[#111e38]/95 px-4 py-2.5 text-center text-sm font-medium text-[#fdf6e7] shadow-lg"
        >
          {notice.text}
        </div>
      )}

      {/* Modales Rätsel-Fenster vor dem Öffnen (z.B. Türchen 1) */}
      {riddleState?.door.riddle && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#040914]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="riddle-modal-title"
          data-testid="riddle-modal"
        >
          <div className="w-[min(460px,94vw)] rounded-xl border border-[#e7c172]/50 bg-[#0b1529] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#f4c767]">
                  Türchen {riddleState.door.day} · Weihnachtsrätsel
                </p>
                <h2
                  id="riddle-modal-title"
                  className="font-display mt-0.5 text-2xl font-semibold text-[#fdf6e7]"
                >
                  Kleines Rätsel vor dem Öffnen
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRiddleState(null);
                  setRiddleFeedback(null);
                }}
                aria-label="Rätsel schließen"
                className="rounded-md p-1.5 text-[#a9bad6] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#f4c767]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#e8eef8]">
              {riddleState.door.riddle.question}
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {riddleState.door.riddle.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleRiddleOptionSelect(opt.id)}
                  className="w-full rounded-lg border border-white/15 bg-[#142442] px-4 py-3 text-left text-sm font-medium text-[#fdf6e7] transition-colors hover:border-[#f4c767]/70 hover:bg-[#1a2f56] focus-visible:outline-2 focus-visible:outline-[#f4c767]"
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {riddleFeedback && (
              <p
                role="alert"
                data-testid="riddle-feedback"
                className="mt-3.5 rounded-lg border border-[#e07b7b]/40 bg-[#4a1822]/75 px-3.5 py-2 text-sm font-medium text-[#ffdada]"
              >
                {riddleFeedback}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Belohnungs-Fenster nach gelöstem Rätsel (mit HTML5-Audio-Player & Weihnachtsgruß) */}
      {rewardDoor?.reward && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#040914]/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reward-modal-title"
          data-testid="reward-modal"
        >
          <div className="w-[min(480px,94vw)] rounded-xl border border-[#e7c172]/55 bg-[#0b1529] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#f4c767] tabular-nums">
                  Türchen {rewardDoor.day} · {rewardDoor.day}. Dezember
                </p>
                <h2
                  id="reward-modal-title"
                  className="font-display mt-0.5 text-2xl font-semibold text-[#fdf6e7]"
                >
                  {rewardDoor.reward.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  musicRef.current?.setTemporarilyPaused(false);
                  setRewardDoor(null);
                }}
                aria-label="Belohnung schließen"
                className="rounded-md p-1.5 text-[#a9bad6] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#f4c767]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#e8eef8]">
              {rewardDoor.reward.greeting}
            </p>

            <div className="mt-4 rounded-lg border border-white/15 bg-[#12203b] p-3.5">
              <p className="mb-2 text-xs font-medium text-[#f4c767]">
                Weihnachtslied für Tag {rewardDoor.day}
              </p>
              <audio
                controls
                preload="metadata"
                src={rewardDoor.reward.audioUrl}
                onPlay={() => musicRef.current?.setTemporarilyPaused(true)}
                onPause={() => musicRef.current?.setTemporarilyPaused(false)}
                onEnded={() => musicRef.current?.setTemporarilyPaused(false)}
                onError={() => setAudioLoadError(true)}
                className="w-full"
              >
                Dein Browser unterstützt den HTML5-Audio-Player nicht.
              </audio>
              {audioLoadError && (
                <p className="mt-2 text-xs text-[#a9bad6]">
                  Die Audiodatei konnte aktuell nicht geladen werden.
                </p>
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  musicRef.current?.setTemporarilyPaused(false);
                  setRewardDoor(null);
                }}
                className="inline-flex h-10 items-center rounded-lg border border-[#e7c172]/50 bg-[#9b1c2c] px-4 text-xs font-semibold text-[#fffaf0] transition-colors hover:bg-[#b52336] focus-visible:outline-2 focus-visible:outline-[#f4c767]"
              >
                Überraschung im Baum ansehen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Einklappbares Bottom-Control-Dock + gestapelte Karten (niemals überlappend) */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex w-[min(900px,95vw)] -translate-x-1/2 flex-col items-center gap-2">
        {/* Kompakte Überraschungs-Karte bei geöffnetem Türchen */}
        {activeDoor && !showDoorGrid && (
          <aside
            aria-label={`Überraschung hinter Türchen ${activeDoor.day}`}
            data-testid="surprise-card"
            className="pointer-events-auto w-[min(460px,94vw)] rounded-xl border border-[#e7c172]/45 bg-[#0c172e]/95 px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#f4c767] tabular-nums">
                  Türchen {activeDoor.day} · {activeDoor.day}. Dezember
                </p>
                <h2 className="font-display mt-0.5 text-lg sm:text-xl font-semibold text-[#fdf6e7]">
                  {activeDoor.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveDoor(null)}
                aria-label="Hinweis schließen"
                className="rounded-md p-1.5 text-[#a9bad6] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#f4c767]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#dbe5f5]">
              {activeDoor.message}
            </p>
          </aside>
        )}

        {/* Optionales Türchen-Auswahl-Popover (barrierefreie Alternative zum 3D-Klick) */}
        {showDoorGrid && !dockCollapsed && (
          <section
            aria-label="Alle 24 Türchen in der Übersicht"
            className="pointer-events-auto w-[min(420px,94vw)] rounded-xl border border-white/15 bg-[#0b1529]/95 p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#fdf6e7]">
                Türchen-Übersicht (1–24)
              </h2>
              <button
                type="button"
                onClick={() => setShowDoorGrid(false)}
                aria-label="Übersicht schließen"
                className="rounded-md p-1 text-[#a9bad6] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {Array.from({ length: 24 }, (_, idx) => idx + 1).map((day) => {
                const unlocked = checkDoorUnlock(day, activeDate).unlocked;
                const isOpen = openDoors.has(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleDoorInteract(day, true)}
                    aria-label={`Türchen ${day} ${unlocked ? (isOpen ? 'schließen' : 'öffnen') : 'gesperrt'}`}
                    className={`h-10 rounded-md border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-[#f4c767] ${
                      isOpen
                        ? 'border-[#f4c767] bg-[#f4c767]/20 text-[#ffe3a3]'
                        : unlocked
                          ? 'border-white/20 bg-[#152544] text-[#fdf6e7] hover:border-[#f4c767]/60'
                          : 'border-white/10 bg-[#0d182f] text-[#6d7f9e] hover:border-white/25'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            aria-expanded={!dockCollapsed}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#0b1529]/92 px-3 py-1 text-xs font-medium text-[#d8e2f3] hover:border-[#e7c172]/50 hover:text-white focus-visible:outline-2 focus-visible:outline-[#f4c767] whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Steuerung einblenden</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Steuerung ausblenden</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleResetProgress}
            data-testid="reset-storage-btn"
            aria-label="Fortschritt zurücksetzen und localStorage leeren"
            title="localStorage leeren und Kalender zurücksetzen"
            className="inline-flex items-center rounded-md border border-white/10 bg-[#0b1529]/75 px-2.5 py-1 text-[11px] font-medium text-[#8fa2c4] transition-colors hover:border-[#e07b7b]/50 hover:text-[#ffd6d6] focus-visible:outline-2 focus-visible:outline-[#f4c767] whitespace-nowrap shrink-0"
          >
            Reset
          </button>
        </div>

        {!dockCollapsed && (
          <nav
            aria-label="Kalender-Steuerung"
            className="pointer-events-auto flex w-full flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-white/15 bg-[#0b1529]/92 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-2xl"
          >
            {/* Musik Stummschalten */}
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={muted}
              className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#13223f] px-2.5 sm:px-3.5 text-xs font-medium text-[#fdf6e7] transition-colors hover:border-[#e7c172]/60 focus-visible:outline-2 focus-visible:outline-[#f4c767] whitespace-nowrap shrink-0"
            >
              {muted ? (
                <>
                  <VolumeX className="h-4 w-4 text-[#e07b7b]" />
                  <span>Melodie: Aus</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-[#f4c767]" />
                  <span>Melodie: An</span>
                </>
              )}
            </button>

            {/* Türchen-Übersicht */}
            <button
              type="button"
              onClick={() => setShowDoorGrid((prev) => !prev)}
              aria-expanded={showDoorGrid}
              className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#13223f] px-2.5 sm:px-3.5 text-xs font-medium text-[#fdf6e7] transition-colors hover:border-[#e7c172]/60 focus-visible:outline-2 focus-visible:outline-[#f4c767] whitespace-nowrap shrink-0"
            >
              <Grid2x2 className="h-4 w-4 text-[#f4c767]" />
              <span>Türchen 1–24</span>
            </button>

            {/* Kamera zurücksetzen */}
            <button
              type="button"
              onClick={() => sceneRef.current?.resetCamera()}
              className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#13223f] px-2.5 sm:px-3.5 text-xs font-medium text-[#fdf6e7] transition-colors hover:border-[#e7c172]/60 focus-visible:outline-2 focus-visible:outline-[#f4c767] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4 text-[#a9bad6]" />
              <span>Ansicht</span>
            </button>

            {/* Alle Türchen schließen (nur sichtbar, wenn Türchen offen sind) */}
            {openDoors.size > 0 && (
              <button
                type="button"
                onClick={handleCloseAll}
                className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#13223f] px-2.5 sm:px-3.5 text-xs font-medium text-[#d8e2f3] transition-colors hover:border-[#e7c172]/60 hover:text-white focus-visible:outline-2 focus-visible:outline-[#f4c767] whitespace-nowrap shrink-0"
              >
                <span>Alle schließen</span>
              </button>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}

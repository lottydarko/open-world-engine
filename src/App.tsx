/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  Lightbulb,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  TrainFront,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  CameraPreset,
  DrivingEngine,
  TelemetrySnapshot,
} from './sim/DrivingEngine';
import { HeadlightMode } from './sim/carModel';
import { LANDMARKS } from './sim/mapData';

const BLUEPRINT_IMAGE_URL =
  '/assets/aistudio/Gemini_Generated_Image_28lsl228lsl228ls_ce269edc.jpeg';

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function surfaceLabel(s: TelemetrySnapshot['surface']): string {
  if (s === 'puddle') return 'Flooded Asphalt';
  if (s === 'grass') return 'Wet Grass';
  if (s === 'water') return 'Shoreline';
  return 'Wet Asphalt';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DrivingEngine | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    speedKmh: 0,
    gear: 'N',
    rpm: 860,
    health: 100,
    surface: 'asphalt',
    district: 'D2 · Central Reliquary & Cathedral Core',
    roadLabel: 'RD-05 · Reliquary Ring Boulevard',
    metroHint: '',
    interactPrompt: '',
    actionToast: '',
    gridPowerOnline: true,
    timeOfDay: 0.5,
    headlights: 'low',
    cameraPreset: 'chase',
    mapX: 0,
    mapZ: 96,
    headingRad: Math.PI * 0.42,
    slipRatio: 0,
    gamepadConnected: false,
    hasDriven: false,
    trainMode: false,
    trainSpeedKmh: 0,
    trainDoorsOpen: false,
    trainNextStation: 'Central Terminal',
    trainCurrentStation: '',
    trainDistToNextM: 0,
    trainSeated: false,
    trainCarIndex: 1,
    trainPassengerCount: 66,
    walkMode: false,
    walkPrompt: '',
    nearCar: false,
    nearOpenTrainDoor: false,
    activeTrafficCount: 92,
    pedestrianCount: 314,
  });

  const [dockOpen, setDockOpen] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [autoCycle, setAutoCycle] = useState(false);
  const [muted, setMuted] = useState(false);
  const [mapImgFailed, setMapImgFailed] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new DrivingEngine(
      el,
      (snap) => setTelemetry(snap),
      () => setMapExpanded((prev) => !prev)
    );
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') setMapExpanded((prev) => !prev);
      if (e.code === 'KeyH') setDockOpen((prev) => !prev);
      if (e.code === 'Escape') setMapExpanded(false);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const markerLeftPct = Math.max(
    4,
    Math.min(96, 3.8 + ((telemetry.mapX + 1000) / 2000) * 92.4)
  );
  const markerTopPct = Math.max(
    9,
    Math.min(95, 8.5 + ((telemetry.mapZ + 1000) / 2000) * 87.0)
  );
  const markerDeg = (-telemetry.headingRad * 180) / Math.PI;

  const handleBlueprintClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const mapX = ((nx - 0.038) / 0.924) * 2000 - 1000;
    const mapZ = ((ny - 0.085) / 0.87) * 2000 - 1000;
    const clampedX = Math.max(-840, Math.min(840, mapX));
    const clampedZ = Math.max(-840, Math.min(840, mapZ));
    engineRef.current?.teleportToMapCoord(clampedX, clampedZ, 0);
    setMapExpanded(false);
  };

  const handleTimeSlider = (val: number) => {
    setAutoCycle(false);
    engineRef.current?.setAutoCycleTime(false);
    engineRef.current?.setTimeOfDay(val);
    setTelemetry((t) => ({ ...t, timeOfDay: val }));
  };

  const toggleAutoCycle = () => {
    const next = !autoCycle;
    setAutoCycle(next);
    engineRef.current?.setAutoCycleTime(next);
  };

  const handleHeadlights = (mode: HeadlightMode) => {
    engineRef.current?.setHeadlights(mode);
    setTelemetry((t) => ({ ...t, headlights: mode }));
  };

  const handleCamera = (preset: CameraPreset) => {
    engineRef.current?.setCameraPreset(preset);
    setTelemetry((t) => ({ ...t, cameraPreset: preset }));
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const toggleTrainMode = () => {
    engineRef.current?.toggleTrainMode();
  };

  const rpmPct = telemetry.trainMode
    ? Math.min(100, Math.max(4, (Math.abs(telemetry.trainSpeedKmh) / 145) * 100))
    : telemetry.walkMode
    ? Math.min(100, Math.max(6, (telemetry.speedKmh / 30) * 100))
    : Math.min(100, Math.max(8, ((telemetry.rpm - 700) / 6900) * 100));

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#04070e]">
      {/* Dedicated Isolated Full-Viewport WebGL Canvas Container */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* TOP-LEFT: Ultra-Minimal Unboxed Typographic Road (RD-XX), District (D1-D10) & Time Readout */}
      <div className="pointer-events-none fixed top-5 left-6 z-10 flex flex-col gap-0.5">
        <div className="text-sm font-semibold tracking-wide text-slate-100 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
          {telemetry.trainMode
            ? `Archipelago Metro · ${telemetry.trainCurrentStation || telemetry.district}`
            : telemetry.walkMode
            ? `On Foot · ${telemetry.district}`
            : telemetry.district}
        </div>
        {!telemetry.trainMode && telemetry.roadLabel && (
          <div className="text-xs font-mono-hud tracking-wide text-amber-300/95 drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)]">
            {telemetry.roadLabel}
            {!telemetry.gridPowerOnline && (
              <span className="ml-2 text-red-400">· GRID BLACKOUT</span>
            )}
          </div>
        )}
        <div className="flex items-center gap-2 text-xs text-slate-300/90 font-mono-hud drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          <span>{formatClock(telemetry.timeOfDay)}</span>
          {telemetry.trainMode ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-300">
                Autopilot · Next: {telemetry.trainNextStation} ({telemetry.trainDistToNextM}m)
              </span>
            </>
          ) : telemetry.walkMode ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300">{telemetry.walkPrompt || 'Exploring On Foot'}</span>
            </>
          ) : (
            telemetry.metroHint && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-300/95">{telemetry.metroHint}</span>
              </>
            )
          )}
          {telemetry.gamepadConnected && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">Xbox Controller</span>
            </>
          )}
        </div>
      </div>

      {/* CENTER-BOTTOM INTERACTABLE PROMPT & ACTION TOAST */}
      {(telemetry.interactPrompt || telemetry.actionToast) && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
          {telemetry.interactPrompt && (
            <div className="bg-slate-950/85 border border-amber-400/60 px-4 py-2 text-xs font-mono-hud tracking-wide text-amber-200 shadow-lg backdrop-blur-sm">
              {telemetry.interactPrompt}
            </div>
          )}
          {telemetry.actionToast && (
            <div className="bg-slate-950/90 border border-cyan-400/55 px-4 py-2 text-xs font-medium tracking-wide text-cyan-100 shadow-lg backdrop-blur-sm">
              {telemetry.actionToast}
            </div>
          )}
        </div>
      )}

      {/* TOP-RIGHT: Discreet Controls Hint */}
      <div
        className={`pointer-events-none fixed top-5 right-6 z-10 text-right text-xs text-slate-300/80 font-mono-hud drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] transition-opacity duration-700 ${
          telemetry.hasDriven ? 'opacity-40' : 'opacity-90'
        }`}
      >
        {telemetry.trainMode ? (
          <>
            <div>WASD Walk Cars · E Sit / Stand · F Step Out to Station</div>
            <div className="mt-0.5 text-cyan-300/90">
              Car {telemetry.trainCarIndex}/3 · {telemetry.trainSeated ? 'Seated' : 'Standing'} · Walk Out Open Doors · T Car
            </div>
          </>
        ) : telemetry.walkMode ? (
          <>
            <div>WASD Walk · Shift Sprint · Space Jump · Drag / Right Stick Look</div>
            <div className="mt-0.5 text-emerald-300/90">
              {telemetry.nearOpenTrainDoor
                ? 'E / T Board Metro · G Return to Car'
                : telemetry.nearCar
                ? 'E / G Enter Car · T Ride Metro'
                : 'T Board Nearest Metro · G Return to Car'}
            </div>
          </>
        ) : (
          <>
            <div>WASD / RT·LT Drive · Space Drift · Drag / Right Stick Look</div>
            <div className="mt-0.5 text-slate-400">
              F Step Out · T Ride Metro · L Lights · C Camera · M Blueprint · H Controls
            </div>
          </>
        )}
      </div>

      {/* BOTTOM-LEFT: Compact Live Blueprint Minimap (Click or Press M to Expand) */}
      <button
        type="button"
        onClick={() => setMapExpanded(true)}
        aria-label="Open Island Blueprint Map"
        className="fixed bottom-5 left-5 z-10 group w-44 h-28 rounded-lg overflow-hidden border border-white/15 bg-[#090e15]/90 shadow-lg transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {!mapImgFailed ? (
          <img
            src={BLUEPRINT_IMAGE_URL}
            alt="Island District 1 and 2 Blueprint Minimap"
            referrerPolicy="no-referrer"
            onError={() => setMapImgFailed(true)}
            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-400 text-xs">
            <Compass className="w-5 h-5" />
          </div>
        )}
        <div
          className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] pointer-events-none"
          style={{
            left: `${markerLeftPct}%`,
            top: `${markerTopPct}%`,
            transform: `rotate(${markerDeg}deg)`,
          }}
        >
          <svg viewBox="0 0 16 16" className="w-full h-full drop-shadow-[0_0_4px_rgba(0,0,0,0.95)]">
            <polygon
              points="8,1 14,14 8,11 2,14"
              fill={telemetry.trainMode ? '#22d3ee' : '#38bdf8'}
              stroke="#082f49"
              strokeWidth="1.2"
            />
          </svg>
        </div>
        <div className="absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono-hud text-slate-200 flex items-center gap-1">
          <MapIcon className="w-2.5 h-2.5" />
          <span>M</span>
        </div>
      </button>

      {/* BOTTOM-RIGHT: Minimal Digital Speedometer / Autopilot Metro Readout */}
      <div className="pointer-events-none fixed bottom-5 right-6 z-10 flex flex-col items-end">
        <div className="flex items-baseline gap-2.5">
          <span
            className={`font-mono-hud text-xs font-semibold ${
              telemetry.trainMode
                ? 'text-cyan-400'
                : telemetry.walkMode
                ? 'text-emerald-400'
                : 'text-amber-400/95'
            }`}
          >
            {telemetry.trainMode ? 'AUTO' : telemetry.walkMode ? 'WALK' : telemetry.gear}
          </span>
          <span className="font-display font-mono-hud text-5xl font-semibold tracking-tight text-slate-50 leading-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            {telemetry.trainMode ? Math.abs(telemetry.trainSpeedKmh) : telemetry.speedKmh}
          </span>
          <span className="text-[11px] font-mono-hud text-slate-400 uppercase tracking-wider">
            km/h
          </span>
        </div>

        {/* Thin crisp RPM / Rail Speed bar */}
        <div className="mt-2 w-40 h-1 bg-white/15 rounded-full overflow-hidden">
          <div
            className={`h-full transition-[width] duration-75 ${
              telemetry.trainMode
                ? 'bg-cyan-400'
                : telemetry.walkMode
                ? 'bg-emerald-400'
                : rpmPct > 86
                ? 'bg-red-500'
                : 'bg-slate-100'
            }`}
            style={{ width: `${rpmPct}%` }}
          />
        </div>

        {/* Quiet unboxed surface / vehicle integrity / metro metadata */}
        <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono-hud text-slate-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
          {telemetry.trainMode ? (
            <>
              <span className={telemetry.trainDoorsOpen ? 'text-amber-300' : 'text-cyan-300'}>
                {telemetry.trainDoorsOpen ? 'Doors Open · Step Out' : 'In Transit'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Car {telemetry.trainCarIndex}/3</span>
              <span aria-hidden="true">·</span>
              <span>{telemetry.trainSeated ? 'Seated' : 'Standing'}</span>
            </>
          ) : telemetry.walkMode ? (
            <>
              <span className="text-emerald-300">{telemetry.walkPrompt || 'On Foot'}</span>
            </>
          ) : (
            <>
              {telemetry.health < 100 && (
                <>
                  <span
                    className={
                      telemetry.health < 35
                        ? 'text-red-400'
                        : telemetry.health < 70
                        ? 'text-amber-300'
                        : 'text-slate-300'
                    }
                  >
                    Body {telemetry.health}%
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span
                className={
                  telemetry.surface === 'puddle'
                    ? 'text-sky-300'
                    : telemetry.surface === 'grass'
                    ? 'text-emerald-300'
                    : telemetry.slipRatio > 0.4
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }
              >
                {telemetry.slipRatio > 0.42
                  ? `Hydroplane · ${surfaceLabel(telemetry.surface)}`
                  : surfaceLabel(telemetry.surface)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {telemetry.headlights === 'off'
                  ? 'Lights Off'
                  : telemetry.headlights === 'low'
                  ? 'Low Beam'
                  : 'High Beam'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* BOTTOM-CENTER: Collapsible Single-Row Control Dock (No rain controls, Autopilot First-Person Metro!) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="px-3 py-1 rounded-t-md bg-[#0a0f17]/92 border border-b-0 border-white/12 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Controls</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div className="px-4 py-2.5 rounded-lg bg-[#090d14]/96 border border-white/12 shadow-2xl flex flex-wrap items-center justify-center gap-3.5 text-xs text-slate-200">
            {/* Ride Autopilot Perimeter Metro (First-Person Inside Cabin) */}
            <button
              type="button"
              onClick={toggleTrainMode}
              title="Board or exit the autopilot perimeter metro in first-person view (T)"
              className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                telemetry.trainMode
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-white/8 hover:bg-white/15 text-slate-200'
              }`}
            >
              <TrainFront className="w-3.5 h-3.5" />
              <span>{telemetry.trainMode ? 'Back to Car (T)' : 'Ride Metro (T)'}</span>
            </button>

            {/* Step Out On Foot (Into Metro Station or World) / Return to Car */}
            {telemetry.walkMode ? (
              <button
                type="button"
                onClick={() => engineRef.current?.enterCar()}
                title="Return to driving your car (G)"
                className="px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 bg-emerald-400 text-slate-950 transition-colors whitespace-nowrap"
              >
                <Car className="w-3.5 h-3.5" />
                <span>Enter Car (G)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => engineRef.current?.stepOutOnFoot()}
                title={
                  telemetry.trainMode
                    ? 'Leave the train and walk into the metro station and city (F)'
                    : 'Step out of your car and walk around the city (F)'
                }
                className="px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 bg-white/8 hover:bg-white/15 text-slate-200 transition-colors whitespace-nowrap"
              >
                <Footprints className="w-3.5 h-3.5" />
                <span>{telemetry.trainMode ? 'Leave Train (F)' : 'Step Out (F)'}</span>
              </button>
            )}

            {telemetry.trainMode && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleTrainSit()}
                title="Sit down on nearest plush fabric seat or stand up (E)"
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                  telemetry.trainSeated
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-white/10 hover:bg-white/20 text-slate-100'
                }`}
              >
                {telemetry.trainSeated ? 'Stand Up (E)' : 'Sit Down (E)'}
              </button>
            )}

            <div className="w-px h-5 bg-white/10" />

            {/* Time of Night / Cycle */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleAutoCycle}
                title={autoCycle ? 'Pause time cycle' : 'Resume time cycle'}
                className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 transition-colors"
              >
                {autoCycle ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={23.95}
                step={0.05}
                value={telemetry.timeOfDay}
                onChange={(e) => handleTimeSlider(parseFloat(e.target.value))}
                aria-label="Time of day"
                className="sim-slider w-20"
              />
              <span className="font-mono-hud text-[11px] text-slate-300 w-10">
                {formatClock(telemetry.timeOfDay)}
              </span>
            </div>

            <div className="w-px h-5 bg-white/10" />

            {/* Headlights */}
            <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-md">
              {(['off', 'low', 'high'] as HeadlightMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleHeadlights(mode)}
                  className={`px-2 py-1 rounded text-[11px] font-medium capitalize flex items-center gap-1 transition-colors whitespace-nowrap ${
                    telemetry.headlights === mode
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {mode !== 'off' && <Lightbulb className="w-3 h-3" />}
                  <span>{mode}</span>
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-white/10" />

            {/* Camera View Preset */}
            <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-md">
              {(['chase', 'close', 'hood'] as CameraPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleCamera(preset)}
                  className={`px-2 py-1 rounded text-[11px] font-medium capitalize flex items-center gap-1 transition-colors whitespace-nowrap ${
                    telemetry.cameraPreset === preset
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {preset === 'chase' && <Camera className="w-3 h-3" />}
                  <span>{preset}</span>
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-white/10" />

            {/* Repair Car, Reseed Traffic & Pedestrians, Mute & Reset */}
            <div className="flex items-center gap-1.5">
              {telemetry.health < 100 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.repairCar()}
                  title="Repair vehicle bodywork and engine"
                  className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-[11px] font-medium text-emerald-200 flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Wrench className="w-3 h-3" />
                  <span>Repair</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.reseedWorld()}
                title="Randomize live traffic and pedestrian seed around the island"
                className="px-2 py-1 rounded bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-200 flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3 h-3" />
                <span>Reseed</span>
              </button>
              <button
                type="button"
                onClick={toggleMute}
                title={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 transition-colors"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.resetToNearestRoad()}
                title="Reset and repair car on nearest road (R)"
                className="px-2 py-1 rounded bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-200 flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* EXPANDED INTERACTIVE BLUEPRINT MAP OVERLAY (Toggle with M or Minimap click) */}
      {mapExpanded && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-6"
          onClick={() => setMapExpanded(false)}
        >
          <div
            className="relative max-w-5xl w-full rounded-xl overflow-hidden border border-white/15 bg-[#0a1017] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
              <div className="flex items-center gap-3 text-sm">
                <span className="font-semibold text-slate-100">
                  Island District 1 & 2 Blueprint
                </span>
                <span className="text-xs text-slate-400">
                  Click anywhere on the map or pick a sector to jump there
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMapExpanded(false)}
                aria-label="Close Blueprint Map"
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="relative w-full aspect-[16/9] cursor-crosshair bg-slate-950"
              onClick={handleBlueprintClick}
            >
              <img
                src={BLUEPRINT_IMAGE_URL}
                alt="Island District 1 and 2 Full Urban Blueprint"
                referrerPolicy="no-referrer"
                className="w-full h-full object-fill select-none"
              />
              <div
                className="absolute w-6 h-6 -ml-3 -mt-3 pointer-events-none"
                style={{
                  left: `${markerLeftPct}%`,
                  top: `${markerTopPct}%`,
                  transform: `rotate(${markerDeg}deg)`,
                }}
              >
                <svg viewBox="0 0 16 16" className="w-full h-full drop-shadow-[0_0_6px_rgba(0,0,0,0.95)]">
                  <polygon
                    points="8,1 14,14 8,11 2,14"
                    fill={telemetry.trainMode ? '#22d3ee' : '#38bdf8'}
                    stroke="#ffffff"
                    strokeWidth="1.1"
                  />
                </svg>
              </div>
            </div>

            <div className="px-4 py-2.5 border-t border-white/10 flex flex-wrap items-center gap-2 bg-[#080c12]">
              {LANDMARKS.map((lm) => (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => {
                    engineRef.current?.teleportToLandmark(lm.id);
                    setMapExpanded(false);
                  }}
                  className="px-2.5 py-1 rounded bg-white/8 hover:bg-sky-500/25 hover:text-sky-200 text-xs text-slate-200 transition-colors whitespace-nowrap"
                >
                  {lm.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

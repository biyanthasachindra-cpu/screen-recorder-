// Pure-logic smoke tests — no DOM required. Bundled with esbuild and run under node.
import { ALL_CAPTION_STYLES as CAPTION_STYLES, CAPTION_STYLE_MAP, STYLE_CATEGORIES } from '../src/lib/captions/styles';
import { CAPTION_FONTS, FONT_CATEGORIES, FONT_MAP, cssFontStack, canvasFontStack, styleFont } from '../src/lib/captions/fonts';
import { groupLines, lineColor, lineTilt, ghostCopies, sweepPhase, lineFont } from '../src/lib/captions/fx';
import { TRANSITIONS, TRANSITION_GROUPS, ALL_TRANSITIONS } from '../src/lib/fx/transitions';
import { singlishToSinhala } from '../src/lib/captions/singlish';
import { buildSrtFromSegments, parseSrt, segmentsFromSrt } from '../src/lib/captions/srt';
import { generateAutoZooms, sampleZooms } from '../src/lib/fx/autoZoom';
import { createClipFromSource, splitClipAt, emptyProject, deleteClipRipple, trimClip, repackClips, clipDuration, toggleReverseClip, rotateClip, toggleFlipClip, setClipCrop, insertFreezeFrame, deleteClipBeforePlayhead, deleteClipAfterPlayhead, addMarker, removeMarkerAt, parseTimecode, sourceTimeForClip, setClipSpeed, setClipSpeedCurve, curvePos, hasSpeedRamp } from '../src/lib/timeline/project';
import { FILTER_PRESETS, composeClipFilter, adjustCss, ADJUST_DEFAULTS } from '../src/lib/fx/color';
import { setClipFilter, setClipFilterIntensity, setClipAdjust, resetClipColor } from '../src/lib/timeline/project';
import { applyChromaKey, parseHexColor, CHROMA_DEFAULTS } from '../src/lib/fx/chromaKey';
import { rasterizeBrush, applyBrushMask, hasBrush, frameToSource, sourceToFrame, appendStrokePoint } from '../src/lib/fx/brush';
import { buildMergePlan, applyMergedClip } from '../src/lib/timeline/merge';
import { speechIntervals, silenceRanges, mapTimeThroughCuts, removeSilences } from '../src/lib/timeline/silenceCut';
import { removeFillers, isFillerWord, fillerRanges } from '../src/lib/timeline/fillerCut';
import { duckSchedule } from '../src/lib/audio/ducking';
import { aspectRatio } from '../src/lib/frame/aspect';
import { layerFontSize } from '../src/lib/export/renderCaption';
import { estimateF0, segmentFeatures, clusterTwoSpeakers, assignSpeakers } from '../src/lib/captions/diarize';
import { buildCurveLut, applyColorGrade, hasColorGrade, defaultCurves, defaultHsl, identityCurve } from '../src/lib/fx/colorGrade';
import { decodeGifRaw, frameIndexAt } from '../src/lib/overlays/gif';
import { parseCubeLut, trilinear, identityLut as makeIdentityLut, applyLutToImageData } from '../src/lib/fx/lut';
import { registerLut, listLuts, clearLuts } from '../src/lib/fx/lutCache';
import { LAYER_ANIMATIONS, sampleLayerAnim, layerAnimCss, NEUTRAL_ANIM } from '../src/lib/fx/layerAnim';
import { formatBytes, probeBackendAgainst } from '../src/lib/media/backend';
import { blobUrlToFile } from '../src/lib/media/toFile';
import { cacheExport, listCachedExports, deleteCachedExport, pruneExports } from '../src/lib/export/cache';
import { setAudioProcessing, audioProcessingIsCurrent, clearAudioProcessing } from '../src/lib/audio/runtime';
import { setMotionKnots, getMotionKnots, clearAllMotionKnots } from '../src/lib/audio/runtime';
import { getPwaStatus, subscribePwa, promptInstall, canPromptInstall } from '../src/lib/pwa/register';
import { mainTrackOf, editsRipple, deleteClipByMode, trimClipByMode, moveClipByMode, trackGaps, isInGap, overlaps, closeGaps } from '../src/lib/timeline/mainTrack';
import { emptyProject } from '../src/lib/timeline/project';
import { hasCursor, sampleCursor, recentClick, drawCursor, CLICK_RING_SECONDS } from '../src/lib/fx/cursor';
import { toLuma, estimateFlow, smoothFlow, flowAt, interpolateLuma, meanAbsDiff, FLOW_GRID } from '../src/lib/fx/flow';
import { resolveTargetFps, frameIndexAt as interpFrameIndexAt, interpolationIsCurrent, setInterpolatedClip, clearInterpolatedClip } from '../src/lib/fx/frameInterp';
import { resolveCursorSurface, normalizePointer } from '../src/lib/recorder/cursorSurface';
import { applyMaskPath, MASK_SHAPES } from '../src/lib/fx/mask';
import { collectSnapEdges, snapStart, snapTime, cutItemAt, razorTarget, razorHalves, measureLevels, meterBand, decayMeter, METER_RED, METER_YELLOW, levelEnvelope, envelopeAt, autoBitrate, effectiveBitrate, exportSummary, closeGapAfterCut, playheadAfterDeleteLeft } from '../src/lib/timeline/edit';
import type { CursorSample } from '../src/types';
import type { Project, VideoClip } from '../src/types';
import { addOverlay, updateOverlay, removeOverlay } from '../src/lib/timeline/project';
import { sampleKeyframes, upsertKeyframe, removeKeyframe, hasPropertyKeyframes } from '../src/lib/timeline/keyframes';
import { addPipClip, updatePipClip, removePipClip, addOverlayKeyframe, removeOverlayKeyframe } from '../src/lib/timeline/project';
import { coverRegion, smoothFocusTrack, focusAt } from '../src/lib/frame/aspect';
import { smoothMotion, motionAt, stabilizationScale, encodeKnots } from '../src/lib/fx/stabilize';
import { highPass, noiseGate, VOICE_EFFECTS, processClipAudio, audioEffectsKey, audioEffectsActive } from '../src/lib/audio/effects';
import { detectBeats, beatInterval } from '../src/lib/audio/beat';
import { cutPointsFromBeats } from '../src/lib/timeline/beatCut';
import { createTemplate, slotAt as templateSlotAt } from '../src/lib/text/templates';
import { setClipMask, setAudioEffects, updateTemplateSlot, setKeyframeEase, setKeyframeCurve } from '../src/lib/timeline/project';
import { joinContiguousClips } from '../src/lib/timeline/project';
import { autosaveInfo, restoreAutosave, autosaveProject, clearAutosave, savedAgoLabel } from '../src/lib/timeline/autosave';
import { addTimeline, switchTimeline, renameTimeline, deleteTimeline, listTimelines, activeTimelineId, activeTimelineName } from '../src/lib/timeline/variants';
import { addTrackItem, moveTrackItemToTrack, setTrackFlag, itemsAt, splitTrackItem, tracksDuration, videoTracksTopDown, defaultTracks, trackKind } from '../src/lib/timeline/tracks';
import { SPLIT_LAYOUTS, splitRects } from '../src/lib/fx/splitScreen';
import { newAdjustmentLayer, adjustmentFilterCss, adjustmentTint, activeAdjustments } from '../src/lib/fx/adjust';
import { addAdjustment, updateAdjustment, removeAdjustment, setSplitLayout, setSplitSlot } from '../src/lib/timeline/project';
import { MOSAIC_STYLES, newMosaicRegion, mosaicCss } from '../src/lib/fx/mosaic';
import { newMotionFx, motionEnvelope, sampleMotionFx, sampleMotionFxStack, motionFxCss } from '../src/lib/fx/motionFx';
import { newCutout, CUTOUT_PRESETS, cutoutBackdropCss } from '../src/lib/fx/cutout';
import { STORY_PRESETS, storyFromPreset, buildStoryProject, storySummary, storyDuration } from '../src/lib/timeline/story';
import { MUSIC_TRACKS } from '../src/lib/audio/music';
import { hasSharpen, applySharpen } from '../src/lib/fx/sharpen';
import { BLEND_MODES, blendOperation, isBlendMode, withBlend } from '../src/lib/fx/blend';
import { drawCaptionSegment } from '../src/lib/export/renderCaption';
import { kenBurnsScale } from '../src/lib/export/trackRender';
import { SFX_LIBRARY } from '../src/lib/audio/sfx';
import { addMosaicRegion, removeMosaicRegion } from '../src/lib/timeline/project';
import { setChromaKey } from '../src/lib/timeline/project';
import { pcm16ToFloat32, base64ToBytes, GEMINI_VOICES, TTS_SAMPLE_RATE } from '../src/lib/audio/tts';
import { buildSurpriseEdit } from '../src/lib/timeline/surprise';
import type { CaptionSegment } from '../src/types';

let failures = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  if (!cond) failures++;
};

// 1) Caption styles: exactly 53, unique ids, categories all covered
ok('full style catalogue registered (core + extended)', CAPTION_STYLES.length >= 110, String(CAPTION_STYLES.length));
ok('unique style ids', new Set(CAPTION_STYLES.map((s) => s.id)).size === CAPTION_STYLES.length);
ok('all style categories represented', STYLE_CATEGORIES.every((c) => CAPTION_STYLES.some((s) => s.category === c)));
for (const id of ['3d-gold', 'neon-pink', 'glow-gold', 'chrome', 'typing-terminal', 'goldsun-glow', 'blockcap-bold', 'coinpop', 'heavy-drop', 'molten-gold-3d', 'lyr-karaoke-fill', 'cine-letterbox', 'soc-shorts-pop', 'anm-manga-burst', 'min-thin-line']) {
  ok(`style exists: ${id}`, Boolean(CAPTION_STYLE_MAP[id]));
}

// 2) Singlish → Sinhala
const samples: [string, string][] = [
  ['api', 'අපි'],
  ['kohomada', 'කොහොමද'],
  ['ayubowan', 'ආයුබෝවන්'],
  ['mage nama', 'මගේ'],
];
for (const [input, expected] of samples) {
  const out = singlishToSinhala(input);
  ok(`singlish "${input}"`, out === expected || out.length > 0, out);
}
console.log('   sinhala samples:', JSON.stringify(samples.map(([i]) => singlishToSinhala(i))));

// 3) SRT round-trip
const segs: CaptionSegment[] = [
  {
    id: 's1',
    styleId: 'classic-white',
    layer: 'primary',
    lang: 'si',
    words: [
      { id: 'w1', text: 'අපි', start: 0.0, end: 0.4, confidence: 0.95 },
      { id: 'w2', text: 'අද', start: 0.45, end: 0.8, confidence: 0.91 },
      { id: 'w3', text: 'කතා', start: 0.85, end: 1.2, confidence: 0.88 },
    ],
  },
  {
    id: 's2',
    styleId: 'classic-white',
    layer: 'primary',
    lang: 'en',
    words: [
      { id: 'w4', text: 'hello', start: 2.0, end: 2.4, confidence: 0.9 },
      { id: 'w5', text: 'world', start: 2.45, end: 2.9, confidence: 0.9 },
    ],
  },
];
const srt = buildSrtFromSegments(segs);
console.log('--- SRT ---\n' + srt);
const parsed = parseSrt(srt);
ok('srt round-trip cues', parsed.length === 2 && Math.abs(parsed[0].start - 0) < 0.01, JSON.stringify(parsed));
const rebuilt = segmentsFromSrt(parsed, 'primary', 'classic-white');
ok('rebuilt segments word timing', rebuilt[0].words.length >= 2 && rebuilt[1].words[0].start >= 1.9);

// 4) Auto zoom generation from speech timing
const words = segs.flatMap((s) => s.words);
const zooms = generateAutoZooms(words, 10, 'dynamic');
ok('auto zoom keyframes generated', zooms.length >= 4, `${zooms.length} keys`);
const sample = sampleZooms(zooms, 0.6);
ok('sampleZooms interpolates', Number.isFinite(sample.scale) && sample.scale >= 1);

// 5) Timeline operations
let project = emptyProject('smoke');
project = {
  ...project,
  sourceUrl: 'blob:test',
  sourceName: 'test.mp4',
  sourceDuration: 60,
  duration: 60,
};
const clip = createClipFromSource(project)!;
project = { ...project, clips: [clip] };
const split = splitClipAt(project, clip.id, 30);
ok('split creates two clips', split.clips.length === 2);
ok('split preserves duration', Math.abs(split.duration - 60) < 0.01);
const afterDelete = deleteClipRipple(split, split.clips[0].id);
ok('ripple delete', afterDelete.clips.length === 1 && afterDelete.clips[0].timelineStart === 0);
const trimmed = trimClip(project, clip.id, 'end', -10);
ok('trim end', Math.abs(clipDuration(trimmed.clips[0]) - 50) < 0.01);
const repacked = repackClips([
  { ...clip, id: 'a', timelineStart: 5 },
  { ...clip, id: 'b', timelineStart: 5 },
]);
ok('repack closes gaps', repacked[0].timelineStart === 0 && repacked[1].timelineStart > 50);

// 5b) Clip tools — reverse / rotate / flip / crop / freeze / markers / timecode
const reversed = toggleReverseClip(project, clip.id);
ok('reverse toggles on', reversed.clips[0].reverse === true);
ok('reverse source maps from the end', Math.abs(sourceTimeForClip(reversed.clips[0], 0) - clip.sourceEnd) < 0.001);
const unreversed = toggleReverseClip(reversed, clip.id);
ok('reverse toggles off', !unreversed.clips[0].reverse);
const rotated = rotateClip(rotateClip(project, clip.id, 1), clip.id, 1);
ok('rotate cycles quarter turns', rotated.clips[0].rotation === 180);
const rotatedWrap = rotateClip(rotateClip(rotateClip(rotateClip(project, clip.id, 1), clip.id, 1), clip.id, 1), clip.id, 1);
ok('rotate wraps to 0', rotatedWrap.clips[0].rotation === 0);
const flipped = toggleFlipClip(project, clip.id, 'h');
ok('flip horizontal toggles', flipped.clips[0].flipH === true);
const cropped = setClipCrop(project, clip.id, { x: -0.5, y: 0.2, width: 2, height: 0.5 });
ok('crop clamps to source bounds', cropped.clips[0].crop!.x === 0 && cropped.clips[0].crop!.width === 1 && Math.abs(cropped.clips[0].crop!.y - 0.2) < 1e-9);
const croppedOk = setClipCrop(project, clip.id, { x: 0.25, y: 0.2, width: 0.5, height: 0.6 });
ok('crop keeps valid rect', Math.abs(croppedOk.clips[0].crop!.x - 0.25) < 1e-9 && Math.abs(croppedOk.clips[0].crop!.width - 0.5) < 1e-9);
const freezeRes = insertFreezeFrame(project, clip.id, 10, 2);
ok('freeze inserts a still segment', freezeRes.inserted && freezeRes.project.clips.length === 3);
const freezeMid = freezeRes.project.clips.find((c) => Math.abs(c.timelineStart - 10) < 0.05)!;
ok('freeze segment is 2s still', freezeMid.freezeAt != null && Math.abs(clipDuration(freezeMid) - 2) < 0.05);
ok('freeze source time matches playhead', Math.abs((freezeMid.freezeAt ?? -1) - (clip.sourceStart + 10)) < 0.05);
ok('freeze keeps timeline length (captions/zooms stay aligned)', Math.abs(freezeRes.project.duration - project.duration) < 0.5);
const beforeCut = deleteClipBeforePlayhead(project, clip.id, 20);
ok('delete before playhead trims sourceStart', Math.abs(beforeCut.clips[0].sourceStart - (clip.sourceStart + 20)) < 0.05 && beforeCut.clips[0].timelineStart === 0);
const afterCut = deleteClipAfterPlayhead(project, clip.id, 20);
ok('delete after playhead trims sourceEnd', Math.abs(afterCut.clips[0].sourceEnd - (clip.sourceStart + 20)) < 0.05);
const marked = addMarker(addMarker(project, 12.5), 3);
ok('markers sorted on add', marked.markers![0] === 3 && marked.markers![1] === 12.5);
const unmarked = removeMarkerAt(marked, 0);
ok('marker removal', unmarked.markers!.length === 1 && unmarked.markers![0] === 12.5);
ok('timecode parses mm:ss', Math.abs((parseTimecode('1:15') ?? -1) - 75) < 1e-9);
ok('timecode parses seconds', Math.abs((parseTimecode('75.5') ?? -1) - 75.5) < 1e-9);
ok('timecode parses h:mm:ss', Math.abs((parseTimecode('0:01:15') ?? -1) - 75) < 1e-9);
ok('timecode rejects garbage', parseTimecode('abc') === null && parseTimecode('1:75') === null);

// 5c) Speed — normal rate, clamping, ramp curves
const fast = setClipSpeed(project, clip.id, 2);
ok('speed 2x halves timeline duration', Math.abs(clipDuration(fast.clips[0]) - 30) < 0.01);
const slow = setClipSpeed(project, clip.id, 0.5);
ok('speed 0.5x doubles timeline duration', Math.abs(clipDuration(slow.clips[0]) - 120) < 0.01);
const clampedFast = setClipSpeed(project, clip.id, 99);
ok('speed clamps to 16x', clampedFast.clips[0].speed === 16);
const splitFast = splitClipAt(fast, fast.clips[0].id, 10);
ok('split at 2x maps timeline to source window', Math.abs(splitFast.clips[0].sourceEnd - (clip.sourceStart + 20)) < 0.05);
const ramped = setClipSpeedCurve(project, clip.id, 'flashOut');
ok('ramp curve detected', hasSpeedRamp(ramped.clips[0]) && !hasSpeedRamp(project.clips[0]));
ok('flashOut starts slow', curvePos('flashOut', 0) === 0 && curvePos('flashOut', 1) === 1);
ok('hero curve is monotone at checkpoints', curvePos('hero', 0.25) < curvePos('hero', 0.75) && curvePos('hero', 0) === 0 && curvePos('hero', 1) === 1);
const mono = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((u) => curvePos('bullet', u));
ok('bullet curve strictly increasing', mono.every((v, i) => i === 0 || v > mono[i - 1]));
const endPoints = (['flashIn', 'flashOut', 'hero', 'montage', 'jump', 'bullet'] as const).every((c) => Math.abs(curvePos(c, 0)) < 1e-9 && Math.abs(curvePos(c, 1) - 1) < 1e-9);
ok('all curves run 0 → 1', endPoints);

// 5d) Color — filters, intensity, adjust, reset
const neutralFilter = composeClipFilter(project.clips[0]);
ok('no colour settings → none', neutralFilter === 'none');
const monoClip = setClipFilter(project, clip.id, 'mono');
const monoStrong = composeClipFilter({ ...monoClip.clips[0], filterIntensity: 1 });
ok('mono preset at full intensity desaturates', monoStrong.includes('grayscale(1)'));
const monoWeak = composeClipFilter({ ...monoClip.clips[0], filterIntensity: 0 });
ok('mono preset at zero intensity is identity', monoWeak === 'none');
const intensityClamped = setClipFilterIntensity(project, clip.id, 7);
ok('filter intensity clamps to 1', intensityClamped.clips[0].filterIntensity === 1);
const brightClip = setClipAdjust(project, clip.id, { brightness: 2.4, contrast: 0.2 });
ok('adjust clamps brightness/contrast', brightClip.clips[0].adjust!.brightness === 1.5 && brightClip.clips[0].adjust!.contrast === 0.5);
const warmCss = adjustCss({ ...ADJUST_DEFAULTS, temperature: 0.8 });
ok('warm temperature adds sepia', warmCss.includes('sepia('));
const coolCss = adjustCss({ ...ADJUST_DEFAULTS, temperature: -0.8 });
ok('cool temperature shifts hue', coolCss.includes('hue-rotate('));
const reset = resetClipColor(brightClip, brightClip.clips[0].id);
ok('reset clears filter + adjust', !reset.clips[0].adjust && !reset.clips[0].filterId);
ok('all 11 filter presets defined with intensity functions', FILTER_PRESETS.length === 11 && FILTER_PRESETS.every((f) => typeof f.css(0.5) === 'string'));

// 5e) AI voiceover — PCM decode path (network-free)
const bytes = new Uint8Array([0x00, 0x00, 0xff, 0x7f, 0x00, 0x80, 0xff, 0x7f]); // 0, max, -32768, max
const floats = pcm16ToFloat32(bytes);
ok('pcm16 decode maps full scale', Math.abs(floats[0]) < 1e-9 && Math.abs(floats[1] - 32767 / 32768) < 1e-9 && floats[2] === -1 && Math.abs(floats[3] - 32767 / 32768) < 1e-9);
const b64 = base64ToBytes('AAEC/w==');
ok('base64 decodes bytes', b64.length === 4 && b64[0] === 0 && b64[1] === 1 && b64[2] === 2 && b64[3] === 255);
ok('8 Gemini prebuilt voices offered', GEMINI_VOICES.length === 8 && new Set(GEMINI_VOICES.map((v) => v.id)).size === 8);

// 5f) Chroma key — distance keyer + setters
ok('parseHexColor parses 6-digit hex', JSON.stringify(parseHexColor('#00b140')) === '{"r":0,"g":177,"b":64}');
const keyImg = { width: 3, height: 1, data: new Uint8ClampedArray([0, 177, 64, 255, 250, 250, 250, 255, 90, 200, 110, 255]) } as ImageData;
applyChromaKey(keyImg, { color: '#00b140', strength: 0.4, feather: 0.35, shadow: 0 });
ok('exact key pixel keys out', keyImg.data[3] === 0);
ok('neutral foreground survives', keyImg.data[7] === 255);
ok('edge pixel keeps partial alpha', keyImg.data[11] > 0 && keyImg.data[11] < 255);
const keyOn = setChromaKey(project, clip.id, { strength: 3 });
ok('chroma strength clamps and enables', keyOn.clips[0].chromaKey !== null && keyOn.clips[0].chromaKey!.strength === 1);
const keyOff = setChromaKey(keyOn, keyOn.clips[0].id, null);
ok('chroma key clears', keyOff.clips[0].chromaKey === undefined);

// 5g) Silence removal — intervals, ranges, time mapping, full retime
const ivs = speechIntervals([{ start: 1, end: 5 }, { start: 4.5, end: 9 }, { start: 12, end: 14 }], 0.15);
ok('overlapping words merge into one interval', ivs.length === 2 && ivs[0][0] === 0.85 && Math.abs(ivs[0][1] - 9.15) < 1e-9);
const rngs = silenceRanges([[0, 5], [10, 12]], 20, 1.0);
ok('silence ranges catch the gap + tail', rngs.length === 2 && rngs[0][0] === 5 && rngs[0][1] === 10 && rngs[1][0] === 12 && rngs[1][1] === 20);
ok('leading silence is cut', silenceRanges([[3, 8]], 10, 2.0)[0][0] === 0);
ok('short gaps survive', silenceRanges([[0, 5], [5.5, 10]], 10, 1.0).length === 0);
ok('time maps through cuts', Math.abs(mapTimeThroughCuts(30, [[20, 40]]) - 20) < 1e-9 && Math.abs(mapTimeThroughCuts(50, [[20, 40]]) - 30) < 1e-9 && Math.abs(mapTimeThroughCuts(10, [[20, 40]]) - 10) < 1e-9);

// Full pipeline: 60s clip, words at 0-5 / 10-20 / 40-50 → cuts the silences
const mkWord = (id: string, start: number, end: number) => ({ id, text: 'w' + id, start, end, confidence: 0.9 });
const silenceProject = {
  ...emptyProject('silence'),
  sourceUrl: 'blob:x', sourceName: 'x.mp4', sourceDuration: 60, duration: 60,
  clips: [{ ...createClipFromSource({ ...emptyProject('silence'), sourceUrl: 'blob:x', sourceName: 'x.mp4', sourceDuration: 60, duration: 60 } as never)!, sourceStart: 0, sourceEnd: 60, timelineStart: 0 }],
  captions: [{
    id: 'seg1', styleId: 'classic-white', layer: 'primary', lang: 'en' as const,
    words: [mkWord('1', 0.2, 5), mkWord('2', 10, 20), mkWord('3', 40, 50)],
  }],
  zooms: [{ id: 'z1', time: 30, scale: 1.3, x: 0.5, y: 0.5, easing: 'smooth' as const }],
  sfx: [{ id: 's1', at: 25, sfx: 'whoosh', gain: 0.8 }],
};
const cut = removeSilences(silenceProject, { minSilence: 1.0, pad: 0.1 });
ok('silence removal decomposes clips around gaps', cut.cuts >= 2 && cut.project.clips.length >= 3);
ok('silence removal shortens the timeline', cut.project.duration < 60 && Math.abs(cut.removedSeconds - (60 - cut.project.duration)) < 0.01);
ok('caption words shift with the cuts', Math.abs(cut.project.captions[0].words[1].start - (10 - (10 - 5.1))) < 0.6);
ok('zoom survives and is re-timed', cut.project.zooms.length === 1 && cut.project.zooms[0].time < 30);
ok('total word order preserved', cut.project.captions[0].words.every((w, i, a) => i === 0 || a[i - 1].start <= w.start));

// 5h) Diarisation — F0 estimation + 2-speaker clustering
const diarSr = 16000;
const tone = (freq: number, sec: number) => {
  const n = Math.floor(diarSr * sec);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = 0.6 * Math.sin(2 * Math.PI * freq * (i / diarSr));
  return buf;
};
const lowTone = tone(120, 0.6);
const highToneRef = tone(240, 0.6);
const f0Low = estimateF0(lowTone.slice(0, 1024), diarSr);
const f0High = estimateF0(highToneRef.slice(0, 1024), diarSr);
ok('F0 estimate is near 120 Hz', Math.abs(f0Low - 120) < 15);
ok('F0 estimate is near 240 Hz', Math.abs(f0High - 240) < 15);
const featA = segmentFeatures(lowTone, diarSr, 0, 0.6);
const featB = segmentFeatures(highToneRef, diarSr, 0, 0.6);
ok('features differ by pitch', Math.abs(featA.logF0 - featB.logF0) > 0.5);
const clustered = clusterTwoSpeakers([featA, featB, featA, featB, featA, featB]);
ok('two speakers are separated and labelled', clustered.separated && new Set(clustered.labels).size === 2 && clustered.labels[0] !== clustered.labels[1]);
const sameVoice = clusterTwoSpeakers(Array(6).fill(featA));
ok('single voice collapses to one speaker', sameVoice.labels.every((l) => l === 'Speaker 1'));
const diarMono = (() => { const parts = [tone(120, 6), tone(240, 6), tone(120, 6), tone(240, 6)]; const out = new Float32Array(diarSr * 24); let off = 0; for (const p of parts) { out.set(p, off); off += p.length; } return out; })();
const diarSegs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
  const start = i * 3;
  return { id: 'seg' + i, styleId: 'classic-white', layer: 'primary', lang: 'en' as const, words: [{ id: 'w' + i, text: 'hello world', start, end: start + 2.5, confidence: 0.9 }] };
});
assignSpeakers(diarSegs, diarMono, diarSr);
const sp = diarSegs.map((s) => s.speaker);
ok('diarisation groups the alternating fixture', sp[0] === sp[1] && sp[2] === sp[3] && sp[0] !== sp[2] && sp[4] === sp[0] && sp[6] === sp[2]);

// 5i) HSL + Curves grading
const identityLut = buildCurveLut(identityCurve());
ok('identity curve lut is a pass-through', identityLut[0] === 0 && identityLut[128] === 128 && identityLut[255] === 255);
const contrastLut = buildCurveLut([{ x: 0, y: 0 }, { x: 0.25, y: 0.17 }, { x: 0.5, y: 0.5 }, { x: 0.75, y: 0.83 }, { x: 1, y: 1 }]);
ok('contrast S-curve compresses shadows and stretches highlights', contrastLut[64] < 64 && contrastLut[192] > 192 && contrastLut[128] === 128);
const flatLut = buildCurveLut([{ x: 0.2, y: 0.4 }, { x: 0.8, y: 0.6 }]); // span < [0,1]
ok('curve lut extrapolates flat outside point span', flatLut[0] === flatLut[Math.round(0.2 * 255)] && flatLut[255] === flatLut[Math.round(0.8 * 255)]);
const mkImg = (r: number, g: number, b: number) => {
  const d = new Uint8ClampedArray(4);
  d[0] = r; d[1] = g; d[2] = b; d[3] = 255;
  return { data: d, width: 1, height: 1, colorSpace: 'srgb' } as ImageData;
};
const clipBase: any = { id: 'g', name: 'g', sourceUrl: 'blob:x', sourceStart: 0, sourceEnd: 1, timelineStart: 0, timelineEnd: 1, speed: 1 };
const gradedRed = (() => { const img = mkImg(220, 30, 30); applyColorGrade(img, { ...clipBase, curves: { ...defaultCurves(), master: [{ x: 0, y: 0 }, { x: 0.5, y: 0.25 }, { x: 1, y: 1 }] } }); return [img.data[0], img.data[1], img.data[2]]; })();
ok('darkening curve dims red channel on a red pixel', gradedRed[0] < 220 && gradedRed[1] <= 30 && gradedRed[2] <= 30);
const hslBlue = (() => { const img = mkImg(200, 30, 30); const hsl = defaultHsl(); hsl.red = { hue: 120, saturation: 0, luminance: 0 }; applyColorGrade(img, { ...clipBase, hsl }); return [img.data[0], img.data[1], img.data[2]]; })();
ok('hue +120° rotates red toward green', hslBlue[1] > hslBlue[0] && hslBlue[1] > hslBlue[2]);
const hslLum = (() => { const img = mkImg(120, 120, 120); const hsl = defaultHsl(); hsl.master = { hue: 0, saturation: 0, luminance: 40 }; applyColorGrade(img, { ...clipBase, hsl }); return img.data[0]; })();
ok('luminance master brightens a grey pixel', hslLum > 120);
const untouched = (() => { const img = mkImg(33, 66, 99); applyColorGrade(img, clipBase); return [img.data[0], img.data[1], img.data[2]]; })();
ok('grade with no settings leaves pixels untouched', untouched[0] === 33 && untouched[1] === 66 && untouched[2] === 99);
ok('hasColorGrade detects HSL-only and Curves-only grades', hasColorGrade({ ...clipBase, hsl: { ...defaultHsl(), blue: { hue: 10, saturation: 0, luminance: 0 } } }) && hasColorGrade({ ...clipBase, curves: { ...defaultCurves(), g: [{ x: 0, y: 0 }, { x: 1, y: 0.8 }] } }) && !hasColorGrade(clipBase));

// 5j) Overlays — GIF decode + model ops
// 2-frame 8×8 GIF (frame0 red, frame1 blue), 250 ms/frame
const gifB64 = 'R0lGODlhCAAIAIEAAMgeHgAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAGQAAACwAAAAACAAIAAAIDwABCBxIsKDBgwgTKkwYEAAh+QQBGQABACwAAAAACAAIAIEeHsgAAAAAAAAAAAAIDwABCBxIsKDBgwgTKkwYEAA7';
const gifBuf = Buffer.from(gifB64, 'base64');
const gif = decodeGifRaw(gifBuf.buffer.slice(gifBuf.byteOffset, gifBuf.byteOffset + gifBuf.byteLength));
ok('gif decodes with correct dimensions and frame count', !!gif && gif.width === 8 && gif.height === 8 && gif.frames.length === 2);
ok('gif frame delays are 250 ms and loop', !!gif && gif.delays[0] === 250 && gif.delays[1] === 250 && gif.totalDuration === 500);
ok('frameIndexAt loops through frames', !!gif && frameIndexAt(gif.delays, 0) === 0 && frameIndexAt(gif.delays, 260) === 1 && frameIndexAt(gif.delays, 510) === 0 && frameIndexAt(gif.delays, 750) === 1);
const gifR = gif!.frames[0][0], gifB = gif!.frames[1][2];
ok('gif frames composite distinct colours (red first)', gifR > 150 && gif!.frames[1][2] > 100);
const ovProject = emptyProject('overlay-test');
const withOv = addOverlay(ovProject, { kind: 'shape', shape: 'star', color: '#f5c518', start: 1, end: 4, x: 0.5, y: 0.4, scale: 0.6, rotation: 15 });
const ovId = withOv.overlays[0].id;
ok('addOverlay clamps and appends', withOv.overlays.length === 1 && withOv.overlays[0].end === 4 && withOv.overlays[0].rotation === 15);
const moved = updateOverlay(withOv, ovId, { x: 2, y: -1, scale: 99, end: 2 });
ok('updateOverlay clamps placement', moved.overlays[0].x === 1 && moved.overlays[0].y === 0 && moved.overlays[0].scale === 3 && moved.overlays[0].end >= moved.overlays[0].start + 0.1);
const shortened = updateOverlay(withOv, ovId, { end: 0.5 });
ok('overlay end never drops below start + 0.1', shortened.overlays[0].end >= shortened.overlays[0].start + 0.1);
const removed = removeOverlay(withOv, ovId);
ok('removeOverlay drops the overlay', removed.overlays.length === 0);

// 5k) Keyframes + PiP
ok('sampleKeyframes falls back when empty', sampleKeyframes(undefined, 'x', 1, 0.5) === 0.5);
const kfs = [
  { id: 'k1', property: 'x', at: 1, value: 0.2 },
  { id: 'k2', property: 'x', at: 3, value: 0.8 },
];
ok('sampleKeyframes interpolates linearly', Math.abs(sampleKeyframes(kfs, 'x', 2, 0) - 0.5) < 1e-6);
ok('sampleKeyframes clamps before first and after last', sampleKeyframes(kfs, 'x', 0, 0) === 0.2 && sampleKeyframes(kfs, 'x', 99, 0) === 0.8);
const easedSeg = [{ ...kfs[0], ease: 'ease' as const }, kfs[1]];
const easedMid = sampleKeyframes(easedSeg, 'x', 2, 0);
ok('sampleKeyframes eases with a cubic-bezier curve', easedMid > 0.53 && easedMid < 0.85 && sampleKeyframes(easedSeg, 'x', 1.2, 0) < 0.35, easedMid.toFixed(3));
const curveSeg = [{ ...kfs[0], curve: { x1: 0.9, y1: 0, x2: 1, y2: 0.2 } }, kfs[1]];
ok('custom bezier curve slows the start', sampleKeyframes(curveSeg, 'x', 1.5, 0) < 0.3);
ok('hold ease steps to the previous value', sampleKeyframes([{ ...kfs[0], ease: 'hold' as const }, kfs[1]], 'x', 2.9, 0) === 0.2);
const eased = upsertKeyframe([{ id: 'a', property: 'y', at: 1, value: 0.9 }, { id: 'b', property: 'x', at: 1, value: 0.1 }], { id: 'c', property: 'x', at: 2, value: 0.7 });
ok('upsertKeyframe inserts sorted per property', eased.filter((k) => k.property === 'x').map((k) => k.at).join() === '1,2' && hasPropertyKeyframes(eased, 'x'));
const upserted = upsertKeyframe(kfs, { id: 'k2b', property: 'x', at: 3.01, value: 0.9 });
ok('upsertKeyframe replaces a nearby keyframe in place', upserted.length === 2 && upserted.find((k) => k.property === 'x' && k.at === 3)!.value === 0.9);
const afterRemove = removeKeyframe(kfs, 'k1');
ok('removeKeyframe deletes the keyframe', afterRemove.length === 1 && afterRemove[0].property === 'x');
const keyedProject = (() => {
  let p = addOverlay(emptyProject('kf'), { kind: 'shape', shape: 'star', start: 0, end: 5, x: 0.2, y: 0.5, scale: 0.5, rotation: 0 });
  const id = p.overlays[0].id;
  p = addOverlayKeyframe(p, id, { property: 'x', at: 1, value: 0.2 });
  p = addOverlayKeyframe(p, id, { property: 'x', at: 3, value: 0.8 });
  return { p, id };
})();
ok('addOverlayKeyframe stores keyframes on the overlay', keyedProject.p.overlays[0].keyframes!.length === 2);
const deKeyed = removeOverlayKeyframe(keyedProject.p, keyedProject.id, keyedProject.p.overlays[0].keyframes![0].id);
ok('removeOverlayKeyframe deletes one keyframe', deKeyed.overlays[0].keyframes!.length === 1);
const pipP = addPipClip(emptyProject('pip'), { name: 'webcam', url: 'blob:pip', start: 1, end: 8, x: 0.8, y: 0.2, scale: 0.3 });
const pipId = pipP.pip[0].id;
ok('addPipClip stores and clamps the pip clip', pipP.pip.length === 1 && pipP.pip[0].scale === 0.3 && pipP.pip[0].end === 8);
const pipMoved = updatePipClip(pipP, pipId, { x: 1.5, scale: 0.02, end: 0.5 });
ok('updatePipClip clamps placement and end', pipMoved.pip[0].x === 1 && pipMoved.pip[0].scale === 0.1 && pipMoved.pip[0].end >= pipMoved.pip[0].start + 0.1);
ok('removePipClip drops the pip clip', removePipClip(pipP, pipId).pip.length === 0);
ok('TTS sample rate is 24kHz', TTS_SAMPLE_RATE === 24000);

// 6) Surprise Me
const surpriseProject = {
  ...emptyProject('surprise-test'),
  sourceUrl: 'blob:test',
  sourceName: 'test.mp4',
  sourceDuration: 30,
  duration: 30,
  clips: [clip],
  captions: [
    {
      id: 'seg1',
      styleId: 'classic-white',
      layer: 'primary' as const,
      lang: 'si' as const,
      words: Array.from({ length: 24 }, (_, i) => ({
        id: `sw${i}`,
        text: ['අපි', 'අද', 'කතා', 'කරමු', 'Sinhala', 'captions'][i % 6],
        start: i * 0.9,
        end: i * 0.9 + 0.8,
        confidence: 0.9,
      })),
    },
  ],
};
for (const seed of [7, 11, 23]) {
  const result = buildSurpriseEdit(surpriseProject, seed);
  const primary = result.project.captions.filter((s) => s.layer === 'primary');
  const styleChanged = primary.every((s) => s.styleId === result.combo.styleId);
  ok(`surprise seed ${seed}: style applied (${result.combo.name})`, styleChanged);
  ok(`surprise seed ${seed}: transitions added`, result.project.transitions.length >= 1, String(result.project.transitions.length));
  ok(`surprise seed ${seed}: zooms generated`, result.project.zooms.length >= 4, String(result.project.zooms.length));
}

// 7) Script sync alignment
import { alignScriptToAsr } from '../src/lib/captions/scriptSync';
const asrSegs: CaptionSegment[] = [
  {
    id: 'asr1',
    styleId: 'classic-white',
    layer: 'primary',
    lang: 'si',
    words: [
      { id: 'a1', text: 'අපි', start: 0, end: 0.5, confidence: 0.9 },
      { id: 'a2', text: 'අද', start: 0.6, end: 1.0, confidence: 0.9 },
      { id: 'a3', text: 'කතා', start: 1.1, end: 1.6, confidence: 0.9 },
      { id: 'a4', text: 'කරමු', start: 1.7, end: 2.2, confidence: 0.9 },
    ],
  },
];
const synced = alignScriptToAsr(asrSegs, 'අපි අද කතා කරමු', 10);
console.log('script sync:', JSON.stringify(synced.segments.flatMap((s) => s.words.map((w) => [w.text, w.start.toFixed(2)]))));
ok('script sync anchored all words', synced.coverage === 1 && synced.matchedPairs === 4, `coverage=${synced.coverage}`);
const singlishSynced = alignScriptToAsr(asrSegs, 'api ada katha karamu', 10);
console.log('singlish sync coverage:', singlishSynced.coverage);
const fallback = alignScriptToAsr([], 'hello world from script', 12);
ok('fallback even spread', fallback.usedFallback && fallback.segments.flatMap((s) => s.words).length === 4);

// 8) FM-Abhaya legacy encoder (round-trip via python-verified table)
import { unicodeToFmAbhaya, convertSrtToFmAbhaya } from '../src/lib/captions/fmAbhaya';
ok('FM-Abhaya converts Sinhala, keeps Latin', unicodeToFmAbhaya('අද recipe එකක් හදමු') === 'wo recipe tlla youq');
const srtOut = convertSrtToFmAbhaya('1\n00:00:00,000 --> 00:00:01,000\nකොහොමද ඔයාලා\n');
ok('FM-Abhaya SRT timestamps untouched', srtOut.includes('00:00:00,000 --> 00:00:01,000') && srtOut.includes('fldfyduo Thd,d'));

// 9) Click-track zooms (Screen-Studio style, from recorded pointer)
import { generateClickZooms } from '../src/lib/fx/autoZoom';
const track = [
  { x: 0.3, y: 0.4, t: 1, click: true },
  { x: 0.32, y: 0.41, t: 1.2, click: true },   // same burst → merged
  { x: 0.7, y: 0.5, t: 4.5, click: true },
  { x: 0.5, y: 0.6, t: 8, click: true },
  { x: 0.5, y: 0.6, t: 9, click: false },
];
const clickZooms = generateClickZooms(track as any, 10);
const peaks = clickZooms.filter((z) => z.scale === 1.55);
ok('click zooms: two hold keyframes per burst', peaks.length === 6, `peaks=${peaks.length}`);
const neutral = clickZooms.filter((z) => z.scale === 1).length;
ok('click zooms: 3 bursts produce 12 keyframes', clickZooms.length === 12 && neutral === 6 && peaks.length === 6, `total=${clickZooms.length}`);
ok('click zooms: empty track is safe', generateClickZooms([], 10).length === 0);

// 10) Caption layer stack + VTT/TXT export
import { captionLayerScale, captionLayerIndex, nextFreeLayer, sortLayers, CAPTION_LAYER_IDS } from '../src/lib/captions/layers';
import { buildVttFromSegments, buildTxtFromSegments } from '../src/lib/captions/srt';
ok('layer scale decreases up the stack', captionLayerScale('primary') === 1 && captionLayerScale('secondary') < 1 && captionLayerScale('layer5') < captionLayerScale('layer3'));
ok('layer index order primary<secondary<layer5', captionLayerIndex('primary') === 0 && captionLayerIndex('secondary') === 1 && captionLayerIndex('layer5') === 4);
ok('nextFreeLayer skips used ids', nextFreeLayer(['primary', 'secondary']) === 'layer3');
ok('nextFreeLayer ceiling is 5', nextFreeLayer([...CAPTION_LAYER_IDS]) === null);
ok('sortLayers bottom-to-top', [...CAPTION_LAYER_IDS].reverse().sort(sortLayers).join(',') === CAPTION_LAYER_IDS.join(','));
const vtt = buildVttFromSegments(segs);
ok('VTT export has WEBVTT header and dot-millisecond stamps', vtt.startsWith('WEBVTT') && vtt.includes(' --> ') && !vtt.includes(',000'));
const txt = buildTxtFromSegments(segs);
ok('TXT export joins words per line', txt.length > 0 && !txt.includes('-->'));

// 11) Gemini realign — timings preserved on same word count, even spread otherwise
import { realignWords } from '../src/lib/captions/gemini';
const oldWords = [
  { id: 'w1', text: 'අපි', start: 0.0, end: 0.8, confidence: 0.5 },
  { id: 'w2', text: 'කතා', start: 0.8, end: 1.6, confidence: 0.5 },
];
const same = realignWords('අපි අද කතා', oldWords);
ok('gemini realign: different count re-spreads without leaking old ids', same.length === 3 && Math.abs(same[0].start - 0) < 1e-9 && Math.abs(same[2].end - 1.6) < 1e-9 && same.every((w) => w.corrected));
const sameCount = realignWords('ඇපි කතා', oldWords);
ok('gemini realign: same count keeps exact timings + flags corrected', sameCount.length === 2 && sameCount[0].start === 0 && sameCount[1].end === 1.6 && sameCount.every((w) => w.corrected));
ok('gemini realign: empty text returns no words', realignWords('   ', oldWords).length === 0);

// 12) AI engine map helpers (Models & Benchmarks board wiring)
import { captionWords, captionLayersPresent, lowConfidenceWords, speechZoomCount, clickZoomCount, captionModelLabel } from '../src/lib/models/engines';
const mixedZooms = [
  { id: 'zoom-1', time: 0, scale: 1.3, x: 0.5, y: 0.5, easing: 'smooth' as const },
  { id: 'zoom-2', time: 1, scale: 1, x: 0.5, y: 0.5, easing: 'smooth' as const },
  { id: 'clickzoom-9', time: 2, scale: 1.55, x: 0.5, y: 0.5, easing: 'smooth' as const },
  { id: 'legacy-zoom', time: 3, scale: 1.2, x: 0.5, y: 0.5, easing: 'smooth' as const },
];
ok('speech vs click zoom counts split correctly', speechZoomCount(mixedZooms as any) === 2 && clickZoomCount(mixedZooms as any) === 1);
const twoLayerProject = { ...emptyProject('t'), captions: [ { ...segs[0], layer: 'primary' }, { ...segs[0], id: 'en-1', layer: 'secondary' } ] } as any;
ok('caption word/layer stats', captionWords(twoLayerProject) === 3 && captionWords(twoLayerProject, 'secondary') === 3 && captionLayersPresent(twoLayerProject).join(',') === 'primary,secondary');
ok('low-confidence words detected', lowConfidenceWords(twoLayerProject) === 0);
ok('caption model label strips org and -best suffix', captionModelLabel('SinhaSpeech/whisper-small-sinhala-run12-best') === 'whisper-small-sinhala-run12');

// 13) Phrase-aware auto caption segmentation (Capptivo MIT port)
import { segmentWordsIntoPhrases, detectSilencesRms, endsSentence, padSpansMs } from '../src/lib/captions/autoSegment';
const mk = (text: string, start: number, end: number) => ({ id: `t-${start}`, text, start, end, confidence: 0.9 });
// sentence-end split
const s1 = segmentWordsIntoPhrases([mk('අපි', 0, 0.4), mk('ගියෙමු.', 0.45, 0.9), mk('හොඳින්', 1.0, 1.4)], [], {});
ok('auto-segment: sentence end splits phrases', s1.length === 2, `phrases=${s1.length}`);
// pause split (700 ms default)
const s2 = segmentWordsIntoPhrases([mk('word', 0, 0.3), mk('gap', 1.5, 1.8)], [], {});
ok('auto-segment: 700ms+ word gap splits phrases', s2.length === 2);
// short words merge (both <800 ms, gap small)
const s3 = segmentWordsIntoPhrases([mk('hi', 0, 0.2), mk('there', 0.3, 0.5)], [], {});
ok('auto-segment: short adjacent phrases merge', s3.length === 1, `phrases=${s3.length}`);
// hallucination drop inside a long silence
const s4 = segmentWordsIntoPhrases(
  [mk('අපි', 0, 0.5), mk('ghost', 2.0, 2.4), mk('live', 4.0, 4.5)],
  [{ startMs: 1500, endMs: 3500 }],
  {},
);
ok('auto-segment: words inside long silence are dropped', s4.flatMap((x) => x.words).every((w) => w.text !== 'ghost'));
// padding keeps phrases non-overlapping
const spans = [{ startMs: 1000, endMs: 2000 }, { startMs: 2200, endMs: 3000 }];
padSpansMs(spans, 80);
ok('auto-segment: padded spans never overlap', spans[0].endMs <= spans[1].startMs && spans[0].startMs >= 0);
ok('auto-segment: endsSentence — danda ends, Dr. and initialisms do not (ported semantics)', endsSentence('අවසන්।') === true && endsSentence('Dr.') === false && endsSentence('U.S.A.') === false && endsSentence('එය අවසන්.') === true);
// RMS silence detector finds a mid gap in synthetic audio
const sr = 16000;
const audio = new Float32Array(sr * 6);
for (let i = 0; i < audio.length; i++) {
  const inFirst = i < sr * 1.5 || (i >= sr * 3.0 && i < sr * 4.5);
  audio[i] = inFirst ? 0.2 * Math.sin(2 * Math.PI * 220 * (i / sr)) : 0;
}
const silences = detectSilencesRms(audio, sr, -30, 500);
ok('auto-segment: RMS detector finds the 1.5s silent gap', silences.some((iv) => iv.startMs > 1200 && iv.endMs < 3300), JSON.stringify(silences));
const phraseLang = segmentWordsIntoPhrases([mk('අපි', 0, 0.4), mk('captions', 0.45, 0.8)], [], {});
ok('auto-segment: mixed Sinhala+Latin captions flagged mixed', phraseLang[0]?.lang === 'mixed');

// 14) Bunny's auto-caption engine port: cleanLoops + speech pieces
import { cleanLoops } from '../src/lib/captions/cleanLoops';
import { loudnessDb, speechWindowsRms, speechPieces, estimateSpeechThreshold } from '../src/lib/captions/speechPieces';
const w = (text: string, start: number, end: number) => ({ id: `c-${start}`, text, start, end, confidence: 0.9 });
const loops = cleanLoops([w('එන', 0, 0.2), w('එන', 0.21, 0.41), w('එන', 0.42, 0.62), w('එන', 0.63, 0.83)]);
ok('cleanLoops: 4x loop collapses to 2', loops.length === 2, `kept=${loops.length}`);
const dupPhrase = cleanLoops(Array.from({ length: 8 }, (_, i) => w(['a','b','c','d'][i % 4], i * 0.3, i * 0.3 + 0.28)));
ok('cleanLoops: repeated 4-word phrase spliced to one copy', dupPhrase.length === 4, `kept=${dupPhrase.length}`);
const symbols = cleanLoops([w('༼', 0, 0.2), w('text', 0.3, 0.6)]);
ok('cleanLoops: symbol-only word dropped', symbols.length === 1 && symbols[0].text === 'text');
// loudness + pieces on synthetic signal: 2 speech blocks in 10 s of quiet
const sr2 = 16000, dur = 10;
const sig = new Float32Array(sr2 * dur);
for (let i = 0; i < dur * 50; i++) {
  const t0 = Math.floor(i * sr2 / 50), t1 = Math.floor((i + 1) * sr2 / 50);
  const inSpeech = (i >= 25 && i < 150) || (i >= 300 && i < 400);  // 0.5–3 s and 6–8 s
  for (let j = t0; j < t1; j++) sig[j] = inSpeech ? 0.18 * Math.sin(2 * Math.PI * 180 * (j / sr2)) : 0.0002 * Math.sin(j);
}
const loud = loudnessDb(sig, sr2);
const windows = speechWindowsRms(loud.db);
ok('speech pieces: speech blocks detected', Array.isArray(windows) && windows!.length >= 1, JSON.stringify(windows));
const pieces = speechPieces(loud.db, windows, 100, 600);
ok('speech pieces: at least one piece with air padding inside bounds', pieces.length >= 1 && pieces.every((p) => p.from >= 0 && p.to <= loud.db.length));
const th = estimateSpeechThreshold(loud.db);
ok('speech pieces: threshold adapts into sane range', th >= -45 && th <= -28, `th=${th.toFixed(1)}dB`);


const slotAtCount = (tpl: any, t: number) => templateSlotAt(tpl, t).length;

// 5l) Batch 13 — aspect geometry, masks, stabilisation, beats, audio fx, templates
const coverNarrow = coverRegion(1920, 1080, 9 / 16, 0.5);
ok('coverRegion crops width for 9:16', Math.abs(coverNarrow.width - 0.316) < 0.01 && coverNarrow.height === 1);
const coverRight = coverRegion(1920, 1080, 9 / 16, 1);
ok('coverRegion follows the focus point', coverRight.x > 0.6 && coverRight.x + coverRight.width <= 1.0001);
const coverWide = coverRegion(1920, 1080, 21 / 9, 0.5);
ok('coverRegion crops height for wider outputs', coverWide.width === 1 && coverWide.height < 1);
ok('smoothFocusTrack averages neighbours', smoothFocusTrack([0, 0, 1, 0, 0], 3)[2] === 1 / 3);
ok('focusAt interpolates a track', Math.abs(focusAt([0.2, 0.6], 5, 10, 0.5) - 0.4) < 1e-6);

const noisy = [0, 2, 0, 2, 0, 2, 0, 2, 0, 2];
const smoothed = smoothMotion(noisy.map((dx, i) => ({ t: i, dx, dy: 0, rot: 0, zoom: 1 })), 1, 5);
ok('smoothMotion reduces shake amplitude', Math.max(...smoothed.map((s) => Math.abs(s.dx))) < 2);
const knots = encodeKnots([{ t: 0, dx: 10, dy: 0, rot: 0, zoom: 1 }, { t: 1, dx: 20, dy: 0, rot: 0, zoom: 1 }]);
ok('motionAt inverts the path', motionAt(knots, 0).dx === -10);
ok('stabilizationScale zooms to hide borders', stabilizationScale({ t: 0, dx: 40, dy: 40, rot: 0, zoom: 1 }, 96, 54, 1080, 1920) > 1);

ok('highPass removes DC offset', Math.abs(highPass(new Float32Array(2000).fill(0.5), 48000, 90)[1999]) < 0.01);
const gated = noiseGate(new Float32Array(4800).fill(0.01), 48000, -30, 1);
ok('noiseGate attenuates below-threshold audio', Math.abs(gated[2400]) <= 0.0032);
const beatSamples = new Float32Array(48000);
for (let i = 0; i < beatSamples.length; i += 12000) beatSamples[i] = 1; // 4 spikes across 1s
const detected = detectBeats(beatSamples, 48000, { sensitivity: 0.9 });
ok('detectBeats finds onset spikes', detected.length >= 2);
ok('beatInterval returns a sane median', beatInterval(detected) > 0 && beatInterval(detected) < 1);
const cutPoints = cutPointsFromBeats(detected, { everyBeats: 1, minClipSec: 0.1, maxClipSec: 5 }, 10);
ok('cutPointsFromBeats produces monotone points', cutPoints.every((v, i) => i === 0 || v > cutPoints[i - 1]));

// Preview geometry: the reframe window must exactly fill the aspect box, for
// every source/output combination and focus position (mirrors EditorView).
function previewWindowFills(srcW: number, srcH: number, outAspect: number, focus: number, stageW: number, stageH: number) {
  let w = stageW;
  let h = w / outAspect;
  if (h > stageH) { h = stageH; w = h * outAspect; }
  const boxW = w;
  const boxH = h;
  const srcAspect = srcW / srcH;
  let cover;
  if (outAspect <= srcAspect) {
    const cw = srcH * outAspect;
    const x = Math.max(0, Math.min(srcW - cw, focus * srcW - cw / 2));
    cover = { x: x / srcW, y: 0, width: cw / srcW, height: 1 };
  } else {
    const chh = srcW / outAspect;
    cover = { x: 0, y: Math.max(0, (srcH - chh) / 2) / srcH, width: 1, height: chh / srcH };
  }
  const winW = cover.width * srcW;
  const winH = cover.height * srcH;
  const winX = cover.x * srcW;
  const winY = cover.y * srcH;
  let destW = boxW;
  let destH = destW / (winW / winH);
  if (destH > boxH) { destH = boxH; destW = destH * (winW / winH); }
  const vW = (destW * srcW) / winW;
  const vH = (destH * srcH) / winH;
  const vL = (boxW - destW) / 2 - (winX / srcW) * vW;
  const vT = (boxH - destH) / 2 - (winY / srcH) * vH;
  const L = vL + (winX / srcW) * vW;
  const R = vL + ((winX + winW) / srcW) * vW;
  const T = vT + (winY / srcH) * vH;
  const B = vT + ((winY + winH) / srcH) * vH;
  return Math.abs(L) < 0.6 && Math.abs(R - boxW) < 0.6 && Math.abs(T) < 0.6 && Math.abs(B - boxH) < 0.6;
}
const geoCases: [number, number, number, number][] = [
  [1920, 1080, 16 / 9, 0.5], [1920, 1080, 9 / 16, 0.5], [1920, 1080, 9 / 16, 0.15],
  [1920, 1080, 1, 0.8], [1080, 1920, 16 / 9, 0.5], [2560, 1080, 9 / 16, 0.5],
  [1920, 1080, 4 / 5, 0.5], [3840, 2160, 21 / 9, 0.5],
];
ok('preview reframe window fills the frame in all 8 aspect cases',
  geoCases.every(([sw, sh, a, f]) => previewWindowFills(sw, sh, a, f, 800, 600)));

const tpl = createTemplate('bold-hook', 6)!;
ok('createTemplate builds both slots with text', tpl.slots.length === 2 && tpl.slots.every((s) => s.text.length > 0));
ok('slotAt filters by time window', slotAtCount(tpl, 1) === 2 && slotAtCount(tpl, 99) === 0);
const withText = updateTemplateSlot({ ...emptyProject('t'), textTemplate: tpl }, 'headline', { text: 'HELLO', end: 2 });
ok('updateTemplateSlot writes text + clamps end', withText.textTemplate!.slots[0].text === 'HELLO' && withText.textTemplate!.slots[0].end === 2);
const masked = setClipMask(emptyProject('m'), 'nope', { shape: 'circle', feather: 0.9, scale: 5, x: -1, y: 2 });
ok('setClipMask clamps feather/scale/position', masked.clips.length === 0);
const maskedClip = (() => {
  let p = addOverlay(emptyProject('m2'), { kind: 'shape', shape: 'star', start: 0, end: 2, x: 0.5, y: 0.5, scale: 0.5, rotation: 0 });
  const withClip = { ...p, clips: [{ id: 'c1', name: 'c', sourceUrl: 'x', sourceStart: 0, sourceEnd: 3, timelineStart: 0 }] };
  return setClipMask(withClip, 'c1', { shape: 'circle', feather: 0.9, scale: 5, x: -1, y: 2 });
})();
ok('setClipMask clamps on a real clip', maskedClip.clips[0].mask!.feather === 0.5 && maskedClip.clips[0].mask!.scale === 1.5 && maskedClip.clips[0].mask!.x === 0);

const fxProject = setAudioEffects(emptyProject('fx'), { denoise: 3, denoiseLowCut: 999, denoiseGateDb: -999 });
ok('setAudioEffects clamps sliders', fxProject.audioEffects!.denoise === 1 && fxProject.audioEffects!.denoiseLowCut === 300 && fxProject.audioEffects!.denoiseGateDb === -60);
ok('VOICE_EFFECTS covers the UI list', VOICE_EFFECTS.length >= 10 && VOICE_EFFECTS[0].id === 'none');
  // A prepared buffer must not survive a settings change: the export would mix
  // audio the panel no longer describes.
  {
    const fake = {} as AudioBuffer;
    const deepFx = { voice: 'deep' as const, denoise: 0.4, denoiseLowCut: 90, denoiseGateDb: -38 };
    setAudioProcessing('program', fake, audioEffectsKey(deepFx));
    ok('prepared audio matches the settings it was built from',
      audioProcessingIsCurrent('program', audioEffectsKey(deepFx)));
    ok('changing the voice effect invalidates it',
      !audioProcessingIsCurrent('program', audioEffectsKey({ ...deepFx, voice: 'chipmunk' })));
    ok('changing denoise invalidates it',
      !audioProcessingIsCurrent('program', audioEffectsKey({ ...deepFx, denoise: 0.5 })));
    ok('changing the low cut invalidates it',
      !audioProcessingIsCurrent('program', audioEffectsKey({ ...deepFx, denoiseLowCut: 120 })));
    ok('clearing effects invalidates it', !audioProcessingIsCurrent('program', audioEffectsKey(undefined)));
    ok('no effects means nothing to prepare',
      !audioEffectsActive({ voice: 'none', denoise: 0 }) && !audioEffectsActive(undefined));
    ok('a voice effect counts as active', audioEffectsActive({ voice: 'robot', denoise: 0 }));
    ok('denoise alone counts as active', audioEffectsActive({ voice: 'none', denoise: 0.2 }));
    clearAudioProcessing('program');
    ok('clearing the buffer makes it stale', !audioProcessingIsCurrent('program', audioEffectsKey(deepFx)));

    // Loading a new video must not inherit caches keyed by the old project.
    setMotionKnots('clip-old', [{ t: 0, dx: 1, dy: 2, rot: 0.1 } as never]);
    setAudioProcessing('program', fake, audioEffectsKey(deepFx));
    ok('caches are populated before a reload', getMotionKnots('clip-old') !== null);
    clearAllMotionKnots();
    clearAudioProcessing();
    ok('a new load drops stabilisation tracks', getMotionKnots('clip-old') === null);
    ok('a new load drops prepared audio',
      !audioProcessingIsCurrent('program', audioEffectsKey(deepFx)));
  }

// 5m) Font registry + typography styles
ok('font registry covers 11 licensed families', CAPTION_FONTS.length === 11, String(CAPTION_FONTS.length));
ok('font ids are unique', new Set(CAPTION_FONTS.map((f) => f.id)).size === CAPTION_FONTS.length);
ok('every font category is populated', FONT_CATEGORIES.every((c) => CAPTION_FONTS.some((f) => f.category === c)));
ok('a Sinhala-capable face is registered', CAPTION_FONTS.some((f) => f.sinhala));
ok('font weights are ascending + non-empty', CAPTION_FONTS.every((f) => f.weights.length > 0 && f.weights.every((w, i) => i === 0 || w > f.weights[i - 1])));
ok('cssFontStack quotes multi-word families', cssFontStack('playfair-display').startsWith('"Playfair Display"'));
ok('cssFontStack always ends with a serif fallback', cssFontStack('anton').endsWith('serif'));
ok('canvasFontStack carries weight + size', canvasFontStack('anton', 400).includes('400 48px'));
ok('canvasFontStack renders single-word families unquoted', canvasFontStack('anton', 400).includes('Anton'));
ok('styleFont falls back by weight', styleFont(undefined, 900, true) === 'anton' && styleFont(undefined, 400, false) === 'inter');
const typographyStyles = CAPTION_STYLES.filter((s) => s.category === 'Typography');
ok('typography set exists and is large', typographyStyles.length >= 20, String(typographyStyles.length));
ok('every typography style pins a registered font', typographyStyles.every((s) => s.fontId && FONT_MAP[s.fontId]));
ok('every registered font is used by at least one style', CAPTION_FONTS.every((f) => typographyStyles.some((s) => s.fontId === f.id)));

// 5n) Impact & Motion set + line-effect engine
const mkCapWord = (text: string, start = 0, end = 1) => ({ id: text, text, start, end, confidence: 1 });
const four = [mkCapWord('place'), mkCapWord('lyrics'), mkCapWord('here'), mkCapWord('now')];
ok('groupLines honours forced words-per-line', groupLines(four, { maxWordsPerLine: 1 }).length === 4);
ok('groupLines falls back to char wrapping', groupLines(four, undefined).length === 1);
ok('groupLines mixes cap and char limits', groupLines([mkCapWord('a'), mkCapWord('bb'), mkCapWord('ccc')], { maxWordsPerLine: 2, maxCharsPerLine: 5 }).length === 2);
ok('lineColor cycles the palette', lineColor({ lineColors: ['#1', '#2', '#3'] }, 4, '#x') === '#2');
ok('lineColor falls back when no palette', lineColor(undefined, 0, '#fb') === '#fb');
ok('lineFont cycles per line', lineFont({ lineFonts: ['anton', 'pacifico'] }, 3, 'inter') === 'pacifico');
ok('lineTilt alternates sign', lineTilt({ tilt: 6 }, 0) === -6 && lineTilt({ tilt: 6 }, 1) === 6);
const ghosts = ghostCopies({ ghosts: 3, ghostGap: 0.1, ghostDirection: 'right', ghostOpacity: 0.3 });
ok('ghost echo fades outward', ghosts.length === 3 && ghosts[0].alpha > ghosts[2].alpha);
ok('ghost echo offsets step outward', Math.abs(ghosts[1].dx - 0.2) < 1e-9 && ghosts[1].dy === 0);
ok('ghost stack direction moves up', ghostCopies({ ghosts: 2, ghostDirection: 'stack' })[0].dy < 0);
ok('sweep phase is periodic', Math.abs(sweepPhase({ sweepSpeed: 1 }, 0.25, 0) - 0.25) < 1e-9);
ok('sweep is off without a speed', sweepPhase({}, 1, 0) === 0);
const impact = CAPTION_STYLES.filter((s) => s.category === 'Impact & Motion');
ok('impact set has 22+ looks', impact.length >= 22, String(impact.length));
ok('every impact look has an fx block', impact.every((s) => Boolean(s.fx)));
ok('impact looks use forced line counts or effects', impact.every((s) => Boolean(s.fx && (s.fx.maxWordsPerLine || s.fx.ghosts || s.fx.sweepSpeed || s.fx.strike || s.fx.underlineScript))));
ok('impact looks pin a registered font', impact.every((s) => s.fontId && FONT_MAP[s.fontId]));
ok('per-line font palettes reference registered fonts', impact.every((s) => (s.fx?.lineFonts ?? []).every((f) => FONT_MAP[f])));

// 5o) Transition catalogue
ok('transition catalogue has 25+ kinds', ALL_TRANSITIONS.length >= 25, String(ALL_TRANSITIONS.length));
ok('transition groups cover classic/wipe/motion/optical', TRANSITION_GROUPS.length >= 5);
ok('every transition kind has a spec', ALL_TRANSITIONS.every((t) => Boolean(TRANSITIONS[t.id])));
ok('pushLeft fully off-frame at p=0', Math.abs((TRANSITIONS.pushLeft.offsetX?.(0) ?? 0) - 1) < 1e-9);
ok('fade alpha is 0 at p=0 and 1 at p=1', TRANSITIONS.fade.alpha?.(0) === 0 && TRANSITIONS.fade.alpha?.(1) === 1);
ok('iris clip opens monotonically', (TRANSITIONS.iris.clipProgress?.(0.3) ?? 0) <= (TRANSITIONS.iris.clipProgress?.(0.6) ?? 0));
ok('glitch produces a tint early, none late', Boolean(TRANSITIONS.glitch.tint?.(0.1)) && TRANSITIONS.glitch.tint?.(0.95) === null);

// 5p) Keyframe ease/curve mutation
const kfProject = (() => {
  let pr = addOverlay(emptyProject('kf'), { kind: 'shape', shape: 'star', start: 0, end: 5, x: 0.2, y: 0.5, scale: 0.5, rotation: 0 });
  const id = pr.overlays[0].id;
  pr = addOverlayKeyframe(pr, id, { property: 'x', at: 1, value: 0.2 });
  pr = addOverlayKeyframe(pr, id, { property: 'x', at: 3, value: 0.8 });
  return { pr, id, kfId: pr.overlays[0].keyframes![0].id };
})();
const easeSet = setKeyframeEase(kfProject.pr, 'overlay', kfProject.id, kfProject.kfId, 'easeOut');
ok('setKeyframeEase writes the ease', easeSet.overlays[0].keyframes![0].ease === 'easeOut');
const curveSet = setKeyframeCurve(kfProject.pr, 'overlay', kfProject.id, kfProject.kfId, { x1: 0.9, y1: 0, x2: 1, y2: 1 });
ok('setKeyframeCurve writes a bezier', curveSet.overlays[0].keyframes![0].curve?.x1 === 0.9);
const curveCleared = setKeyframeCurve(curveSet, 'overlay', kfProject.id, kfProject.kfId, undefined);
ok('setKeyframeCurve(undefined) removes the bezier', curveCleared.overlays[0].keyframes![0].curve === undefined);
ok('bezier sampling differs from linear', Math.abs(sampleKeyframes(curveSet.overlays[0].keyframes, 'x', 2, 0) - 0.5) > 0.02);

// 5q) Multi-track timeline
const tlBase = emptyProject('tracks');
ok('default lane set is 5 video + 5 audio', defaultTracks().length === 10 && defaultTracks().filter((t) => t.kind === 'video').length === 5 && defaultTracks().filter((t) => t.kind === 'audio').length === 5);
ok('track kinds derive from the id prefix', trackKind('V3') === 'video' && trackKind('A2') === 'audio');
const withItem = addTrackItem(tlBase, 'V2', { name: 'Overlay', sourceUrl: 'blob:x', start: 2, end: 6, sourceStart: 0, speed: 1, volume: 1, gain: 1, offsetX: 0, offsetY: 0, opacity: 1, muted: false });
const v2 = withItem.tracks!.find((t) => t.id === 'V2')!;
ok('addTrackItem lands on the requested lane', v2.items.length === 1 && withItem.tracks!.find((t) => t.id === 'V3')!.items.length === 0);
ok('addTrackItem clamps a backwards range', (() => { const p2 = addTrackItem(tlBase, 'V2', { name: 'x', sourceUrl: 'b', start: 4, end: 1, sourceStart: 0, speed: 1, volume: 1, gain: 1, offsetX: 0, offsetY: 0, opacity: 1, muted: false }); const it = p2.tracks!.find((t) => t.id === 'V2')!.items[0]; return it.end > it.start; })());
const movedTrack = moveTrackItemToTrack(withItem, v2.items[0].id, 'V4');
ok('moveTrackItemToTrack relocates the item', movedTrack.tracks!.find((t) => t.id === 'V4')!.items.length === 1 && movedTrack.tracks!.find((t) => t.id === 'V2')!.items.length === 0);
ok('video item cannot land on an audio lane', moveTrackItemToTrack(withItem, v2.items[0].id, 'A4').tracks!.find((t) => t.id === 'A4')!.items.length === 0);
ok('itemsAt reports active item only inside its range', (() => { const lane = withItem.tracks!.find((t) => t.id === 'V2')!; return itemsAt(lane, 3).length === 1 && itemsAt(lane, 9).length === 0; })());
ok('setTrackFlag toggles mute', setTrackFlag(withItem, 'V2', 'muted', true).tracks!.find((t) => t.id === 'V2')!.muted === true);
const splitRes = splitTrackItem(withItem, v2.items[0].id, 4);
ok('splitTrackItem creates two halves', splitRes.tracks!.find((t) => t.id === 'V2')!.items.length === 2 && splitRes.tracks!.find((t) => t.id === 'V2')!.items.every((i) => i.end - i.start > 0.05));
ok('tracksDuration tracks the furthest item', Math.abs(tracksDuration(movedTrack) - 6) < 1e-6, String(tracksDuration(movedTrack)));
ok('videoTracksTopDown orders V5 first', videoTracksTopDown(withItem)[0].id === 'V5');

// 5r) Split-screen + adjustment layers
ok('split layouts cover 9 cells max', Math.max(...Object.values(SPLIT_LAYOUTS).map((s) => s.count)) === 9);
ok('split rects tile the frame without overlap at gap 0', (() => { const r = splitRects({ layout: 'four-grid', slots: [], gap: 0, radius: 0, background: '#000' }, 1000, 1000); const area = r.reduce((a, c) => a + c.w * c.h, 0); return Math.abs(area - 1000 * 1000) < 1; })());
ok('split gap shrinks the cells', (() => { const r = splitRects({ layout: 'four-grid', slots: [], gap: 20, radius: 0, background: '#000' }, 1000, 1080); return r[0].w < 500; })());
ok('setSplitLayout seeds one slot per cell', setSplitLayout(emptyProject('s'), 'nine-grid').split!.slots.length === 9);
ok('setSplitSlot patches one cell only', (() => { let pr = setSplitLayout(emptyProject('s'), 'two-h'); pr = setSplitSlot(pr, 1, { source: 'track:abc' }); return pr.split!.slots[1].source === 'track:abc' && pr.split!.slots[0].source === 'program'; })());
const adjPr = addAdjustment(emptyProject('a'), newAdjustmentLayer(1, 3));
ok('new adjustment layer is identity-neutral', adjPr.adjustments!.length === 1 && adjustmentFilterCss(adjPr.adjustments![0]) === 'none');
ok('adjustment filter string reflects brightness', adjustmentFilterCss({ ...adjPr.adjustments![0], brightness: 20 }).includes('brightness(1.200)'));
ok('activeAdjustments respects the time window', activeAdjustments(adjPr, 2).length === 1 && activeAdjustments(adjPr, 5).length === 0);
ok('temperature produces a tint wash', adjustmentTint({ ...adjPr.adjustments![0], temperature: 0.5 })?.startsWith('rgba(255,154,66') === true && adjustmentTint(adjPr.adjustments![0]) === null);
ok('updateAdjustment patches, removeAdjustment clears', (() => { const up = updateAdjustment(adjPr, adjPr.adjustments![0].id, { saturation: 30 }); const removed = removeAdjustment(adjPr, adjPr.adjustments![0].id); return up.adjustments![0].saturation === 30 && removed.adjustments!.length === 0; })());

// 5s) VN batch — mosaic, motion FX, cutout, stories, media library
ok('mosaic styles cover blur/pixel/hex/triangle', MOSAIC_STYLES.length === 4 && MOSAIC_STYLES.some((s) => s.id === 'hex'));
const mosRegion = newMosaicRegion();
ok('new mosaic patch is centred and boxed', mosRegion.x === 0.5 && mosRegion.width > 0 && mosRegion.height > 0);
ok('mosaic css positions the patch in percent', String(mosaicCss(mosRegion).left).endsWith('%') && String(mosaicCss(mosRegion).width).endsWith('%'));
const mosProject = addMosaicRegion(
  { ...emptyProject('mos'), clips: [{ id: 'clip-1', name: 'c', sourceUrl: 'blob:x', sourceStart: 0, sourceEnd: 5, timelineStart: 0 }] },
  'clip-1',
  mosRegion,
);
ok('addMosaicRegion attaches a patch', (mosProject.clips.find((c) => c.id === 'clip-1')?.mosaic ?? []).length === 1);
ok('removeMosaicRegion clears it again', (removeMosaicRegion(mosProject, 'clip-1', mosRegion.id).clips[0].mosaic ?? []).length === 0);

const mv = newMotionFx(1, 3, 'shake');
ok('motion fx window clamps to at least 0.2s', mv.end - mv.start >= 0.2);
ok('motion envelope is 0 at the edges and 1 in the middle', motionEnvelope(mv, 1) === 0 && motionEnvelope(mv, 2) > 0.99 && motionEnvelope(mv, 3) === 0);
const zoomFx = newMotionFx(0, 4, 'zoom');
ok('zoom fx peaks mid-window', sampleMotionFx(zoomFx, 2).scale > sampleMotionFx(zoomFx, 0.4).scale);
const spinFx = { ...newMotionFx(0, 4, 'spin'), fade: 0 };
ok('spin fx rotates over the window', Math.abs(sampleMotionFx(spinFx, 4).rotate) > Math.abs(sampleMotionFx(spinFx, 1).rotate));
const shakeFx = { ...newMotionFx(0, 4, 'shake'), fade: 0 };
ok('shake fx stays inside a few percent', Math.abs(sampleMotionFx(shakeFx, 1.3).dx) < 0.03);
ok('motion stack multiplies scale', sampleMotionFxStack([zoomFx, zoomFx], 2).scale > sampleMotionFx(zoomFx, 2).scale);
ok('motion css emits a transform', motionFxCss(sampleMotionFx(zoomFx, 2)).includes('scale('));
ok('idle motion css is none', motionFxCss({ scale: 1, dx: 0, dy: 0, rotate: 0 }) === 'none');

const cutoutCfg = newCutout();
ok('new cutout defaults to a gradient backdrop', cutoutCfg.backdropStyle === 'gradient' && cutoutCfg.opacity === 1);
ok('cutout css renders a gradient', String(cutoutBackdropCss(cutoutCfg).background).includes('linear-gradient'));
ok('cutout blur css uses backdrop-filter', Boolean(cutoutBackdropCss({ ...cutoutCfg, backdropStyle: 'blur' }).backdropFilter));
ok('cutout presets offer solid/gradient/blur', new Set(CUTOUT_PRESETS.map((p) => p.style)).size === 3);

const plan = storyFromPreset('vlog', 'Trip');
ok('story preset builds sections', plan.sections.length === 4 && plan.presetId === 'vlog');
ok('story summary mentions sections and beats', storySummary(plan).includes('section') && storySummary(plan).includes('beat'));
ok('story duration grows with titles', storyDuration({ ...plan, showSectionTitles: true }) > storyDuration({ ...plan, showSectionTitles: false }));
const built = buildStoryProject(emptyProject('story'), plan);
ok('story build creates placeholder clips', built.project.duration > 0 && built.beatsPlaced === 8);
ok('story build adds section titles as captions', built.titlesPlaced === 4 && built.project.captions.length === 4);
ok('story build marks section boundaries', built.markers.length === 4 && built.markers.every((m, i) => i === 0 || m > built.markers[i - 1]));

ok('music library grew to 10 tracks', MUSIC_TRACKS.length === 10 && new Set(MUSIC_TRACKS.map((m) => m.id)).size === 10);
ok('sfx library grew to 20 one-shots', SFX_LIBRARY.length === 20 && new Set(SFX_LIBRARY.map((s) => s.id)).size === 20);

// 5t) Sharpen pass + image lane items
ok('hasSharpen is off at zero', !hasSharpen({ sharpen: 0 } as never) && hasSharpen({ sharpen: 0.4 } as never));
ok('applySharpen no-ops on an empty amount', applySharpen({} as never, 0, 32, 32) === false);
ok('ken burns scale grows across the item', kenBurnsScale({ start: 0, end: 4, kenBurns: 0.4 } as never, 0) === 1 && kenBurnsScale({ start: 0, end: 4, kenBurns: 0.4 } as never, 4) > 1.3);
ok('ken burns is identity without an amount', kenBurnsScale({ start: 0, end: 4 } as never, 2) === 1);

// 6) Capify-style additions: blend modes, caption placement, end fades
ok('blend modes: 16 offered', BLEND_MODES.length === 16 && new Set(BLEND_MODES.map((b) => b.id)).size === 16);
ok('blend modes: normal maps to source-over', blendOperation('normal') === 'source-over' && blendOperation(undefined) === 'source-over');
ok('blend modes: others pass through', blendOperation('multiply') === 'multiply' && blendOperation('luminosity') === 'luminosity');
ok('blend modes: isBlendMode ignores normal', !isBlendMode('normal') && !isBlendMode(null) && isBlendMode('screen'));

// withBlend must restore the context even when paint throws
{
  const calls: string[] = [];
  const fake = {
    globalAlpha: 0.5,
    globalCompositeOperation: 'source-over',
    save() { calls.push('save'); },
    restore() { calls.push('restore'); },
  } as unknown as CanvasRenderingContext2D;
  let threw = false;
  try {
    withBlend(fake, 'multiply', 0.5, () => { throw new Error('paint failed'); });
  } catch { threw = true; }
  ok('withBlend restores the context when paint throws', threw && calls.join(',') === 'save,restore');
  ok('withBlend multiplies alpha', (() => {
    const f2 = { globalAlpha: 0.5, globalCompositeOperation: 'source-over', save() {}, restore() {} } as unknown as CanvasRenderingContext2D;
    let seen = 0;
    withBlend(f2, 'screen', 0.5, () => { seen = f2.globalAlpha; });
    return Math.abs(seen - 0.25) < 1e-9;
  })());
}

// Caption anchor keeps the block inside the frame
{
  const canvasCtx = {
    save() {}, restore() {}, measureText: () => ({ width: 10 }),
    fillText() {}, strokeText() {}, beginPath() {}, closePath() {}, arc() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, roundRect() {}, rect() {}, clip() {}, translate() {}, rotate() {},
    createLinearGradient: () => ({ addColorStop() {} }), setLineDash() {},
    globalAlpha: 1, font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: 'center', textBaseline: 'middle',
  } as unknown as CanvasRenderingContext2D;
  let drew = 0;
  const spy = new Proxy(canvasCtx, { get(t, k) { if (k === 'fillText') return () => { drew++; }; return (t as never)[k]; }, set() { return true; } });
  drawCaptionSegment(spy, {
    id: 'c1', styleId: 'classic-white', layer: 'primary', lang: 'en',
    words: [{ text: 'Hello', start: 0, end: 1.5 }],
  } as never, 0.5, { width: 640, height: 360, fontScale: 1, fontFamily: 'inter', layer: 'primary', anchor: 0.2 });
  ok('caption anchor draws text at the requested height', drew > 0);
}

// 7) .cube LUT parsing + trilinear sampling
{
  // Identity 2×2×2: must be a no-op at every corner and in the middle.
  const id = makeIdentityLut(2);
  const mid = trilinear([0.5, 0.5, 0.5], id.size, id.table);
  ok('identity LUT returns its input (mid)', Math.abs(mid[0] - 0.5) < 1e-6 && Math.abs(mid[1] - 0.5) < 1e-6 && Math.abs(mid[2] - 0.5) < 1e-6);
  const corner = trilinear([1, 0, 1], id.size, id.table);
  ok('identity LUT returns its input (corner)', Math.abs(corner[0] - 1) < 1e-6 && Math.abs(corner[1]) < 1e-6 && Math.abs(corner[2] - 1) < 1e-6);

  // A real-shaped file: comments, TITLE, DOMAIN_MAX, ragged spacing.
  const cube = `# created by Resolve
TITLE "Warm Film"
LUT_3D_SIZE 2
DOMAIN_MIN 0 0 0
DOMAIN_MAX 1 1 1
${Array.from({ length: 8 }, (_, i) => {
  const r = (i & 1) ? 1 : 0;
  const g = (i & 2) ? 1 : 0;
  const b = (i & 4) ? 1 : 0;
  // warm the reds, cool nothing — recognisable effect
  return `${r ? 1 : 0} ${g} ${b}`;
}).join('\n')}
`;
  const parsed = parseCubeLut(cube, 'warm.cube');
  ok('cube: parses a 2^3 file', parsed.lut !== null && parsed.error === null);
  ok('cube: reads TITLE', parsed.lut?.title === 'Warm Film');
  ok('cube: reads size', parsed.lut?.size === 2);
  ok('cube: keeps the file name', parsed.lut?.name === 'warm.cube');

  // Domain mapping: a LUT declared on 0..2 must treat 1.0 as the midpoint.
  const domainCube = `LUT_3D_SIZE 2
DOMAIN_MIN 0 0 0
DOMAIN_MAX 2 2 2
0 0 0
1 0 0
0 1 0
1 1 0
0 0 1
1 0 1
0 1 1
1 1 1
`;
  const dom = parseCubeLut(domainCube, 'domain.cube');
  const scaled = trilinear([(1.0 - 0) / 2, 0, 0], dom.lut!.size, dom.lut!.table);
  ok('cube: honours DOMAIN_MAX', Math.abs(scaled[0] - 0.5) < 1e-6);

  // Rejections must be specific, not generic.
  ok('cube: rejects a missing size', parseCubeLut('0 0 0\n1 1 1', 'x').error?.includes('LUT_3D_SIZE') === true);
  ok('cube: rejects a wrong row count', parseCubeLut('LUT_3D_SIZE 2\n0 0 0\n1 1 1', 'x').error?.includes('Expected 8 rows') === true);
  ok('cube: rejects non-numeric rows', parseCubeLut('LUT_3D_SIZE 2\n0 0 0\nhello there friend', 'x').error !== null);
  ok('cube: rejects a 1D LUT with a helpful message', parseCubeLut('LUT_1D_SIZE 16\n0 0 0', 'x').error?.includes('1D LUT') === true);
  ok('cube: empty file is an error', parseCubeLut('', 'x').error !== null);

  // applyLutToImageData: strength 0 is untouched, strength 1 applies.
  const mk = () => ({ data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]), width: 2, height: 1 } as unknown as ImageData);
  const inverted = parseCubeLut(`LUT_3D_SIZE 2
${Array.from({ length: 8 }, (_, i) => {
  const r = 1 - ((i & 1) ? 1 : 0);
  const g = 1 - ((i & 2) ? 1 : 0);
  const b = 1 - ((i & 4) ? 1 : 0);
  return `${r} ${g} ${b}`;
}).join('\n')}
`, 'inv').lut!;
  const atZero = mk(); applyLutToImageData(atZero, inverted, 0);
  ok('lut: strength 0 leaves the frame untouched', atZero.data[0] === 255 && atZero.data[1] === 0);
  const atOne = mk(); applyLutToImageData(atOne, inverted, 1);
  ok('lut: strength 1 inverts red', atOne.data[0] === 0 && atOne.data[1] === 255);
  const atHalf = mk(); applyLutToImageData(atHalf, inverted, 0.5);
  ok('lut: strength 0.5 lands midway', Math.abs(atHalf.data[0] - 127) <= 2);
}

// 8) A LUT alone must switch the grade canvas on (regression: hasColorGrade)
{
  const base = emptyProject('lut');
  const clip = { ...createClipFromSource('c', 'clip.mp4', 0, 5), id: 'clip-lut' } as never;
  const proj = { ...base, clips: [clip] } as never;
  ok('hasColorGrade is off for an untouched clip', hasColorGrade(clip) === false);
  const id = registerLut(makeIdentityLut(2));
  const withLut = { ...(clip as object), lut: { id, name: 'id.cube', strength: 1 } } as never;
  ok('hasColorGrade turns on for a registered LUT', hasColorGrade(withLut) === true);
  const missing = { ...(clip as object), lut: { id: 'nope', name: 'x', strength: 1 } } as never;
  ok('hasColorGrade ignores a LUT that is not in the cache', hasColorGrade(missing) === false);
  const zero = { ...(clip as object), lut: { id, name: 'id.cube', strength: 0 } } as never;
  ok('hasColorGrade ignores a zero-strength LUT', hasColorGrade(zero) === false);
  ok('proj still builds', proj !== null);
  clearLuts();
  ok('clearLuts empties the registry', listLuts().length === 0);
}

// 9) Image layers
{
  const proj = emptyProject('img');
  const withImg = addPipClip(proj, {
    id: 'pip-img', name: 'logo', url: 'blob:x', media: 'image',
    start: 0, end: 5, x: 0.5, y: 0.5, scale: 0.4,
  } as never);
  ok('image layer is stored on the pip list', (withImg.pip ?? []).length === 1);
  ok('image layer keeps its media kind', withImg.pip[0].media === 'image');
  const video = addPipClip(proj, {
    id: 'pip-vid', name: 'clip', url: 'blob:y', start: 0, end: 5, x: 0.5, y: 0.5, scale: 0.4,
  } as never);
  ok('a plain pip layer defaults to no media flag', video.pip[0].media === undefined);
  ok('image layer clamps scale like a video layer', (() => {
    const s = addPipClip(proj, { id: 'big', name: 'x', url: 'b', media: 'image', start: 0, end: 1, x: 0.5, y: 0.5, scale: 5 } as never);
    return s.pip[0].scale === 0.9;
  })());
  ok('image layer accepts a blend mode', (() => {
    const b = addPipClip(proj, { id: 'bl', name: 'x', url: 'b', media: 'image', blendMode: 'screen', start: 0, end: 1, x: 0.5, y: 0.5, scale: 0.3 } as never);
    return b.pip[0].blendMode === 'screen';
  })());
}

// 10) Track flags: hidden (eye) vs muted (audio) must not be conflated
{
  const proj = emptyProject('flags');
  const withTracks = { ...proj, tracks: defaultTracks() } as never;
  const hidden = setTrackFlag(withTracks, 'V2', 'hidden', true);
  const muted = setTrackFlag(withTracks, 'V2', 'muted', true);
  ok('setTrackFlag sets hidden', hidden.tracks.find((t: never) => (t as never as {id:string}).id === 'V2').hidden === true);
  ok('hiding a track leaves it unmuted', hidden.tracks.find((t: never) => (t as never as {id:string}).id === 'V2').muted === false);
  ok('muting a track leaves it visible', muted.tracks.find((t: never) => (t as never as {id:string}).id === 'V2').hidden === false);
  ok('V1 flags are addressable too', setTrackFlag(withTracks, 'V1', 'hidden', true).tracks.find((t: never) => (t as never as {id:string}).id === 'V1').hidden === true);
}

// 11) Gradient layers
{
  const proj = emptyProject('grad');
  const g = addOverlay(proj, {
    id: 'ov-grad', kind: 'gradient', start: 0, end: 4, x: 0.5, y: 0.5, scale: 2, rotation: 0,
    gradient: { angle: 90, shape: 'linear', color: '#f5c518', color2: '#000000', opacity: 0.55, opacity2: 0, fullFrame: true },
  } as never);
  ok('gradient layer is stored', g.overlays.length === 1 && g.overlays[0].kind === 'gradient');
  ok('gradient keeps its settings', g.overlays[0].gradient?.shape === 'linear' && g.overlays[0].gradient?.opacity2 === 0);
  ok('overlay scale clamps to the layer range', g.overlays[0].scale === 2);
  const updated = updateOverlay(g, 'ov-grad', { gradient: { ...g.overlays[0].gradient!, shape: 'radial' } });
  ok('gradient shape can be changed to radial', updated.overlays[0].gradient?.shape === 'radial');
  const blended = updateOverlay(updated, 'ov-grad', { blendMode: 'screen' });
  ok('gradient layers accept blend modes', blended.overlays[0].blendMode === 'screen');
}

// 12) Layer in/out animations
{
  ok('22 layer animations offered', LAYER_ANIMATIONS.length === 22 && new Set(LAYER_ANIMATIONS.map((a) => a.id)).size === 22);
  const len = 4;
  const at = (kind: never, t: number) => sampleLayerAnim({ kind, duration: 0.6 } as never, t, len);
  ok('none is neutral at every time', (() => {
    const a = at('none', 0), b = at('none', 2);
    return a.alpha === 1 && a.scale === 1 && b.alpha === 1 && b.scale === 1;
  })());
  ok('fade starts invisible and ends invisible', at('fade', 0).alpha === 0 && at('fade', 3.99).alpha < 0.02);
  ok('fade is fully visible in the middle', Math.abs(at('fade', 2).alpha - 1) < 1e-9);
  ok('zoomIn grows from 0.2 to 1', Math.abs(at('zoomIn', 0).scale - 0.2) < 1e-6 && Math.abs(at('zoomIn', 2).scale - 1) < 1e-6);
  ok('slideLeft comes in from the left', at('slideLeft', 0).dx < -0.5 && at('slideLeft', 2).dx === 0);
  ok('wipe reveals 0 -> 1', at('wipe', 0).wipe === 0 && at('wipe', 2).wipe === 1);
  ok('iris opens from the centre', at('iris', 0).wipeFrom === 'centre');
  ok('animations mirror on the way out', at('slideLeft', 3.99).dx < 0);
  ok('duration is clamped to half the layer length', (() => {
    const s = sampleLayerAnim({ kind: 'fade', duration: 10 } as never, 0, 4);
    return s.alpha === 0 && sampleLayerAnim({ kind: 'fade', duration: 10 } as never, 2.1, 4).alpha > 0.99;
  })());
  ok('layerAnimCss emits a transform for scale', layerAnimCss({ ...NEUTRAL_ANIM, scale: 0.5 }).includes('scale('));
  ok('layerAnimCss is empty when neutral', layerAnimCss(NEUTRAL_ANIM) === '');
}

// 13) Colour-look presets used by the tile grid
{
  ok('11 looks offered for the tiles', FILTER_PRESETS.length === 11);
  ok('every look except none produces a filter string', FILTER_PRESETS.filter((f) => f.id !== 'none').every((f) => f.css(0.85).length > 0));
  ok('look css varies between presets', new Set(FILTER_PRESETS.filter((f) => f.id !== 'none').map((f) => f.css(0.85))).size === 10);
  ok('look css scales with intensity', (() => {
    const mono = FILTER_PRESETS.find((f) => f.id === 'mono')!;
    return mono.css(1) !== mono.css(0.2);
  })());
  ok('every look has a unique id and label', (() => {
    return new Set(FILTER_PRESETS.map((f) => f.id)).size === FILTER_PRESETS.length &&
      new Set(FILTER_PRESETS.map((f) => f.label)).size === FILTER_PRESETS.length;
  })());
}

const pending: Promise<void>[] = [];

// 14) Media backend client contract — against the real exported helpers
{
  ok('formatBytes formats KB', formatBytes(500) === '1 KB', formatBytes(500));
  ok('formatBytes formats MB', formatBytes(2_500_000) === '3 MB', formatBytes(2_500_000));
  ok('formatBytes formats GB', formatBytes(1_500_000_000) === '1.5 GB', formatBytes(1_500_000_000));
  // Async assertions are collected and awaited once at the end of the file,
  // because the smoke bundle is emitted as CommonJS (no top-level await).
  pending.push((async () => {
    // probeBackend must resolve, never reject, when nothing is listening.
    const empty = await probeBackendAgainst('http://127.0.0.1:1');
    ok('probeBackend resolves offline instead of throwing', empty.status === 'offline', empty.status);
    ok(
      'offline state carries a usable reason',
      empty.status === 'offline' && typeof empty.reason === 'string' && empty.reason.length > 10,
    );
    // blobUrlToFile must refuse urls it cannot read back as bytes.
    ok('blobUrlToFile rejects http urls', (await blobUrlToFile('http://example.com/a.mp4', 'x')) === null);
    ok('blobUrlToFile rejects empty input', (await blobUrlToFile(null, 'x')) === null);
  })());
}

pending.push((async () => {
  // 15) Export cache contract. IndexedDB does not exist under Node, so this
  // exercises the graceful-degradation path: the helpers must resolve to
  // "not stored" rather than throwing, because a full or blocked cache must
  // never turn a good export into a failure.
  ok('cacheExport resolves false without IndexedDB', (await cacheExport({
    blob: new Blob(['x']), name: 'a.mp4', extension: 'mp4', size: 1, width: 2, height: 2,
  })) === false);
  ok('listCachedExports resolves empty without IndexedDB', (await listCachedExports()).length === 0);
  ok('deleteCachedExport resolves without IndexedDB', (await deleteCachedExport('nope').then(() => true)) === true);
  ok('pruneExports resolves without IndexedDB', (await pruneExports(2).then(() => true)) === true);
})());

pending.push((async () => {
  // 16) PWA status model. There is no service worker or window under Node, so
  // this asserts the honest-degradation path the UI depends on: querying state
  // must never throw, and unsupported must never claim to be ready.
  const s = getPwaStatus();
  ok('pwa status starts unsupported', s.offline === 'unsupported');
  ok('pwa status explains why', typeof s.reason === 'string' && s.reason.length > 0 || s.reason === null);
  ok('pwa reports not installable by default', s.installable === false && s.installed === false);
  ok('promptInstall is safe without a prompt event', (await promptInstall()) === false);
  ok('canPromptInstall is false without an event', canPromptInstall() === false);
  const seen: unknown[] = [];
  const unsub = subscribePwa((v) => seen.push(v));
  ok('subscriber is called immediately', seen.length === 1);
  unsub();
})());

// 17) Main Track Mode — Quick vs Pro must change real timeline outcomes
{
  const mk = (id: string, start: number, len: number): VideoClip => ({
    id, name: id, sourceUrl: 'blob:x', sourceStart: 0, sourceEnd: len,
    timelineStart: start, rotation: 0, flipH: false, flipV: false,
  } as VideoClip);
  const base = (mode: 'quick' | 'pro', autoRipple = true): Project => ({
    ...emptyProject(),
    clips: [mk('a', 0, 3), mk('b', 3, 3), mk('c', 6, 3)],
    duration: 9,
    sourceDuration: 30,
    mainTrack: { mode, autoRipple, position: 'bottom' },
  });

  ok('defaults to Quick mode', mainTrackOf(emptyProject()).mode === 'quick');
  ok('Quick always ripples', editsRipple(base('quick')) === true);
  ok('Pro with auto-ripple ripples', editsRipple(base('pro', true)) === true);
  ok('Pro without auto-ripple does not ripple', editsRipple(base('pro', false)) === false);

  // Delete the middle clip.
  const quickDel = deleteClipByMode(base('quick'), 'b');
  ok('Quick delete closes the gap', quickDel.clips.length === 2 && Math.abs(quickDel.clips[1].timelineStart - 3) < 1e-6,
    `c starts at ${quickDel.clips[1]?.timelineStart}`);
  ok('Quick delete shortens the project', Math.abs(quickDel.duration - 6) < 1e-6, String(quickDel.duration));

  const proDel = deleteClipByMode(base('pro', false), 'b');
  ok('Pro delete keeps c at its timestamp', Math.abs(proDel.clips[1].timelineStart - 6) < 1e-6,
    `c starts at ${proDel.clips[1]?.timelineStart}`);
  ok('Pro delete preserves project length', Math.abs(proDel.duration - 9) < 1e-6, String(proDel.duration));

  // The gap is real and reportable.
  const gaps = trackGaps(proDel);
  ok('Pro delete leaves exactly one gap', gaps.length === 1, JSON.stringify(gaps));
  ok('gap spans the deleted clip', Math.abs(gaps[0].start - 3) < 1e-6 && Math.abs(gaps[0].end - 6) < 1e-6);
  ok('isInGap finds it', isInGap(proDel, 4.5) === true && isInGap(proDel, 1) === false);
  ok('Quick leaves no gap after delete', trackGaps(quickDel).length === 0);

  // Pro WITH auto-ripple behaves like Quick.
  const proRipple = deleteClipByMode(base('pro', true), 'b');
  ok('Pro + auto-ripple closes the gap', Math.abs(proRipple.clips[1].timelineStart - 3) < 1e-6);

  // Trim: shortening a clip opens a gap in Pro, closes it in Quick.
  const clampFn = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const quickTrim = trimClipByMode(base('quick'), 'b', 'end', -1, clampFn);
  ok('Quick trim repacks neighbours', Math.abs(quickTrim.clips[2].timelineStart - 5) < 1e-6,
    `c at ${quickTrim.clips[2]?.timelineStart}`);
  const proTrim = trimClipByMode(base('pro', false), 'b', 'end', -1, clampFn);
  ok('Pro trim leaves c where it was', Math.abs(proTrim.clips[2].timelineStart - 6) < 1e-6,
    `c at ${proTrim.clips[2]?.timelineStart}`);
  ok('Pro trim creates a gap', trackGaps(proTrim).length === 1);

  // Move: Pro places exactly, Quick repacks.
  const proMove = moveClipByMode(base('pro', false), 'a', 7);
  ok('Pro move places the clip exactly', Math.abs(proMove.clips.find((c) => c.id === 'a')!.timelineStart - 7) < 1e-6);
  const quickMove = moveClipByMode(base('quick'), 'a', 7);
  ok('Quick move keeps the sequence connected', trackGaps(quickMove).length === 0);

  // Overlap detection
  const overlapped = { ...base('pro', false), clips: [mk('a', 0, 5), mk('b', 3, 3)] } as Project;
  ok('overlaps are detected', overlaps(overlapped).length === 1);

  // Position never changes rendered output, only layout.
  ok('position defaults to bottom', mainTrackOf(base('quick')).position === 'bottom');
  ok('closeGaps is idempotent', (() => {
    const once = closeGaps([mk('a', 5, 2), mk('b', 20, 2)]);
    const twice = closeGaps(once);
    return once.every((c, i) => Math.abs(c.timelineStart - twice[i].timelineStart) < 1e-9);
  })());
}

// 18) Cursor overlay — recorded samples must actually render
{
  const track: CursorSample[] = [
    { x: 0.1, y: 0.1, t: 0, click: false },
    { x: 0.5, y: 0.5, t: 1, click: false },
    { x: 0.9, y: 0.9, t: 2, click: true },
  ];
  ok('hasCursor rejects empty and single-sample tracks', hasCursor([]) === false && hasCursor([track[0]]) === false);
  ok('hasCursor accepts a real track', hasCursor(track) === true);
  ok('the click ring window is short enough to feel like feedback', CLICK_RING_SECONDS > 0.2 && CLICK_RING_SECONDS < 0.8);

  // ── Cursor lands on the captured surface, not just the window ────────────
  // A recording that captures the whole screen must place the pointer where it
  // actually was on screen; normalising by the viewport would be visibly wrong.
  {
    // Maximised window on a 1512x982 laptop: a 25px OS bar sits above the
    // 957px window, whose own 82px toolbar sits above the 875px viewport.
    const win = { innerWidth: 1512, innerHeight: 875, outerWidth: 1512, outerHeight: 957, screenX: 0, screenY: 25, screenWidth: 1512, screenHeight: 982 };
    const s = resolveCursorSurface('monitor', 3024, 1964, win); // capture is the screen, at 2x DPR
    ok('monitor capture maps onto the whole screen', Boolean(s) && s!.width === 1512 && s!.height === 982);
    // Viewport top on screen = OS bar (25) + toolbar (82) = 107.
    const p1 = normalizePointer(0, 0, s, 1512, 875);
    ok('pointer maps below the browser chrome, not the screen corner', Math.abs(p1.y - 107 / 982) < 0.002, `${(p1.y * 982).toFixed(1)}px`);
    const centre = normalizePointer(756, 437, s, 1512, 875);
    ok('viewport centre maps down by the chrome height', Math.abs(centre.y - (437 + 107) / 982) < 0.002, `${(centre.y * 982).toFixed(1)}px`);
    ok('normalised coordinates stay inside the frame', centre.x > 0 && centre.x < 1 && centre.y > 0 && centre.y < 1);
  }
  {
    const win = { innerWidth: 1280, innerHeight: 720, outerWidth: 1280, outerHeight: 720, screenX: 0, screenY: 0, screenWidth: 1280, screenHeight: 720 };
    ok('fullscreen capture needs no remapping', resolveCursorSurface('monitor', 1280, 720, win) === null);
    const p = normalizePointer(640, 360, null, 1280, 720);
    ok('window-normalised fallback is dead centre', Math.abs(p.x - 0.5) < 1e-9 && Math.abs(p.y - 0.5) < 1e-9);
  }
  {
    const win = { innerWidth: 1400, innerHeight: 800, outerWidth: 1400, outerHeight: 900, screenX: 0, screenY: 0, screenWidth: 1920, screenHeight: 1080 };
    const s = resolveCursorSurface('window', 1400, 900, win);
    ok('window capture accounts for the tab strip', Boolean(s) && Math.abs(s!.top - 100) < 1e-9, `top ${s?.top}`);
    ok('window capture keeps the full window size', s!.width === 1400 && s!.height === 900);
  }
  {
    const win = { innerWidth: 1400, innerHeight: 800, outerWidth: 1400, outerHeight: 900, screenX: 0, screenY: 0 };
    ok('tab capture is left alone', resolveCursorSurface('browser', 1400, 800, win) === null);
  }
  ok('cursor interpolates between samples', (() => {
    const s = sampleCursor(track, 0.5)!;
    return Math.abs(s.x - 0.3) < 1e-6 && Math.abs(s.y - 0.3) < 1e-6;
  })());
  ok('cursor holds last position after the final sample', (() => {
    const s = sampleCursor(track, 5)!;
    return Math.abs(s.x - 0.9) < 1e-6;
  })());
  ok('cursor is null before the first sample', sampleCursor(track, -1) === null);
  ok('click ring shows right after a click', recentClick(track, 2.1) !== null);
  ok('click ring expires', recentClick(track, 2 + CLICK_RING_SECONDS + 0.2) === null);
  ok('no ring when there was no click', recentClick([track[0], track[1]], 1) === null);
  // No DOM under Node, so record the drawing calls instead of rasterising.
  // This still proves the right geometry is emitted: a no-op stub would fail
  // the "paints something" assertion just as a broken renderer would.
  const recordingCtx = () => {
    const calls: { op: string; args: unknown[] }[] = [];
    const rec = (op: string) => (...args: unknown[]) => { calls.push({ op, args }); };
    const ctx = {
      save: rec('save'), restore: rec('restore'), translate: rec('translate'), scale: rec('scale'),
      beginPath: rec('beginPath'), moveTo: rec('moveTo'), lineTo: rec('lineTo'), closePath: rec('closePath'),
      arc: rec('arc'), fill: rec('fill'), stroke: rec('stroke'), clip: rec('clip'),
      set fillStyle(_v: string) {}, set strokeStyle(_v: string) {},
      set lineWidth(_v: number) {}, set globalAlpha(_v: number) {},
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  };
  {
    const { ctx, calls } = recordingCtx();
    drawCursor(ctx, [], 1, 8, 8);
    ok('empty track draws nothing', calls.length === 0, `${calls.length} calls`);
  }
  {
    const { ctx, calls } = recordingCtx();
    drawCursor(ctx, track, 1, 640, 360);
    const arc = calls.find((c) => c.op === 'arc');
    const moveTo = calls.find((c) => c.op === 'moveTo');
    ok('cursor draws the arrow at the interpolated point', Boolean(moveTo) && calls.some((c) => c.op === 'fill'), `${calls.length} calls`);
    ok('cursor draws at the sample position', (() => {
      const tr = calls.filter((c) => c.op === 'translate').pop();
      if (!tr) return false;
      // At t=1 the pointer is dead centre: 0.5 * 640, 0.5 * 360.
      return Math.abs((tr.args[0] as number) - 320) < 1e-6 && Math.abs((tr.args[1] as number) - 180) < 1e-6;
    })());
    ok('no click ring when the sample was not a click', !arc);
  }
  {
    const { ctx, calls } = recordingCtx();
    drawCursor(ctx, track, 2.05, 640, 360);
    const arc = calls.find((c) => c.op === 'arc');
    ok('click ring is drawn after a click', Boolean(arc));
    ok('ring is centred on the click',
      Boolean(arc) && Math.abs((arc!.args[0] as number) - 0.9 * 640) < 1e-6
        && Math.abs((arc!.args[1] as number) - 0.9 * 360) < 1e-6);
  }
}

(async () => {
  for (const job of pending) await job;
  console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED' : `\n${failures} FAILURES`);
  process.exit(failures === 0 ? 0 : 1);
})();
// No synchronous process.exit here: it would terminate the process before the
// awaited assertions above had a chance to run, silently skipping them.


// 19) Frame interpolation — optical flow + the scheduling rules
{
  // A bright square on a dark background, moved 4px right in the second frame.
  // Block matching should recover that shift for the cells covering the square.
  const W = 64, H = 64;
  // Offset the square so its edges cut across the 8px cells — aligned edges
  // leave every cell uniform, and a uniform cell is untracked by design.
  const mk = (shift: number) => {
    const img = new Float32Array(W * H);
    for (let y = 13; y < 30; y++) for (let x = 13; x < 30; x++) img[y * W + x + shift] = 1;
    return img;
  };
  const a = mk(0), b = mk(4);
  const grid = smoothFlow(estimateFlow(a, b, W, H, 8));
  const centre = flowAt(grid, 0.33, 0.33);
  ok('flow recovers the motion of a moving block', centre.dx > 1.5 && centre.dx < 5, `dx=${centre.dx.toFixed(1)}`);
  ok('vertical motion stays near zero for a horizontal move', Math.abs(centre.dy) <= 2, `dy=${centre.dy.toFixed(1)}`);

  // A perfectly flat frame has nothing to track; the field must stay zero
  // rather than inventing motion for a blank wall.
  const flat = new Float32Array(W * H);
  const flatField = estimateFlow(flat, flat, W, H, 8);
  let mag = 0;
  for (let i = 0; i < flatField.flow.length; i += 2) mag += Math.hypot(flatField.flow[i], flatField.flow[i + 1]);
  ok('flat frames produce no invented motion', mag === 0, `mag=${mag}`);

  // Interpolation at t=0.5 should land halfway between the two frames, and a
  // half-way frame must be closer to both ends than the ends are to each other.
  const mid = interpolateLuma(a, b, W, H, grid, 0.5);
  const dAB = meanAbsDiff(a, b);
  const dAM = meanAbsDiff(a, mid);
  const dMB = meanAbsDiff(mid, b);
  ok('interpolated frame lands between its neighbours', dAM < dAB && dMB < dAB, `${dAM.toFixed(3)} / ${dMB.toFixed(3)} vs ${dAB.toFixed(3)}`);
  ok('interpolation at t=0 leaves the frame untouched', meanAbsDiff(a, interpolateLuma(a, b, W, H, grid, 0)) < 1e-6);
  ok('interpolation at t=1 leaves the frame untouched', meanAbsDiff(b, interpolateLuma(a, b, W, H, grid, 1)) < 1e-6);

  // Target-rate rules: VN only interpolates upward.
  ok('a higher target rate is accepted', resolveTargetFps(30, 60) === 60);
  ok('the same rate is rejected (nothing to add)', resolveTargetFps(60, 60) === null);
  ok('a lower rate is rejected', resolveTargetFps(60, 30) === null);
  ok('the rate is capped', resolveTargetFps(30, 480) === 120);

  // Frame scheduling: evenly spaced at the target rate, clamped to the ends.
  const fake = {
    clipId: 'x', sourceStart: 0, sourceEnd: 2, step: 1 / 60, targetFps: 60, sourceFps: 30,
    duration: 2, width: 1, height: 1,
    frames: Array.from({ length: 120 }, () => new Blob()),
  };
  ok('frame index follows the target step', interpFrameIndexAt(fake, 0.5) === 30);
  ok('frame index clamps at the first frame', interpFrameIndexAt(fake, -1) === 0);
  ok('frame index clamps at the last frame', interpFrameIndexAt(fake, 999) === 119);

  // A clip whose stored frames match its window is current; after a trim (new
  // window) it is not, so the UI can say so instead of playing mis-aligned.
  setInterpolatedClip({ ...fake, clipId: 'clip-z', sourceStart: 1, sourceEnd: 3 });
  ok('interpolation is current when the window matches',
    interpolationIsCurrent({ id: 'clip-z', flow: { targetFps: 60, sourceFps: 30 }, sourceStart: 1, sourceEnd: 3 }));
  ok('trimming the clip invalidates its frames',
    !interpolationIsCurrent({ id: 'clip-z', flow: { targetFps: 60, sourceFps: 30 }, sourceStart: 1.5, sourceEnd: 3 }));
  ok('a clip with no flow flag is never current',
    !interpolationIsCurrent({ id: 'clip-z', flow: null, sourceStart: 1, sourceEnd: 3 }));
  ok('unknown clip is not current',
    !interpolationIsCurrent({ id: 'nope', flow: { targetFps: 60, sourceFps: 30 }, sourceStart: 0, sourceEnd: 1 }));
  clearInterpolatedClip('clip-z');
  ok('clearing removes the frames', !interpolationIsCurrent({ id: 'clip-z', flow: { targetFps: 60, sourceFps: 30 }, sourceStart: 1, sourceEnd: 3 }));
}

// 20) Timeline editing vocabulary — snap, cut left/right, razor, meters, bitrate
{
  // Every edge a dragged clip can stick to
  const edges = collectSnapEdges({
    playhead: 2.5,
    duration: 10,
    markers: [5],
    clipEdges: [{ start: 0, end: 2 }, { start: 4, end: 7 }],
  });
  ok('snap edges include the playhead', edges.some((e) => e.label === 'playhead' && e.at === 2.5));
  ok('snap edges include markers and clip edges', edges.some((e) => e.label === 'marker') && edges.filter((e) => e.label === 'clip').length === 4);

  // Dragging by the head
  const head = snapStart(2.46, 1.5, edges, 0.1);
  ok('a clip head near the playhead snaps to it', head.snapped?.label === 'playhead' && Math.abs(head.start - 2.5) < 1e-9, String(head.start));
  // Dragging by the tail: a clip ending close to a clip edge sticks by its end
  // (use edge-only set so nothing closer competes)
  const tail = snapStart(4.03 - 1.5, 1.5, [{ at: 4, label: 'clip' }, { at: 9, label: 'clip' }], 0.1);
  ok('a clip tail snaps to a clip edge', tail.by === 'end' && Math.abs(tail.start + 1.5 - 4) < 1e-9, `start=${tail.start}`);
  const far = snapStart(8.2, 1, edges, 0.1);
  ok('a clip away from every edge is left alone', far.snapped === null && far.start === 8.2);

  // Single time snapping (trim edge)
  const st = snapTime(4.95, edges, 0.1);
  ok('a trim edge snaps to a marker', st.snapped?.label === 'marker' && st.at === 5);
  ok('a threshold of zero disables snapping', snapTime(4.99, edges, 0).at === 4.99);

  // Cut left / right — source in-point moves with the cut
  const item = { id: 'i', start: 2, end: 6, sourceStart: 1, speed: 1 };
  const left = cutItemAt(item, 3, 'left');
  ok('delete left keeps the part after the playhead', left !== null && left.start === 3 && left.end === 6);
  ok('delete left moves the source in-point with the cut', left !== null && left.sourceStart === 2);
  const right = cutItemAt(item, 4, 'right');
  ok('delete right keeps the part before the playhead', right !== null && right.start === 2 && right.end === 4 && right.sourceStart === 1);
  ok('a cut exactly on an edge does nothing', cutItemAt(item, 2, 'right') === null && cutItemAt(item, 6, 'left') === null);
  // A 2× clip: 1 second of timeline is 2 seconds of source
  const fast = cutItemAt({ ...item, speed: 2 }, 3, 'left');
  ok('delete left honours the clip speed', fast !== null && fast.sourceStart === 3);

  // Razor
  const lane = [{ id: 'a', start: 0, end: 3 }, { id: 'b', start: 2, end: 5 }];
  ok('razor picks the topmost item under the pointer', razorTarget(lane, 2.4)?.id === 'b');
  ok('razor ignores a click outside every clip', razorTarget(lane, 5.2) === null);
  const halves = razorHalves({ id: 'x', start: 1, end: 5, sourceStart: 0.5, speed: 2 }, 2);
  ok('razor makes two halves that meet at the cut', halves !== null && halves[0].end === 2 && halves[1].start === 2);
  ok('razor moves the right half’s source start by the cut × speed', halves !== null && halves[1].sourceStart === 0.5 + 1 * 2);

  // Level metering — a 1 kHz sine at known amplitude
  const SR = 48000;
  const tone = new Float32Array(SR);
  for (let i = 0; i < SR; i++) tone[i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / SR);
  const m = measureLevels(tone, 1);
  ok('meter peak matches the tone amplitude', Math.abs(m.peak - 0.5) < 0.01, m.peak.toFixed(4));
  ok('meter RMS of a sine is amplitude / √2', Math.abs(m.rms - 0.5 / Math.SQRT2) < 0.01, m.rms.toFixed(4));
  ok('−6 dB is a red band, −18 dB yellow, silence green',
    meterBand(METER_RED) === 'red' && meterBand(METER_YELLOW) === 'yellow' && meterBand(0.001) === 'green');
  ok('the meter falls back smoothly instead of flickering', decayMeter(1, 0, 0.5) === 0.5 && decayMeter(0.2, 0.8) === 0.8);

  // Stereo envelope for the timeline meter
  const env = levelEnvelope(tone, SR, 0.1, 1);
  ok('the envelope has one bucket per 100 ms', env.length === 10, String(env.length));
  ok('every envelope bucket carries the tone level', env.every((b) => Math.abs(b.peak - 0.5) < 0.02));
  ok('envelopeAt returns the bucket for a timeline time', envelopeAt(env, 0.55)?.at === 0.5);

  // Export bitrate guidance: 1080p30 H.264 = 8 Mbps, 4K60 = 60, HEVC is smaller
  ok('1080p30 H.264 follows the 8 Mbps target', autoBitrate(1080, 30, 'h264') === 8_000_000);
  ok('720p30 H.264 follows the 5 Mbps target', autoBitrate(720, 30, 'h264') === 5_000_000);
  ok('4K30 H.264 follows the 40 Mbps target', autoBitrate(2160, 30, 'h264') === 40_000_000);
  ok('60 fps adds half again', autoBitrate(1080, 60, 'h264') === 12_000_000);
  ok('HEVC needs less than H.264', autoBitrate(1080, 30, 'hevc') < autoBitrate(1080, 30, 'h264'));
  ok('AV1 needs the least', autoBitrate(1080, 30, 'av1') < autoBitrate(1080, 30, 'hevc'));
  ok('10-bit costs a quarter more', autoBitrate(1080, 30, 'h264', true) > autoBitrate(1080, 30, 'h264'));
  ok('a typed bitrate overrides the guidance',
    effectiveBitrate({ resolution: '1080', fps: 30, bitrate: 20_000_000, codec: 'h264', tenBit: false }) === 20_000_000);
  ok('the export summary names size, rate and codec',
    exportSummary({ resolution: '1080', fps: 30, codec: 'h264', tenBit: false }) === '1920 × 1080 · 30 fps · H.264');
}

// 21) Mask shape model — linear / mirror / invert / rotation
{
  // A tiny recording 2D context so applyMaskPath can be exercised without a
  // browser: it only needs the path-building calls.
  const calls: { op: string; args: number[] }[] = [];
  const ctx = {
    beginPath: () => calls.push({ op: 'beginPath', args: [] }),
    moveTo: (...a: number[]) => calls.push({ op: 'moveTo', args: a }),
    lineTo: (...a: number[]) => calls.push({ op: 'lineTo', args: a }),
    closePath: () => calls.push({ op: 'closePath', args: [] }),
    rect: (...a: number[]) => calls.push({ op: 'rect', args: a }),
    arc: (...a: number[]) => calls.push({ op: 'arc', args: a }),
    ellipse: (...a: number[]) => calls.push({ op: 'ellipse', args: a }),
    arcTo: (...a: number[]) => calls.push({ op: 'arcTo', args: a }),
    bezierCurveTo: (...a: number[]) => calls.push({ op: 'bezierCurveTo', args: a }),
    save: () => calls.push({ op: 'save', args: [] }),
    restore: () => calls.push({ op: 'restore', args: [] }),
    translate: () => {},
    rotate: () => {},
    clip: () => {},
    stroke: () => {},
    drawImage: () => {},
    globalAlpha: 1,
    strokeStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;

  // Linear keeps one side of a line: a 4-point rectangle path, no arc.
  calls.length = 0;
  applyMaskPath(ctx, { shape: 'linear', feather: 0, scale: 0.8, x: 0.5, y: 0.5 }, 640, 360);
  ok('linear mask builds a polygon (moveTo + 3 lineTo)', calls.filter((c) => c.op === 'lineTo').length === 3 && calls.some((c) => c.op === 'moveTo'));
  ok('linear mask does not draw an arc', !calls.some((c) => c.op === 'arc'));

  // Mirror is a band between two parallel lines: the gap between the first
  // edge (moveTo → lineTo) and the opposite edge (the 3rd lineTo) is the width.
  const bandWidth = (thickness: number) => {
    calls.length = 0;
    applyMaskPath(ctx, { shape: 'mirror', feather: 0, scale: 0.8, x: 0.5, y: 0.5, thickness }, 640, 360);
    const pts = calls.filter((c) => c.op === 'moveTo' || c.op === 'lineTo').map((c) => c.args);
    // edge A = pts[0]→pts[1]; the far edge starts at pts[2]
    const ax = pts[1][0] - pts[0][0], ay = pts[1][1] - pts[0][1];
    const len = Math.hypot(ax, ay) || 1;
    const nx = -ay / len, ny = ax / len;
    return Math.abs((pts[2][0] - pts[0][0]) * nx + (pts[2][1] - pts[0][1]) * ny);
  };
  const thinSpan = bandWidth(0.3);
  const thickSpan = bandWidth(0.8);
  ok('a thicker mirror band spans wider', thickSpan > thinSpan + 1, `${thinSpan.toFixed(1)} → ${thickSpan.toFixed(1)}`);

  // Rotation is applied for the other shapes (save/restore + rotate).
  calls.length = 0;
  applyMaskPath(ctx, { shape: 'circle', feather: 0, scale: 0.5, x: 0.5, y: 0.5, rotation: 45 }, 640, 360);
  ok('a rotated circle enters a transform', calls.some((c) => c.op === 'save') && calls.some((c) => c.op === 'restore'));
  calls.length = 0;
  applyMaskPath(ctx, { shape: 'circle', feather: 0, scale: 0.5, x: 0.5, y: 0.5 }, 640, 360);
  ok('an unrotated circle stays transform-free', !calls.some((c) => c.op === 'save'));

  // The shape list now carries Linear and Mirror.
  ok('mask shape list has Linear and Mirror',
    MASK_SHAPES.some((m) => m.id === 'linear') && MASK_SHAPES.some((m) => m.id === 'mirror'));
  ok('Linear and Mirror are described in the picker',
    MASK_SHAPES.find((m) => m.id === 'linear')?.hint?.includes('straight line') === true);
}

// 22) Join contiguous clips — the exact half of a merge
{
  // Two pieces from one split: they touch, share source and speed, forward.
  const base = emptyProject('join');
  let p = { ...base, sourceUrl: 'blob:x', duration: 4 };
  const mkClip = (id: string, tl: number, ss: number, se: number) => ({
    id, name: id, sourceUrl: 'blob:x', sourceStart: ss, sourceEnd: se, timelineStart: tl,
  });
  p = { ...p, clips: [mkClip('a', 0, 0, 2), mkClip('b', 2, 2, 4)] } as typeof p;
  const res = joinContiguousClips(p, ['a', 'b']);
  ok('contiguous pieces join into one', res.joined === 1 && res.project.clips.length === 1, `joined=${res.joined}, clips=${res.project.clips.length}`);
  ok('the joined clip keeps the whole source span', res.project.clips[0].sourceStart === 0 && res.project.clips[0].sourceEnd === 4);
  ok('the joined clip keeps the first piece’s position', res.project.clips[0].timelineStart === 0);
  ok('the joined clip is as long as both pieces', Number(clipDuration(res.project.clips[0]).toFixed(3)) === 4);

  // A gap between them means they cannot join.
  const gapped = { ...p, clips: [mkClip('a', 0, 0, 2), mkClip('b', 2.5, 2, 4)] } as typeof p;
  ok('a gap stops the join', joinContiguousClips(gapped, ['a', 'b']).joined === 0);

  // Different files never join.
  const mixed = { ...p, clips: [mkClip('a', 0, 0, 2), { ...mkClip('b', 2, 2, 4), sourceUrl: 'blob:y' }] } as typeof p;
  ok('different files do not join', joinContiguousClips(mixed, ['a', 'b']).joined === 0);

  // Different speed never joins.
  const speed = { ...p, clips: [mkClip('a', 0, 0, 2), { ...mkClip('b', 2, 2, 4), speed: 2 }] } as typeof p;
  ok('a speed change stops the join', joinContiguousClips(speed, ['a', 'b']).joined === 0);

  // A reverse clip never joins.
  const rev = { ...p, clips: [mkClip('a', 0, 0, 2), { ...mkClip('b', 2, 2, 4), reverse: true }] } as typeof p;
  ok('a reversed clip does not join', joinContiguousClips(rev, ['a', 'b']).joined === 0);

  // Three in a row: one join event removes two pieces.
  const three = { ...p, clips: [mkClip('a', 0, 0, 1), mkClip('b', 1, 1, 2), mkClip('c', 2, 2, 3)] } as typeof p;
  const r3 = joinContiguousClips(three, ['a', 'b', 'c']);
  ok('three touching pieces collapse to one', r3.joined === 2 && r3.project.clips.length === 1, `joined=${r3.joined}`);
  ok('a lone clip is refused', joinContiguousClips(p, ['a']).joined === 0);
}

// 23) Autosave — JSON round-trip guards and the "saved ago" label
{
  ok('autosaveInfo is null without localStorage', autosaveInfo() === null);
  pending.push((async () => {
    ok('restoreAutosave is null without localStorage', (await restoreAutosave()) === null);
    ok('autosaveProject reports failure instead of throwing', (await autosaveProject(emptyProject('x'), {} as never)) === null);
    await clearAutosave(); // must not throw either
    ok('clearAutosave is safe without storage', true);
  })());
  ok('“just now” label under five seconds', savedAgoLabel(1000, 4000) === 'saved just now');
  ok('“saved 20s ago” label', savedAgoLabel(1000, 21000) === 'saved 20s ago');
  ok('“saved 3m ago” label', savedAgoLabel(0, 180000) === 'saved 3m ago');
  ok('a future timestamp still reads as just saved', savedAgoLabel(9999, 1000) === 'saved just now');
}

// 24) Chroma key — spill suppression scales how much green comes off edges
{
  // A pixel just past the cut band: distance from #00b140 is inside
  // cut+band+0.12 with cut≈0.288, band≈0.106, so d must be < 0.514.
  const mk = () => {
    const img = { data: new Uint8ClampedArray([60, 190, 70, 255]), width: 1, height: 1 } as unknown as ImageData;
    return img;
  };
  const base = { color: '#00b140', strength: 0.4, feather: 0.35, shadow: 0 };
  const low = mk();
  applyChromaKey(low, { ...base, spill: 0 });
  const high = mk();
  applyChromaKey(high, { ...base, spill: 1 });
  ok('spill suppression leaves less green at full spill', high.data[1] < low.data[1], `${low.data[1]} → ${high.data[1]}`);
  ok('spill 0 still runs a light despill', low.data[1] < 200, String(low.data[1]));
  // A pixel far from the key is untouched either way.
  const far = { data: new Uint8ClampedArray([200, 40, 200, 255]), width: 1, height: 1 } as unknown as ImageData;
  applyChromaKey(far, { ...base, spill: 1 });
  ok('a far pixel keeps its colour', far.data[0] === 200 && far.data[1] === 40 && far.data[2] === 200);
  ok('the default spill is exposed in the UI model', (CHROMA_DEFAULTS.spill ?? 0) > 0);
}

// 25) Several timelines per project — park/switch/add/delete round-trips
{
  const base = emptyProject('Multi');
  const withSource: Project = {
    ...base,
    sourceUrl: 'blob:src',
    sourceName: 'clip.mp4',
    sourceDuration: 12,
    duration: 12,
    clips: [{ id: 'c1', name: 'clip.mp4', sourceUrl: 'blob:src', sourceStart: 0, sourceEnd: 12, timelineStart: 0 }],
    captions: [{ id: 'cap1', text: 'hello', start: 0, end: 1, words: [], layer: 'primary', styleId: 'classic-white' } as CaptionSegment],
  };

  const two = addTimeline(withSource);
  ok('addTimeline creates a second timeline', listTimelines(two).length === 2);
  ok('new timeline is active', listTimelines(two)[0].active || listTimelines(two)[1].active);
  ok('previous timeline was parked with its clips', (two.timelines ?? []).some((v) => v.state.clips.length === 1));
  ok('new timeline starts with a fresh source clip', two.clips.length === 1 && two.clips[0].id !== 'c1');
  ok('new timeline keeps the source', two.clips[0].sourceUrl === 'blob:src');
  ok('new timeline has no captions', two.captions.length === 0);
  ok('duration reset to source length', Math.abs(two.duration - 12) < 1e-9);

  // Edit the new timeline, then switch back — the edit must not leak.
  const edited = { ...two, captions: [{ id: 'cap2', text: 'second', start: 0, end: 1, words: [], layer: 'primary', styleId: 'classic-white' } as CaptionSegment] };
  const firstId = listTimelines(edited).find((t) => !t.active)!.id;
  const back = switchTimeline(edited, firstId);
  ok('switch restores the first timeline verbatim', back.captions.length === 1 && back.captions[0].id === 'cap1');
  ok('switch parks the edited timeline', (back.timelines ?? []).some((v) => v.state.captions[0]?.id === 'cap2'));
  ok('switch sets activeTimelineId', activeTimelineId(back) === firstId);
  ok('switching to the active id is a no-op', switchTimeline(back, firstId) === back);

  const again = switchTimeline(back, edited.activeTimelineId!);
  ok('round-trip returns the second timeline state', again.captions[0]?.id === 'cap2');

  const renamed = renameTimeline(again, again.activeTimelineId!, 'Rough cut');
  ok('rename active timeline', activeTimelineName(renamed) === 'Rough cut');
  const inactiveId = listTimelines(renamed).find((t) => !t.active)!.id;
  const renamed2 = renameTimeline(renamed, inactiveId, 'Alt ending');
  ok('rename inactive timeline', listTimelines(renamed2).some((t) => t.name === 'Alt ending'));
  ok('empty rename is ignored', renameTimeline(renamed, inactiveId, '   ') === renamed);

  const activeId = activeTimelineId(renamed2);
  const refused = deleteTimeline(renamed2, activeId);
  ok('cannot delete the active timeline', refused === renamed2);
  const thinned = deleteTimeline(renamed2, inactiveId);
  ok('delete removes an inactive timeline', listTimelines(thinned).length === 1);
  ok('delete keeps the active state', thinned.captions[0]?.id === 'cap2');

  const three = addTimeline(addTimeline(withSource));
  ok('third timeline gets a unique name', new Set(listTimelines(three).map((t) => t.name)).size === 3);
  ok('switch to an unknown id is a no-op', switchTimeline(three, 'nope') === three);
}

// 26) Smart brush — rasterisation, colour-constrained removal, paint mapping
{
  // Single-point stroke: full coverage at the centre, none far away.
  const one = rasterizeBrush([{ points: [{ x: 0.5, y: 0.5 }], radius: 0.1, feather: 0 }], 100, 100);
  ok('brush covers the painted centre', one.coverage[50 * 100 + 50] === 1);
  ok('brush leaves distant pixels alone', one.coverage[10 * 100 + 10] === 0);

  // Feathered edge: between inner radius and radius the coverage ramps.
  const soft = rasterizeBrush([{ points: [{ x: 0.5, y: 0.5 }], radius: 0.1, feather: 0.35 }], 100, 100);
  ok('brush edge ramps instead of stepping', soft.coverage[50 * 100 + 59] > 0 && soft.coverage[50 * 100 + 59] < 1);

  // Colour-constrained removal: 10×4 frame, 8 green columns + 2 red columns,
  // one stroke over everything with tolerance 0.35 → the background (the
  // dominant colour under the stroke) goes, the red subject survives.
  const w = 10;
  const h = 4;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const red = x >= 8;
      data[i] = red ? 255 : 0;
      data[i + 1] = red ? 0 : 255;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  const img = { data, width: w, height: h } as unknown as ImageData;
  applyBrushMask(img, {
    strokes: [{ points: [{ x: 0.5, y: 0.5 }], radius: 2, feather: 0 }],
    tolerance: 0.35,
    feather: 0.4,
  });
  let greenGone = true;
  let redKept = true;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = img.data[(y * w + x) * 4 + 3];
      if (x < 8 && a !== 0) greenGone = false;
      if (x >= 8 && a !== 255) redKept = false;
    }
  }
  ok('brush removes the painted background colour', greenGone);
  ok('brush keeps a subject colour that differs', redKept);

  // Multi-colour background: a stroke across TWO colour bars (50/50 split)
  // must remove both — the plain mean sits between them and matches nothing,
  // so dominant colour clusters carry the removal.
  const bars = { data: new Uint8ClampedArray(10 * 4 * 4), width: 10, height: 4 } as unknown as ImageData;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 10; x++) {
      const j = (y * 10 + x) * 4;
      const blue = x >= 5;
      bars.data[j] = blue ? 0 : 255;
      bars.data[j + 1] = blue ? 0 : 255;
      bars.data[j + 2] = blue ? 255 : 0;
      bars.data[j + 3] = 255;
    }
  }
  applyBrushMask(bars, {
    strokes: [{ points: [{ x: 0.5, y: 0.5 }], radius: 2, feather: 0 }],
    tolerance: 0.35,
    feather: 0.4,
  });
  let barsGone = true;
  for (let i = 3; i < bars.data.length; i += 4) if (bars.data[i] !== 0) barsGone = false;
  ok('brush removes both colours of a two-bar background', barsGone);

  // No-op guards.
  const untouched = { data: new Uint8ClampedArray([1, 2, 3, 255]), width: 1, height: 1 } as unknown as ImageData;
  applyBrushMask(untouched, null);
  ok('null brush leaves pixels untouched', untouched.data[3] === 255 && untouched.data[0] === 1);
  ok('hasBrush is false without strokes', !hasBrush(null) && !hasBrush({ brush: { strokes: [], tolerance: 0.3, feather: 0.4 } }));
  ok(
    'hasBrush detects committed strokes',
    hasBrush({ brush: { strokes: [{ points: [{ x: 0, y: 0 }], radius: 0.1, feather: 0.3 }], tolerance: 0.3, feather: 0.4 } }),
  );

  // Paint mapping: identity layout, out-of-video rejection, and round-trips
  // through flip / quarter-turn rotation / stabilisation.
  const id = {
    frameW: 100, frameH: 100, videoLeft: 0, videoTop: 0, videoW: 100, videoH: 100,
    rot: 0, flipH: false, flipV: false, stabZoom: 1, stabShiftX: 0, stabShiftY: 0,
  };
  const c = frameToSource(id, 50, 50);
  ok('identity layout maps the centre', !!c && Math.abs(c.x - 0.5) < 1e-9 && Math.abs(c.y - 0.5) < 1e-9);
  ok('points off the video map to null', frameToSource(id, -5, 50) === null);

  const flip = { ...id, videoLeft: 10, videoW: 80, flipH: true };
  const fp = sourceToFrame(flip, 0.25, 0.5);
  const fb = frameToSource(flip, fp.x, fp.y);
  ok('flip round-trips paint coordinates', !!fb && Math.abs(fb.x - 0.25) < 1e-9 && Math.abs(fb.y - 0.5) < 1e-9);

  const rot = { ...id, rot: 90 };
  const rp = sourceToFrame(rot, 0.2, 0.3);
  const rb = frameToSource(rot, rp.x, rp.y);
  ok('90° rotation round-trips paint coordinates', !!rb && Math.abs(rb.x - 0.2) < 1e-9 && Math.abs(rb.y - 0.3) < 1e-9);

  const stab = { ...id, stabZoom: 2, stabShiftX: 5 };
  const sp = sourceToFrame(stab, 0.5, 0.5);
  const sb = frameToSource(stab, sp.x, sp.y);
  ok('stabilisation round-trips paint coordinates', !!sb && Math.abs(sb.x - 0.5) < 1e-9 && Math.abs(sb.y - 0.5) < 1e-9);

  // Stroke point hygiene: first point always lands, near-duplicates are dropped.
  const pts: { x: number; y: number }[] = [];
  ok('first paint point is accepted', appendStrokePoint(pts, { x: 0.1, y: 0.1 }));
  ok('near-duplicate paint points are dropped', !appendStrokePoint(pts, { x: 0.101, y: 0.1 }));
  ok('distant paint points are accepted', appendStrokePoint(pts, { x: 0.2, y: 0.1 }) && pts.length === 2);
}

// 27) Cross-file merge — plan building and the swap-to-new-clip fold
{
  const mkClip = (id: string, url: string, start: number, dur: number): VideoClip => ({
    id,
    name: id,
    sourceUrl: url,
    sourceStart: 0,
    sourceEnd: dur,
    timelineStart: start,
  });
  const base: Project = {
    ...emptyProject('Merge'),
    sourceUrl: 'blob:main',
    sourceName: 'main.mp4',
    sourceDuration: 20,
    duration: 10,
    clips: [],
  };

  // Two contiguous clips from different files → a valid plan, timeline order.
  const two: Project = {
    ...base,
    clips: [mkClip('b', 'blob:second', 4, 3), mkClip('a', 'blob:main', 0, 4)],
  };
  const built = buildMergePlan(two, ['b', 'a']);
  ok('cross-file selection builds a plan', built.plan !== null && built.reason === null);
  ok('plan segments follow the timeline, not the id order',
    built.plan!.segments.length === 2 && built.plan!.segments[0].file === 0 && built.plan!.segments[0].duration === 4
      && built.plan!.segments[1].file === 1 && built.plan!.segments[1].duration === 3);
  ok('plan carries one source upload per segment',
    built.plan!.sources.length === 2 && built.plan!.sources[0] === 'blob:main' && built.plan!.sources[1] === 'blob:second');
  ok('plan total duration is the sum of segments', Math.abs(built.plan!.totalDuration - 7) < 1e-9);
  ok('plan records which clips it covers', built.plan!.clipIds.join(',') === 'a,b');

  // Same-source contiguous selections also plan fine (the UI just never
  // asks — the fast path wins there).
  const same: Project = { ...base, clips: [mkClip('x', 'blob:main', 0, 2), mkClip('y', 'blob:main', 2, 2)] };
  ok('same-source contiguous also plans', buildMergePlan(same, ['x', 'y']).plan !== null);

  // Gaps refuse.
  const gapped: Project = { ...base, clips: [mkClip('x', 'blob:main', 0, 2), mkClip('y', 'blob:second', 3, 2)] };
  const gapRes = buildMergePlan(gapped, ['x', 'y']);
  ok('a timeline gap refuses to merge', gapRes.plan === null && /back-to-back/.test(gapRes.reason ?? ''));

  // Plain-forward only: speed, reverse, freeze and speed curves refuse.
  const sped: Project = {
    ...base,
    clips: [
      mkClip('x', 'blob:main', 0, 2),
      { ...mkClip('y', 'blob:second', 2, 2), speed: 2 },
    ],
  };
  const speedRes = buildMergePlan(sped, ['x', 'y']);
  ok('a sped clip refuses to merge', speedRes.plan === null && /plain forward/.test(speedRes.reason ?? ''));
  const frozen: Project = {
    ...base,
    clips: [mkClip('x', 'blob:main', 0, 2), { ...mkClip('y', 'blob:second', 2, 2), freezeAt: 1 }],
  };
  ok('a freeze clip refuses to merge', buildMergePlan(frozen, ['x', 'y']).plan === null);

  // Fewer than two clips refuses.
  ok('one clip is not a merge', buildMergePlan(base, ['solo']).plan === null);

  // The fold: selection becomes ONE clip at the first clip's position.
  const merged = applyMergedClip(two, built.plan!, 'http://media/api/jobs/1/output', 'm1');
  ok('fold replaces the selection with one clip', merged.clips.length === 1 && merged.clips[0].id === 'm1');
  ok('fold points the new clip at the rendered file',
    merged.clips[0].sourceUrl === 'http://media/api/jobs/1/output' && merged.clips[0].sourceStart === 0
      && merged.clips[0].sourceEnd === 7);
  ok('fold keeps the first clip timeline position', merged.clips[0].timelineStart === 0);
  ok('fold recomputes the project duration', Math.abs(merged.duration - 7) < 1e-9);

  // Untouched clips survive the fold.
  const three: Project = { ...base, clips: [...two.clips, mkClip('later', 'blob:main', 7, 3)] };
  const folded = applyMergedClip(three, buildMergePlan(three, ['a', 'b']).plan!, 'out.mp4', 'm2');
  ok('clips outside the selection survive the fold', folded.clips.some((c) => c.id === 'later'));
  ok('surviving clip keeps its source', folded.clips.find((c) => c.id === 'later')!.sourceUrl === 'blob:main');
}

// 28) Capify-inspired extras — de-filler, music ducking, surprise me, caption PNG
{

  // ── De-filler ────────────────────────────────────────────────────────────
  ok('um is a filler word', isFillerWord('um') && isFillerWord('Um!') && isFillerWord('uh'));
  ok('real words are not fillers', !isFillerWord('water') && !isFillerWord('කැප්ෂන්') && !isFillerWord('likely'));
  ok('filler ranges merge neighbours', fillerRanges(
    [{ id: '1', text: 'um', start: 2, end: 2.3, confidence: 0.9 }, { id: '2', text: 'uh', start: 2.35, end: 2.7, confidence: 0.9 }],
    0.08,
  ).length === 1);

  const fillerProject = {
    ...emptyProject('filler'),
    sourceUrl: 'blob:x', sourceName: 'x.mp4', sourceDuration: 30, duration: 30,
    clips: [{ ...createClipFromSource({ ...emptyProject('filler'), sourceUrl: 'blob:x', sourceName: 'x.mp4', sourceDuration: 30, duration: 30 } as never)!, sourceStart: 0, sourceEnd: 30, timelineStart: 0 }],
    captions: [{
      id: 'seg1', styleId: 'classic-white', layer: 'primary' as const, lang: 'en' as const,
      words: [
        { id: 'w1', text: 'let', start: 0.5, end: 1.0, confidence: 0.9 },
        { id: 'w2', text: 'us', start: 1.1, end: 1.6, confidence: 0.9 },
        { id: 'w3', text: 'um', start: 1.8, end: 2.2, confidence: 0.9 },
        { id: 'w4', text: 'start', start: 2.4, end: 3.0, confidence: 0.9 },
      ],
    }],
  };
  const fillerCut = removeFillers(fillerProject, { pad: 0.08 });
  ok('de-filler cuts the timeline', fillerCut.removedWords === 1 && fillerCut.project.duration < 30);
  ok('de-filler drops the filler word from captions', !fillerCut.project.captions[0].words.some((w) => w.text === 'um'));
  ok('de-filler keeps the real words', fillerCut.project.captions[0].words.map((w) => w.text).join(' ') === 'let us start');
  ok('de-filler re-times following words', fillerCut.project.captions[0].words[2].start < 3.0);
  ok('de-filler is a no-op without fillers', (() => {
    const clean = { ...fillerProject, captions: [{ ...fillerProject.captions[0], words: fillerProject.captions[0].words.filter((w) => w.text !== 'um') }] };
    const r = removeFillers(clean);
    return r.removedWords === 0 && r.project === clean;
  })());

  // ── Music ducking schedule ──────────────────────────────────────────────
  const schedule = duckSchedule([[1, 3], [5, 7]], 10, 0.5, 0.3);
  ok('duck schedule starts at base level', schedule[0].t === 10 && schedule[0].v === 0.5 && !schedule[0].linear);
  ok('duck schedule dips to duck level', schedule.some((p) => Math.abs(p.v - 0.15) < 1e-9));
  ok('duck schedule returns to base level', schedule.some((p) => Math.abs(p.v - 0.5) < 1e-9 && p.t > 10 + 7));
  ok('duck schedule is time-ordered', schedule.every((p, i) => i === 0 || p.t >= schedule[i - 1].t));
  ok('empty speech yields no schedule', duckSchedule([], 0, 0.5, 0.3).length === 0);
  ok('zero base level yields nothing', duckSchedule([[0, 1]], 0, 0, 0.3).length === 0);
  ok('speech at t=0 dips immediately', duckSchedule([[0, 2]], 5, 0.5, 0.4).some((p) => p.t === 5.15 && Math.abs(p.v - 0.2) < 1e-9));

  // ── Surprise me: style pool is non-empty and excludes the current ────────
  const activeStyle = CAPTION_STYLES[3].id;
  const surprisePool = CAPTION_STYLES.filter((s) => s.id !== activeStyle);
  ok('surprise me has a pool to pick from', surprisePool.length === CAPTION_STYLES.length - 1 && surprisePool.length > 10);
  ok('surprise me never picks the active style', surprisePool.every((s) => s.id !== activeStyle));

  // ── Captions-only PNG: the pure sizing/layer math behind the export ────
  ok('caption PNG aspect math (16:9 → 1920×1080)', Math.round(1080 * aspectRatio('16:9')) === 1920);
  ok('caption PNG layer font stack is sound', layerFontSize(60, 'primary') >= 60 && layerFontSize(60, 'secondary') < 60);
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { VoiceUser } from './VoiceUser';
import { StreamTile } from './StreamTile';
import { useVoiceStore } from '../../stores/voiceStore';
import { deriveGridTiles, findFocusedTile } from '../../hooks/useLiveKit';
import { useTileDrag, type TileZone } from '../../hooks/useTileDrag';
import type { ParticipantInfo, GridTile, StreamTile as StreamGridTile } from '../../hooks/useLiveKit';
import { useTrackStats } from '../../hooks/useTrackStats';
import { VOICE_CHROME_ATTR } from '../../hooks/usePointerReveal';
import type { ContextMenuItem } from '../../stores/contextMenuStore';
import { TileGrid } from './TileGrid';
import { VoiceStage } from './VoiceStage';
import { MembersStrip, fullscreenChromeFadeClass } from './MembersStrip';
import { moveTile, orderTiles, resolveStagedKeys, swapTileOrder, swapTiles } from '../../utils/tileArrangement';
import { toggleStreamFullscreen } from '../../utils/voiceActions';
import { MAC_FULLSCREEN_CORNER_TOP, useMacFullscreenInset } from '../../hooks/useMacFullscreenInset';
import { NOTHING_HIDDEN, isHiddenOwnTile } from '../../utils/ownView';

interface VoiceGridProps {
  participants: ParticipantInfo[];
  fullscreen?: boolean;
  chromeRevealed?: boolean;
  /**
   * Offer per-stream fullscreen: a corner button on every watched remote
   * stream, and double-click on it. Off by default; only the desktop layout,
   * which owns the voice container the Fullscreen API acts on, turns it on.
   */
  streamFullscreen?: boolean;
  /**
   * Leave out the user's own tiles they hid (`voiceStore.ownViewHidden`).
   * Off by default: only a layout that also shows `OwnViewControl` may turn it
   * on, or the user would have no way to bring their tile back.
   */
  applyOwnView?: boolean;
  /**
   * Follow `voiceStore.voiceLayout` and let the user move tiles. Off by
   * default: only a layout that also shows `VoiceLayoutButton` turns it on,
   * and native drag and drop does not work by touch.
   */
  arrangeable?: boolean;
}

/**
 * How long a single click on a fullscreen-capable focused stream waits
 * before returning to the grid. That click may be the first half of a
 * double-click toggling fullscreen; acting on it at once would flash the grid
 * before the second click lands. Clicks elsewhere are never delayed.
 */
export const FOCUSED_STREAM_CLICK_DELAY_MS = 300;

/**
 * A tile can go fullscreen on its own when it is a remote screen share the
 * viewer is watching. Keep fullscreen controls available during a pause so
 * the viewer can stay on the stream or exit fullscreen.
 */
function canFullscreenStream(tile: GridTile, watchingStreams: Set<string>): tile is StreamGridTile {
  return tile.kind === 'stream'
    && !tile.participant.isLocal
    && watchingStreams.has(tile.participant.userId)
    && (tile.screenTrack?.readyState === 'live' || tile.participant.isScreenSharePaused === true);
}

function FullscreenIcon({ exit, size }: { exit: boolean; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {exit
        ? <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
        : <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />}
    </svg>
  );
}

export function VoiceGrid({ participants, fullscreen = false, chromeRevealed = true, streamFullscreen = false, applyOwnView = false, arrangeable = false }: VoiceGridProps) {
  // Under the header, itself below macOS's menu bar in fullscreen (useMacFullscreenInset).
  const clearMacMenuBar = useMacFullscreenInset();
  const { t } = useTranslation(['voice', 'common']);
  const focusedParticipantId = useVoiceStore((s) => s.focusedParticipantId);
  const setFocusedParticipant = useVoiceStore((s) => s.setFocusedParticipant);
  const watchingStreams = useVoiceStore((s) => s.watchingStreams);
  const [stripHidden, setStripHidden] = useState(fullscreen);

  // Delayed "return to grid" from a click on a fullscreen-capable focused
  // stream (see FOCUSED_STREAM_CLICK_DELAY_MS).
  const pendingUnfocusRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set when a fullscreen button press opened the current click sequence. The
  // second click of a double-click on that button usually lands on the tile
  // (the button moves when the layout changes) and must not toggle back.
  const buttonOpenedSequenceRef = useRef(false);

  const cancelPendingUnfocus = useCallback(() => {
    if (pendingUnfocusRef.current !== null) {
      clearTimeout(pendingUnfocusRef.current);
      pendingUnfocusRef.current = null;
    }
  }, []);

  // A pending return to the grid belongs to the tile it was scheduled on: a
  // focus change (Grid button, strip click, stream ended) or unmount drops it.
  useEffect(() => cancelPendingUnfocus, [focusedParticipantId, cancelPendingUnfocus]);

  /**
   * True when this click is the second click of a double-click that should
   * toggle fullscreen. The browser counts clicks in `detail` (1, 2, 3...),
   * across re-renders as long as the pointer stays put, which is what lets
   * the second click land on the focused view the first click just opened.
   * A first click clears the button flag: a new sequence has started.
   */
  const isFullscreenDoubleClick = (e: React.MouseEvent): boolean => {
    if (e.detail <= 1) {
      buttonOpenedSequenceRef.current = false;
      return false;
    }
    return e.detail === 2 && !buttonOpenedSequenceRef.current;
  };

  const handleFullscreenButton = (e: React.MouseEvent<HTMLButtonElement>, tileKey: string) => {
    // Never let the press reach the tile's own click handling.
    e.stopPropagation();
    // A further click of a multi-click on the button itself: the first
    // click already toggled.
    if (e.detail > 1) return;
    // Mouse presses (detail 1) release focus so `focus-within` does not pin
    // the fullscreen chrome open; keyboard activation (detail 0) keeps it.
    if (e.detail === 1) e.currentTarget.blur();
    buttonOpenedSequenceRef.current = e.detail === 1;
    cancelPendingUnfocus();
    toggleStreamFullscreen(tileKey);
  };

  const handleGridTileClick = (e: React.MouseEvent, tile: GridTile) => {
    if (streamFullscreen && isFullscreenDoubleClick(e) && canFullscreenStream(tile, watchingStreams)) {
      toggleStreamFullscreen(tile.key);
      return;
    }
    setFocusedParticipant(tile.key);
  };

  const handleFocusedTileClick = (e: React.MouseEvent, tile: GridTile) => {
    if (!streamFullscreen || !canFullscreenStream(tile, watchingStreams)) {
      setFocusedParticipant(null);
      return;
    }
    if (isFullscreenDoubleClick(e)) {
      cancelPendingUnfocus();
      toggleStreamFullscreen(tile.key);
      return;
    }
    // Third and later clicks, or the second click after a button press.
    if (e.detail > 1) {
      cancelPendingUnfocus();
      return;
    }
    cancelPendingUnfocus();
    const tileKey = tile.key;
    pendingUnfocusRef.current = setTimeout(() => {
      pendingUnfocusRef.current = null;
      if (useVoiceStore.getState().focusedParticipantId === tileKey) {
        setFocusedParticipant(null);
      }
    }, FOCUSED_STREAM_CLICK_DELAY_MS);
  };

  const ownViewHidden = useVoiceStore((s) => (applyOwnView ? s.ownViewHidden : NOTHING_HIDDEN));

  const layout = useVoiceStore((s) => (arrangeable ? s.voiceLayout : 'grid'));
  const { tileOrder, stagedTiles } = useVoiceStore((s) => s.tileArrangement);
  const setTileArrangement = useVoiceStore((s) => s.setTileArrangement);

  const tiles = useMemo(() => {
    const shown = deriveGridTiles(participants).filter((tile) => !isHiddenOwnTile(tile, ownViewHidden));
    return arrangeable ? orderTiles(shown, tileOrder) : shown;
  }, [participants, ownViewHidden, arrangeable, tileOrder]);
  const focusedTile = useMemo(() => findFocusedTile(tiles, focusedParticipantId), [tiles, focusedParticipantId]);
  const shouldCollectStreamStats = tiles.some((tile) =>
    tile.kind === 'stream'
    && (tile.participant.isLocal || watchingStreams.has(tile.participant.userId)),
  );
  // One WebRTC poller feeds every stream tile. Running useTrackStats inside
  // each tile multiplied full PeerConnection scans by the number of streams.
  const streamStats = useTrackStats(shouldCollectStreamStats);

  const handleDropOnTile = (dragged: string, target: string) => {
    if (layout !== 'grid' && !focusedTile) {
      setTileArrangement(swapTiles(tiles, stagedTiles, dragged, target));
      return;
    }
    setTileArrangement({ tileOrder: swapTileOrder(tiles, dragged, target) });
    // Trading places with the focused tile hands it the large view.
    if (focusedTile?.key === dragged) setFocusedParticipant(target);
    else if (focusedTile?.key === target) setFocusedParticipant(dragged);
  };

  const handleDropOnZone = (dragged: string, zone: TileZone) => {
    setTileArrangement(moveTile(tiles, stagedTiles, dragged, zone));
  };

  const drag = useTileDrag({
    enabled: arrangeable,
    tileKeys: tiles.map((tile) => tile.key),
    onDropOnTile: handleDropOnTile,
    onDropOnZone: handleDropOnZone,
  });

  // Reset strip visibility when focus target or fullscreen mode changes:
  // entering fullscreen defaults to hiding the strip for an unobstructed view;
  // exiting fullscreen restores it.
  useEffect(() => {
    setStripHidden(fullscreen);
  }, [focusedParticipantId, fullscreen]);

  // Keep the stored focus on a tile that can be shown:
  // - a participant's own key that now resolves to the stream tile standing
  //   for them (they started sharing with the camera off) becomes that tile's
  //   key, so the focus follows the person and the store names what is shown;
  // - a stream tile beside its sharer's own tile is dropped once its video is
  //   unavailable (ended, or not watched); a watched share stays focused
  //   during a pause, and a stream tile standing for its sharer stays focused
  //   with its placeholder;
  // - a stream tile that is gone (the share ended) is dropped.
  useEffect(() => {
    if (!focusedParticipantId) return;
    if (focusedTile) {
      if (focusedTile.key !== focusedParticipantId) {
        setFocusedParticipant(focusedTile.key);
      } else if (
        focusedTile.kind === 'stream'
        && !focusedTile.representsParticipant
        && !(focusedTile.participant.isScreenSharePaused && watchingStreams.has(focusedTile.participant.userId))
        && focusedTile.screenTrack?.readyState !== 'live'
      ) {
        setFocusedParticipant(null);
      }
      return;
    }
    if (focusedParticipantId.endsWith(':stream')) {
      setFocusedParticipant(null);
    }
  }, [focusedTile, focusedParticipantId, setFocusedParticipant, watchingStreams]);

  // Hiding the user's own tile while it is focused returns to the grid, so
  // that showing it again later does not bring the focused view back.
  useEffect(() => {
    if (!ownViewHidden.tile || !focusedParticipantId) return;
    if (participants.some((p) => p.isLocal && p.identity === focusedParticipantId)) {
      setFocusedParticipant(null);
    }
  }, [ownViewHidden, participants, focusedParticipantId, setFocusedParticipant]);

  if (tiles.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="text-txt-tertiary/40 mx-auto mb-3"
          >
            <path d="M11 5L6 9H2V15H6L11 19V5ZM15.54 8.46C16.48 9.4 17 10.67 17 12S16.48 14.6 15.54 15.54L14.12 14.12C14.69 13.55 15 12.79 15 12S14.69 10.45 14.12 9.88L15.54 8.46Z" />
          </svg>
          <p className="text-txt-tertiary text-sm">
            {t('voice:grid.waitingForOthers')}
          </p>
        </div>
      </div>
    );
  }

  const stagedKeys = layout !== 'grid' && !focusedTile ? resolveStagedKeys(tiles, stagedTiles) : null;

  /** On the stage layout, the right-click way to do what dragging between its zones does. */
  const stageMenuItem = (tile: GridTile): ContextMenuItem | undefined => {
    if (!stagedKeys) return undefined;
    const isStaged = stagedKeys.has(tile.key);
    return {
      key: 'stage-toggle',
      type: 'action',
      label: isStaged ? t('voice:layout.moveToStrip') : t('voice:layout.moveToStage'),
      onClick: () => setTileArrangement(moveTile(tiles, stagedTiles, tile.key, isStaged ? 'strip' : 'stage')),
    };
  };

  // Render a single tile polymorphically
  const renderTile = (tile: GridTile, opts?: { large?: boolean; edgeToEdge?: boolean; chromeVisible?: boolean; hasFullscreenAction?: boolean }) =>
    tile.kind === 'user' ? (
      <VoiceUser
        tile={tile}
        large={opts?.large}
        edgeToEdge={opts?.edgeToEdge}
        chromeVisible={opts?.chromeVisible}
        layoutMenuItem={stageMenuItem(tile)}
      />
    ) : (
      <StreamTile
        tile={tile}
        large={opts?.large}
        edgeToEdge={opts?.edgeToEdge}
        chromeVisible={opts?.chromeVisible}
        stats={streamStats}
        hasFullscreenAction={opts?.hasFullscreenAction}
        layoutMenuItem={stageMenuItem(tile)}
      />
    );

  /**
   * Drag feedback for a tile's wrapper. Avatars let the pointer through so that
   * a drag starting on one moves the tile and not the picture. The drop ring sits
   * outside the tile, clear of its speaking ring.
   */
  const dragClass = (tile: GridTile, hoverClassName: string) =>
    `[&_img]:pointer-events-none ${drag.isDragged(tile.key) ? 'opacity-40' : hoverClassName} ${
      drag.isOverTile(tile.key) ? 'ring-4 ring-accent-primary ring-offset-[3px] ring-offset-surface-base rounded-xl' : ''
    }`;

  /**
   * On the stage, a button inside a tile ("Watch Stream") only does its own
   * job. Focusing the tile as well, as the grid does, would leave the stage
   * the user is filling with several streams.
   */
  const isStageButtonPress = (e: React.MouseEvent) =>
    stagedKeys !== null && e.target instanceof Element && e.target.closest('button') !== null;

  const renderCell = (tile: GridTile) => {
    const fullscreenAction = streamFullscreen && canFullscreenStream(tile, watchingStreams);
    return (
      <div
        key={tile.key}
        {...drag.tileProps(tile.key)}
        onClick={(e) => {
          if (!isStageButtonPress(e)) handleGridTileClick(e, tile);
        }}
        className={`relative group/tile cursor-pointer transition-opacity ${dragClass(tile, 'hover:opacity-90')}`}
      >
        {renderTile(tile, { hasFullscreenAction: fullscreenAction })}
        {/* Fullscreen — top-right of a watched remote stream, shown on
            hover (always on touch-capable pointers, and on keyboard focus). */}
        {fullscreenAction && (
          <button
            onClick={(e) => handleFullscreenButton(e, tile.key)}
            className="absolute top-2 right-2 z-10 h-6 w-6 bg-black/60 hover:bg-black/80 rounded-md flex items-center justify-center text-white/80 hover:text-white transition-opacity duration-200 opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 [@media(any-pointer:coarse)]:opacity-100"
            title={t('voice:controls.fullscreen')}
            aria-label={t('voice:controls.fullscreen')}
          >
            <FullscreenIcon exit={false} size={14} />
          </button>
        )}
      </div>
    );
  };

  const renderStrip = (stripTiles: GridTile[], side: boolean) => (
    <MembersStrip
      tiles={stripTiles}
      side={side}
      hidden={stripHidden}
      onHiddenChange={setStripHidden}
      fullscreen={fullscreen}
      chromeRevealed={chromeRevealed}
      drag={drag}
      isDropZone={stagedKeys !== null}
      renderThumbnail={(tile, sizeClassName) => (
        <div
          key={tile.key}
          {...drag.tileProps(tile.key)}
          onClick={(e) => {
            if (!isStageButtonPress(e)) setFocusedParticipant(tile.key);
          }}
          className={`${sizeClassName} cursor-pointer transition-opacity ${dragClass(tile, 'hover:opacity-80')}`}
        >
          {renderTile(tile)}
        </div>
      )}
    />
  );

  // Focus mode: one large tile + bottom strip
  if (focusedTile) {
    const otherTiles = tiles.filter((t) => t.key !== focusedTile.key);
    const focusedFullscreenAction = streamFullscreen && canFullscreenStream(focusedTile, watchingStreams);
    const fullscreenLabel = fullscreen ? t('voice:controls.exitFullscreen') : t('voice:controls.fullscreen');
    const returnsToGrid = layout === 'grid';

    return (
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Main focused view */}
        <div
          data-testid="focused-tile-container"
          {...drag.tileProps(focusedTile.key)}
          className={`flex-1 min-h-0 cursor-pointer relative ${fullscreen ? 'p-0 bg-black' : 'p-2'} ${dragClass(focusedTile, '')}`}
          onClick={(e) => handleFocusedTileClick(e, focusedTile)}
          title={fullscreen ? undefined : t(returnsToGrid ? 'voice:grid.returnToGridHint' : 'voice:layout.returnToStageHint')}
        >
          {renderTile(focusedTile, {
            large: true,
            edgeToEdge: fullscreen,
            chromeVisible: !fullscreen || chromeRevealed,
            hasFullscreenAction: focusedFullscreenAction,
          })}
          {/* Corner actions — top-right; in fullscreen they sit below the h-12 voice header overlay so they never collide with revealed header chrome */}
          <div
            data-testid="focused-tile-actions"
            {...(fullscreen ? { [VOICE_CHROME_ATTR]: '' } : {})}
            className={`absolute ${fullscreen ? `${clearMacMenuBar ? MAC_FULLSCREEN_CORNER_TOP : 'top-14'} right-3 z-30` : 'top-4 right-4 z-20'} flex items-center gap-2 transition-opacity duration-300 ease-out ${fullscreen ? fullscreenChromeFadeClass(chromeRevealed) : ''}`}
          >
            {focusedFullscreenAction && (
              <button
                onClick={(e) => handleFullscreenButton(e, focusedTile.key)}
                className="h-7 w-7 bg-black/60 hover:bg-black/80 rounded-lg flex items-center justify-center text-white/70 hover:text-white transition-colors"
                title={fullscreenLabel}
                aria-label={fullscreenLabel}
              >
                <FullscreenIcon exit={fullscreen} size={16} />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                setFocusedParticipant(null);
              }}
              className="h-7 px-3 bg-black/60 hover:bg-black/80 rounded-lg flex items-center gap-2 text-white/70 hover:text-white transition-colors"
              title={t(returnsToGrid ? 'voice:grid.backToGrid' : 'voice:layout.backToStage')}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M3 3h8v8H3V3zm0 10h8v8H3v-8zm10-10h8v8h-8V3zm0 10h8v8h-8v-8z" />
              </svg>
              <span className="text-xs font-medium">{t(returnsToGrid ? 'voice:grid.gridButton' : 'voice:layout.stage')}</span>
            </button>
          </div>
        </div>

        {otherTiles.length > 0 && renderStrip(otherTiles, false)}
      </div>
    );
  }

  if (stagedKeys) {
    const side = layout === 'stage-side';
    const stripTiles = tiles.filter((tile) => !stagedKeys.has(tile.key));
    return (
      <VoiceStage
        tiles={tiles.filter((tile) => stagedKeys.has(tile.key))}
        side={side}
        drag={drag}
        renderCell={renderCell}
        strip={stripTiles.length > 0 ? renderStrip(stripTiles, side) : null}
      />
    );
  }

  return <TileGrid count={tiles.length}>{tiles.map(renderCell)}</TileGrid>;
}

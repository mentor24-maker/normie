"use client";

import { GAME_SECTION_TILES, GameSection, GameSnapshot, readAdminJson } from "@/components/admin-game/helpers";

import { InterstitialsSection } from "@/components/admin-game/interstitials-section";
import { ScoringSection } from "@/components/admin-game/scoring-section";
import { LevelsSection } from "@/components/admin-game/levels-section";
import { RedemptionsSection } from "@/components/admin-game/redemptions-section";
import { LevelUpSection } from "@/components/admin-game/level-up-section";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminMediaItem } from "@/lib/admin-media";

import type { GameLevel, GameLevelUpRule, GameLevelEvent, GameEventModule, GameInterstitial, GameProgressiveFeature, GameReward, GameScoringRule } from "@/lib/game-admin";
import { AdminInlineNote, AdminResult } from "@/components/admin-message-strip";

export function AdminGameWorkspace() {
  const [gameLevels, setGameLevels] = useState<GameLevel[]>([]);
  const [eventModules, setEventModules] = useState<GameEventModule[]>([]);
  const [levelUpRules, setLevelUpRules] = useState<GameLevelUpRule[]>([]);
  const [levelEvents, setLevelEvents] = useState<GameLevelEvent[]>([]);
  const [progressiveFeatures, setProgressiveFeatures] = useState<GameProgressiveFeature[]>([]);
  const [rewards, setRewards] = useState<GameReward[]>([]);
  const [scoringRules, setScoringRules] = useState<GameScoringRule[]>([]);
  const [interstitials, setInterstitials] = useState<GameInterstitial[]>([]);
  const [galleryMedia, setGalleryMedia] = useState<AdminMediaItem[]>([]);
  const [activeSection, setActiveSection] = useState<GameSection>("levels");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadTrouble, setLoadTrouble] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [resultAction, setResultAction] = useState<string | null>(null);

  async function loadGalleryMedia() {
    try {
      const response = await fetch("/api/admin/media", { cache: "no-store" });
      const data = await readAdminJson<{ media?: AdminMediaItem[]; error?: string }>(
        response,
        "Failed to load media gallery."
      );
      setGalleryMedia((data.media ?? []).filter((item) => item.kind === "image"));
    } catch {
      setGalleryMedia([]);
    }
  }

  async function loadGame() {
    setIsLoading(true);
    setResultAction("load");
    setError(null);
    setLoadTrouble(null);

    try {
      const response = await fetch("/api/admin/game", { cache: "no-store" });
      const data = await readAdminJson<GameSnapshot & { error?: string }>(response, "Failed to load game settings.");
      setGameLevels(data.gameLevels ?? []);
      setEventModules(data.eventModules ?? []);
      setLevelUpRules(data.levelUpRules ?? []);
      setLevelEvents(data.levelEvents ?? []);
      setProgressiveFeatures(data.progressiveFeatures ?? []);
      setRewards(data.rewards ?? []);
      setScoringRules(data.scoringRules ?? []);
      setInterstitials(data.interstitials ?? []);
    } catch (loadError) {
      setLoadTrouble(loadError instanceof Error ? loadError.message : "Failed to load game settings.");
      setGameLevels([]);
      setEventModules([]);
      setLevelUpRules([]);
      setLevelEvents([]);
      setProgressiveFeatures([]);
      setRewards([]);
      setScoringRules([]);
      setInterstitials([]);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadGame();
    void loadGalleryMedia();
  }, []);

  function resetMessages() {
    setMessage(null);
    setError(null);
  }

  return (
    <section className="admin-stack">
      <section className="admin-section">
        <div className="admin-toolbar alphire-admin-title-row">
          <div>
            <h1 className="alphire-admin-title">Game</h1>
            <p className="alphire-admin-title-line">
              Manage progression tiers and point rewards for the Normie player layer.
            </p>
          </div>
          <div className="admin-actions">
            <Link className="btn" href="/portal/leaderboard">
              Leaderboard
            </Link>
          </div>
        </div>
        <AdminResult scope="game" action={resultAction} onClose={(kind) => (kind === "error" ? setError(null) : setMessage(null))} message={message} error={error} working={isSaving ? "Saving game settings…" : null} />
        {loadTrouble ? <AdminInlineNote>{loadTrouble}</AdminInlineNote> : null}
        <div className="admin-game-tile-grid">
          {GAME_SECTION_TILES.map((tile) => (
            <button
              className={`admin-game-tile${activeSection === tile.key ? " is-active" : ""}`}
              key={tile.key}
              onClick={() => setActiveSection(tile.key)}
              type="button"
            >
              <strong>{tile.label}</strong>
              <span>{tile.description}</span>
            </button>
          ))}
        </div>
      </section>

      {!loadTrouble && activeSection === "levels" ? (
        <LevelsSection
          gameLevels={gameLevels}
          setGameLevels={setGameLevels}
          isLoading={isLoading}
          isSaving={isSaving}
          setIsSaving={setIsSaving}
          setError={setError}
          setMessage={setMessage}
          setAction={setResultAction}
        />
      ) : null}

      {!loadTrouble && activeSection === "level-up" ? (
        <LevelUpSection
          levelUpRules={levelUpRules}
          setLevelUpRules={setLevelUpRules}
          levelEvents={levelEvents}
          setLevelEvents={setLevelEvents}
          progressiveFeatures={progressiveFeatures}
          setProgressiveFeatures={setProgressiveFeatures}
          gameLevels={gameLevels}
          scoringRules={scoringRules}
          eventModules={eventModules}
          isLoading={isLoading}
          isSaving={isSaving}
          setIsSaving={setIsSaving}
          setError={setError}
          setMessage={setMessage}
          setAction={setResultAction}
        />
      ) : null}

      {!loadTrouble && activeSection === "redemptions" ? (
        <RedemptionsSection
          rewards={rewards}
          setRewards={setRewards}
          gameLevels={gameLevels}
          progressiveFeatures={progressiveFeatures}
          galleryMedia={galleryMedia}
          loadGalleryMedia={loadGalleryMedia}
          isLoading={isLoading}
          isSaving={isSaving}
          setIsSaving={setIsSaving}
          setError={setError}
          setMessage={setMessage}
          setAction={setResultAction}
        />
      ) : null}

      {!loadTrouble && activeSection === "scoring" ? (
        <ScoringSection
          scoringRules={scoringRules}
          setScoringRules={setScoringRules}
          isLoading={isLoading}
          isSaving={isSaving}
          setIsSaving={setIsSaving}
          setError={setError}
          setMessage={setMessage}
          setAction={setResultAction}
        />
      ) : null}

      {!loadTrouble && activeSection === "interstitials" ? (
        <InterstitialsSection
          interstitials={interstitials}
          setInterstitials={setInterstitials}
          isLoading={isLoading}
          isSaving={isSaving}
          setIsSaving={setIsSaving}
          setError={setError}
          setMessage={setMessage}
          setAction={setResultAction}
        />
      ) : null}
    </section>
  );
}

import type Database from 'better-sqlite3';
import {
  DEFAULT_SCORING_WEIGHTS,
  ScoringWeightsSchema,
} from '../../../shared/schemas/engine.schema';
import {
  DEFAULT_OVERLAY_WIDGETS,
  OverlayWidgetsConfigSchema,
  UserSettingsSchema,
  UserSettingsUpdateSchema,
  type UserSettings,
  type UserSettingsUpdate,
} from '../../../shared/schemas/settings.schema';

interface SettingsRow {
  default_game: string;
  hotkey_toggle_overlay: string;
  hotkey_toggle_interactive: string;
  overlay_enabled: number;
  overlay_opacity: number;
  overlay_widgets_json: string;
  scoring_weights_json: string;
  pool_boost_multiplier: number;
  marvel_rivals_api_key: string | null;
  updated_at: number;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SettingsRepository {
  constructor(private readonly db: Database.Database) {}

  get(): UserSettings {
    const row = this.db
      .prepare(
        `
        SELECT
          default_game,
          hotkey_toggle_overlay,
          hotkey_toggle_interactive,
          overlay_enabled,
          overlay_opacity,
          overlay_widgets_json,
          scoring_weights_json,
          pool_boost_multiplier,
          marvel_rivals_api_key,
          updated_at
        FROM user_settings
        WHERE id = 1
      `,
      )
      .get() as SettingsRow | undefined;

    if (!row) {
      return UserSettingsSchema.parse({ updatedAt: Date.now() });
    }

    const parsedWidgets = OverlayWidgetsConfigSchema.safeParse(
      safeJsonParse(row.overlay_widgets_json, DEFAULT_OVERLAY_WIDGETS),
    );
    const parsedWeights = ScoringWeightsSchema.safeParse(
      safeJsonParse(row.scoring_weights_json, DEFAULT_SCORING_WEIGHTS),
    );

    return UserSettingsSchema.parse({
      defaultGame: row.default_game,
      hotkeyToggleOverlay: row.hotkey_toggle_overlay,
      hotkeyToggleInteractive: row.hotkey_toggle_interactive,
      overlayEnabled: row.overlay_enabled === 1,
      overlayOpacity: row.overlay_opacity,
      overlayWidgets: parsedWidgets.success ? parsedWidgets.data : DEFAULT_OVERLAY_WIDGETS,
      scoringWeights: parsedWeights.success ? parsedWeights.data : DEFAULT_SCORING_WEIGHTS,
      poolBoostMultiplier: row.pool_boost_multiplier,
      marvelRivalsApiKey: row.marvel_rivals_api_key,
      updatedAt: row.updated_at,
    });
  }

  update(patchInput: UserSettingsUpdate): UserSettings {
    const patch = UserSettingsUpdateSchema.parse(patchInput);
    const current = this.get();

    const next: UserSettings = UserSettingsSchema.parse({
      ...current,
      ...patch,
      overlayWidgets: patch.overlayWidgets ?? current.overlayWidgets,
      scoringWeights: patch.scoringWeights ?? current.scoringWeights,
      updatedAt: Date.now(),
    });

    this.db
      .prepare(
        `
        UPDATE user_settings
        SET
          default_game = ?,
          hotkey_toggle_overlay = ?,
          hotkey_toggle_interactive = ?,
          overlay_enabled = ?,
          overlay_opacity = ?,
          overlay_widgets_json = ?,
          scoring_weights_json = ?,
          pool_boost_multiplier = ?,
          marvel_rivals_api_key = ?,
          updated_at = ?
        WHERE id = 1
      `,
      )
      .run(
        next.defaultGame,
        next.hotkeyToggleOverlay,
        next.hotkeyToggleInteractive,
        next.overlayEnabled ? 1 : 0,
        next.overlayOpacity,
        JSON.stringify(next.overlayWidgets),
        JSON.stringify(next.scoringWeights),
        next.poolBoostMultiplier,
        next.marvelRivalsApiKey,
        next.updatedAt,
      );

    return next;
  }
}

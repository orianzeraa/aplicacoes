import type { GameId } from '../../shared/schemas/common.schema';
import type { PlayerScoutingProfile } from '../../shared/schemas/external-api.schema';
import type { MarvelRivalsApiService } from './marvel-rivals-api.service';
import type { OverFastService } from './overfast.service';

export class ScoutingService {
  constructor(
    private readonly overfast: OverFastService,
    private readonly marvelRivalsApi: MarvelRivalsApiService,
  ) {}

  getPlayerProfile(params: {
    game: GameId;
    playerKey: string;
    displayName: string;
  }): Promise<PlayerScoutingProfile> {
    if (params.game === 'overwatch') {
      return this.overfast.getPlayerProfile(params.playerKey, params.displayName);
    }
    return this.marvelRivalsApi.getPlayerProfile(params.playerKey, params.displayName);
  }
}

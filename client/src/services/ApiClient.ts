import type {
  AckChallengeOutcome,
  ActionInput,
  ActionsDto,
  ActiveSessionDto,
  AnswerQuizAttemptDto,
  ApiFailure,
  ApiSuccess,
  AuthTokensDto,
  ChallengeDto,
  ChallengeStatus,
  CreateChallengeDto,
  FinishSessionDto,
  GameEventDto,
  InventoryItemDto,
  LeaderboardEntry,
  LeaderboardWindow,
  LoginDto,
  Page,
  PlayerProfileDto,
  QuizCategory,
  PowerUpDto,
  QuizAttemptDto,
  RegisterDto,
  RegisterResultDto,
  RewardDto,
  ScoreDto,
  SessionDto,
  SocketTicketDto,
  SubmitScoreDto,
  TowerSnapshot,
  TowerSnapshotInput,
} from '@sanmar/shared';
import { API_VERSION } from '@sanmar/shared';

/**
 * The contract D3/D5 code against. The HTTP implementation below is the
 * production adapter; D3 can swap in a MockApiClient with the same surface.
 */
export interface ApiClient {
  register(input: RegisterDto): Promise<ApiSuccess<RegisterResultDto>>;
  login(input: LoginDto): Promise<ApiSuccess<AuthTokensDto>>;
  refresh(): Promise<ApiSuccess<AuthTokensDto>>;
  logout(): Promise<ApiSuccess<{ loggedOut: boolean }>>;

  getProfile(): Promise<ApiSuccess<PlayerProfileDto>>;

  createSession(rulesetId: string, idempotencyKey?: string): Promise<ApiSuccess<SessionDto>>;
  getActiveSession(): Promise<ApiSuccess<ActiveSessionDto>>;
  finishSession(
    sessionId: string,
    lastActionSeq: number,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<FinishSessionDto>>;
  submitActions(
    sessionId: string,
    actions: ActionInput[],
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ActionsDto>>;
  putTowerSnapshot(
    sessionId: string,
    snapshot: TowerSnapshotInput,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<{ revision: number; updatedAt: string }>>;
  getPlayerTower(userId: string): Promise<ApiSuccess<{ snapshot: TowerSnapshot | null }>>;

  submitScore(
    input: SubmitScoreDto,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ScoreDto>>;
  getScore(scoreId: string): Promise<ApiSuccess<ScoreDto>>;
  listScores(params?: {
    sessionId?: string;
    cursor?: string;
    limit?: number;
  }): Promise<ApiSuccess<Page<ScoreDto>>>;

  getLeaderboard(params?: {
    window?: LeaderboardWindow;
    rulesetId?: string;
    cursor?: string;
    limit?: number;
  }): Promise<ApiSuccess<Page<LeaderboardEntry>>>;
  getMyLeaderboardEntry(params?: {
    window?: LeaderboardWindow;
    rulesetId?: string;
  }): Promise<ApiSuccess<{ entry: LeaderboardEntry | null }>>;

  /* ---------------- Quiz (D5) ---------------- */
  startQuizAttempt(
    body?: { category?: QuizCategory },
    idempotencyKey?: string,
  ): Promise<ApiSuccess<QuizAttemptDto>>;
  getQuizAttempt(attemptId: string): Promise<ApiSuccess<QuizAttemptDto>>;
  answerQuizAttempt(
    attemptId: string,
    optionIndex: 0 | 1 | 2 | 3,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<AnswerQuizAttemptDto>>;

  /* ---------------- Challenges (D5) ---------------- */
  listChallengeInbox(params?: {
    status?: ChallengeStatus;
    cursor?: string;
    limit?: number;
  }): Promise<ApiSuccess<Page<ChallengeDto>>>;
  getChallenge(challengeId: string): Promise<ApiSuccess<ChallengeDto>>;
  createChallenge(
    input: CreateChallengeDto,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ChallengeDto>>;
  /** Acknowledging twice with the same outcome replays the stored answer. */
  ackChallenge(
    challengeId: string,
    outcome: AckChallengeOutcome,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ChallengeDto>>;

  /* ---------------- Power-ups (D5) ---------------- */
  listPowerUps(): Promise<ApiSuccess<{ items: PowerUpDto[] }>>;
  getPowerUp(powerUpId: string): Promise<ApiSuccess<PowerUpDto>>;
  getPowerUpInventory(): Promise<ApiSuccess<PowerUpInventoryDto>>;
  activatePowerUp(
    powerUpId: string,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<PowerUpActivationDto>>;

  /* ---------------- Events and rewards (D5) ---------------- */
  listEvents(): Promise<ApiSuccess<{ items: GameEventViewDto[] }>>;
  getEvent(eventId: string): Promise<ApiSuccess<GameEventViewDto>>;
  listRewards(): Promise<ApiSuccess<{ items: RewardDto[] }>>;
  /** Claiming twice returns the same answer, never a second reward. */
  claimReward(
    rewardId: string,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<RewardClaimDto>>;

  /* ---------------- Realtime (D5) ---------------- */
  /** Single-use ticket for the first WebSocket message; expires in 30 seconds. */
  createSocketTicket(): Promise<ApiSuccess<SocketTicketDto>>;
}

/** `GET /api/powerups/me/inventory`: server shape, not part of the shared contract yet. */
export type PowerUpInventoryDto = {
  items: InventoryItemDto[];
  active: {
    activationId: string;
    powerUpId: string;
    kind: PowerUpDto['kind'];
    startedAt: string;
    expiresAt: string;
  } | null;
};

/** A public event plus its state, which is computed on the server at read time. */
export type GameEventViewDto = GameEventDto & { state: 'upcoming' | 'active' | 'ended' };

/** `POST /api/powerups/:id/activate`: server shape, not part of the shared contract yet. */
export type PowerUpActivationDto = {
  activationId: string;
  powerUp: PowerUpDto;
  startedAt: string;
  expiresAt: string;
  inventory: InventoryItemDto;
};

/** `POST /api/rewards/:id/claim`: idempotent, so a replay returns the same claim. */
export type RewardClaimDto = {
  reward: RewardDto;
  powerUp: { kind: PowerUpDto['kind']; amount: number } | null;
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: unknown;

  constructor(status: number, failure: ApiFailure | null, fallbackMessage: string) {
    super(failure?.error?.message ?? fallbackMessage);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = failure?.error?.code ?? 'NETWORK_ERROR';
    this.requestId = failure?.meta?.requestId ?? null;
    this.details = failure?.error?.details;
  }
}

export type HttpApiClientOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  getAccessToken?: () => string | null;
  onTokens?: (tokens: AuthTokensDto | null) => void;
};

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export class HttpApiClient implements ApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly getAccessToken: () => string | null;
  private readonly onTokens: (tokens: AuthTokensDto | null) => void;

  constructor(options: HttpApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.getAccessToken = options.getAccessToken ?? (() => null);
    this.onTokens = options.onTokens ?? (() => undefined);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    options: {
      body?: unknown;
      idempotencyKey?: string;
      auth?: boolean;
    } = {},
  ): Promise<ApiSuccess<T>> {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'x-api-version': String(API_VERSION),
    };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey;
    if (options.auth !== false) {
      const token = this.getAccessToken();
      if (token) headers.authorization = `Bearer ${token}`;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        credentials: 'include',
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      });
    } catch (error) {
      throw new ApiClientError(0, null, error instanceof Error ? error.message : 'Network error');
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      throw new ApiClientError(
        response.status,
        payload as ApiFailure | null,
        `Request failed with status ${response.status}`,
      );
    }
    return payload as ApiSuccess<T>;
  }

  register(input: RegisterDto): Promise<ApiSuccess<RegisterResultDto>> {
    return this.request('POST', '/api/auth/register', { body: input, auth: false });
  }

  async login(input: LoginDto): Promise<ApiSuccess<AuthTokensDto>> {
    const result = await this.request<AuthTokensDto>('POST', '/api/auth/login', {
      body: input,
      auth: false,
    });
    this.onTokens(result.data);
    return result;
  }

  async refresh(): Promise<ApiSuccess<AuthTokensDto>> {
    const result = await this.request<AuthTokensDto>('POST', '/api/auth/refresh', {
      auth: false,
    });
    this.onTokens(result.data);
    return result;
  }

  async logout(): Promise<ApiSuccess<{ loggedOut: boolean }>> {
    const result = await this.request<{ loggedOut: boolean }>('POST', '/api/auth/logout', {
      auth: false,
    });
    this.onTokens(null);
    return result;
  }

  getProfile(): Promise<ApiSuccess<PlayerProfileDto>> {
    return this.request('GET', '/api/player/profile');
  }

  createSession(rulesetId: string, idempotencyKey?: string): Promise<ApiSuccess<SessionDto>> {
    return this.request('POST', '/api/game/sessions', {
      body: { rulesetId },
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  getActiveSession(): Promise<ApiSuccess<ActiveSessionDto>> {
    return this.request('GET', '/api/game/sessions/active');
  }

  finishSession(
    sessionId: string,
    lastActionSeq: number,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<FinishSessionDto>> {
    return this.request('POST', `/api/game/sessions/${encodeURIComponent(sessionId)}/finish`, {
      body: { lastActionSeq },
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  submitActions(
    sessionId: string,
    actions: ActionInput[],
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ActionsDto>> {
    return this.request('POST', `/api/game/sessions/${encodeURIComponent(sessionId)}/actions`, {
      body: { actions },
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  putTowerSnapshot(
    sessionId: string,
    snapshot: TowerSnapshotInput,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<{ revision: number; updatedAt: string }>> {
    return this.request('PUT', `/api/game/sessions/${encodeURIComponent(sessionId)}/tower`, {
      body: snapshot,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  getPlayerTower(userId: string): Promise<ApiSuccess<{ snapshot: TowerSnapshot | null }>> {
    return this.request('GET', `/api/player/${encodeURIComponent(userId)}/tower`);
  }

  submitScore(
    input: SubmitScoreDto,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ScoreDto>> {
    return this.request('POST', '/api/scores', {
      body: input,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  getScore(scoreId: string): Promise<ApiSuccess<ScoreDto>> {
    return this.request('GET', `/api/scores/${encodeURIComponent(scoreId)}`);
  }

  listScores(params: {
    sessionId?: string;
    cursor?: string;
    limit?: number;
  } = {}): Promise<ApiSuccess<Page<ScoreDto>>> {
    return this.request(
      'GET',
      `/api/scores${buildQuery({
        sessionId: params.sessionId,
        cursor: params.cursor,
        limit: params.limit,
      })}`,
    );
  }

  getLeaderboard(
    params: {
      window?: LeaderboardWindow;
      rulesetId?: string;
      cursor?: string;
      limit?: number;
    } = {},
  ): Promise<ApiSuccess<Page<LeaderboardEntry>>> {
    return this.request(
      'GET',
      `/api/leaderboard/global${buildQuery({
        window: params.window,
        rulesetId: params.rulesetId,
        cursor: params.cursor,
        limit: params.limit,
      })}`,
    );
  }

  getMyLeaderboardEntry(
    params: {
      window?: LeaderboardWindow;
      rulesetId?: string;
    } = {},
  ): Promise<ApiSuccess<{ entry: LeaderboardEntry | null }>> {
    return this.request(
      'GET',
      `/api/leaderboard/me${buildQuery({
        window: params.window,
        rulesetId: params.rulesetId,
      })}`,
    );
  }
  /* ---------------- Quiz (D5) ---------------- */
  startQuizAttempt(
    body: { category?: QuizCategory } = {},
    idempotencyKey?: string,
  ): Promise<ApiSuccess<QuizAttemptDto>> {
    return this.request('POST', '/api/quiz/attempts', {
      body,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  getQuizAttempt(attemptId: string): Promise<ApiSuccess<QuizAttemptDto>> {
    return this.request('GET', `/api/quiz/attempts/${encodeURIComponent(attemptId)}`);
  }

  answerQuizAttempt(
    attemptId: string,
    optionIndex: 0 | 1 | 2 | 3,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<AnswerQuizAttemptDto>> {
    return this.request('POST', `/api/quiz/attempts/${encodeURIComponent(attemptId)}/answer`, {
      body: { optionIndex },
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  /* ---------------- Challenges (D5) ---------------- */
  listChallengeInbox(params: {
    status?: ChallengeStatus;
    cursor?: string;
    limit?: number;
  } = {}): Promise<ApiSuccess<Page<ChallengeDto>>> {
    return this.request(
      'GET',
      `/api/challenges/inbox${buildQuery({
        status: params.status,
        cursor: params.cursor,
        limit: params.limit,
      })}`,
    );
  }

  getChallenge(challengeId: string): Promise<ApiSuccess<ChallengeDto>> {
    return this.request('GET', `/api/challenges/${encodeURIComponent(challengeId)}`);
  }

  createChallenge(
    input: CreateChallengeDto,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ChallengeDto>> {
    return this.request('POST', '/api/challenges', {
      body: input,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  ackChallenge(
    challengeId: string,
    outcome: AckChallengeOutcome,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<ChallengeDto>> {
    return this.request('POST', `/api/challenges/${encodeURIComponent(challengeId)}/ack`, {
      body: { outcome },
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  /* ---------------- Power-ups (D5) ---------------- */
  listPowerUps(): Promise<ApiSuccess<{ items: PowerUpDto[] }>> {
    return this.request('GET', '/api/powerups');
  }

  getPowerUp(powerUpId: string): Promise<ApiSuccess<PowerUpDto>> {
    return this.request('GET', `/api/powerups/${encodeURIComponent(powerUpId)}`);
  }

  getPowerUpInventory(): Promise<ApiSuccess<PowerUpInventoryDto>> {
    return this.request('GET', '/api/powerups/me/inventory');
  }

  activatePowerUp(
    powerUpId: string,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<PowerUpActivationDto>> {
    return this.request('POST', `/api/powerups/${encodeURIComponent(powerUpId)}/activate`, {
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  /* ---------------- Events and rewards (D5) ---------------- */
  listEvents(): Promise<ApiSuccess<{ items: GameEventViewDto[] }>> {
    return this.request('GET', '/api/events');
  }

  getEvent(eventId: string): Promise<ApiSuccess<GameEventViewDto>> {
    return this.request('GET', `/api/events/${encodeURIComponent(eventId)}`);
  }

  listRewards(): Promise<ApiSuccess<{ items: RewardDto[] }>> {
    return this.request('GET', '/api/rewards');
  }

  claimReward(
    rewardId: string,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<RewardClaimDto>> {
    return this.request('POST', `/api/rewards/${encodeURIComponent(rewardId)}/claim`, {
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  }

  /* ---------------- Realtime (D5) ---------------- */
  createSocketTicket(): Promise<ApiSuccess<SocketTicketDto>> {
    return this.request('POST', '/api/realtime/ticket');
  }
}

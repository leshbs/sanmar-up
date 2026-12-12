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
  ContinueQuizDto,
  ContinueQuizReceipt,
  CreateChallengeDto,
  FinishSessionDto,
  GameEventView,
  InventoryItemDto,
  LeaderboardEntry,
  LeaderboardWindow,
  LoginDto,
  Page,
  PlayerProfileDto,
  PowerUpActivationDto,
  PowerUpDto,
  PowerUpInventoryDto,
  QuizAttemptDto,
  QuizCategory,
  QuizOptionIndex,
  RegisterDto,
  RegisterResultDto,
  RewardClaimDto,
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
  startContinueQuiz(sessionId: string, idempotencyKey: string): Promise<ApiSuccess<ContinueQuizDto>>;
  getContinueQuiz(sessionId: string, attemptId: string): Promise<ApiSuccess<ContinueQuizDto>>;
  answerContinueQuiz(sessionId: string, attemptId: string, questionIndex: number, optionIndex: QuizOptionIndex, idempotencyKey: string): Promise<ApiSuccess<ContinueQuizDto>>;
  consumeContinueQuiz(sessionId: string, attemptId: string, idempotencyKey: string): Promise<ApiSuccess<ContinueQuizReceipt>>;
  startQuizAttempt(category?: QuizCategory, idempotencyKey?: string): Promise<ApiSuccess<QuizAttemptDto>>;
  getQuizAttempt(id: string): Promise<ApiSuccess<QuizAttemptDto>>;
  answerQuizAttempt(id: string, optionIndex: QuizOptionIndex, idempotencyKey?: string): Promise<ApiSuccess<AnswerQuizAttemptDto>>;
  createChallenge(input: CreateChallengeDto, idempotencyKey?: string): Promise<ApiSuccess<ChallengeDto>>;
  getChallengeInbox(params?: { status?: ChallengeStatus; cursor?: string; limit?: number }): Promise<ApiSuccess<Page<ChallengeDto>>>;
  getChallenge(id: string): Promise<ApiSuccess<ChallengeDto>>;
  acknowledgeChallenge(id: string, outcome: AckChallengeOutcome, idempotencyKey?: string): Promise<ApiSuccess<ChallengeDto>>;
  createSocketTicket(): Promise<ApiSuccess<SocketTicketDto>>;
  listPowerUps(): Promise<ApiSuccess<{ items: PowerUpDto[] }>>;
  getPowerUp(id: string): Promise<ApiSuccess<PowerUpDto>>;
  getPowerUpInventory(): Promise<ApiSuccess<PowerUpInventoryDto>>;
  activatePowerUp(id: string, idempotencyKey?: string): Promise<ApiSuccess<PowerUpActivationDto>>;
  listEvents(): Promise<ApiSuccess<{ items: GameEventView[] }>>;
  getEvent(id: string): Promise<ApiSuccess<GameEventView>>;
  listRewards(): Promise<ApiSuccess<{ items: RewardDto[] }>>;
  claimReward(id: string, idempotencyKey?: string): Promise<ApiSuccess<RewardClaimDto>>;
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

  /** Claiming twice returns the same answer, never a second reward. */
  claimReward(
    rewardId: string,
    idempotencyKey?: string,
  ): Promise<ApiSuccess<RewardClaimDto>>;
  register(input: RegisterDto): Promise<ApiSuccess<RegisterResultDto>>;
}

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

  startContinueQuiz(sessionId: string, idempotencyKey: string): Promise<ApiSuccess<ContinueQuizDto>> {
    return this.request('POST', `/api/game/sessions/${encodeURIComponent(sessionId)}/continue-quiz`, {
      body: {}, idempotencyKey,
    });
  }

  getContinueQuiz(sessionId: string, attemptId: string): Promise<ApiSuccess<ContinueQuizDto>> {
    return this.request('GET', `/api/game/sessions/${encodeURIComponent(sessionId)}/continue-quiz/${encodeURIComponent(attemptId)}`);
  }

  answerContinueQuiz(sessionId: string, attemptId: string, questionIndex: number, optionIndex: QuizOptionIndex, idempotencyKey: string): Promise<ApiSuccess<ContinueQuizDto>> {
    return this.request('POST', `/api/game/sessions/${encodeURIComponent(sessionId)}/continue-quiz/${encodeURIComponent(attemptId)}/answer`, {
      body: { questionIndex, optionIndex }, idempotencyKey,
    });
  }

  consumeContinueQuiz(sessionId: string, attemptId: string, idempotencyKey: string): Promise<ApiSuccess<ContinueQuizReceipt>> {
    return this.request('POST', `/api/game/sessions/${encodeURIComponent(sessionId)}/continue-quiz/${encodeURIComponent(attemptId)}/consume`, { body: {}, idempotencyKey });
  }

  startQuizAttempt(category?: QuizCategory, idempotencyKey?: string): Promise<ApiSuccess<QuizAttemptDto>> {
    return this.request('POST', '/api/quiz/attempts', { body: category ? { category } : {}, idempotencyKey });
  }
  getQuizAttempt(id: string): Promise<ApiSuccess<QuizAttemptDto>> {
    return this.request('GET', `/api/quiz/attempts/${encodeURIComponent(id)}`);
  }
  answerQuizAttempt(id: string, optionIndex: QuizOptionIndex): Promise<ApiSuccess<AnswerQuizAttemptDto>> {
    return this.request('POST', `/api/quiz/attempts/${encodeURIComponent(id)}/answer`, { body: { optionIndex } });
  }
  createChallenge(input: CreateChallengeDto, idempotencyKey?: string): Promise<ApiSuccess<ChallengeDto>> {
    return this.request('POST', '/api/challenges', { body: input, idempotencyKey });
  }
  getChallengeInbox(params: { status?: ChallengeStatus; cursor?: string; limit?: number } = {}): Promise<ApiSuccess<Page<ChallengeDto>>> {
    return this.request('GET', `/api/challenges/inbox${buildQuery(params)}`);
  }
  getChallenge(id: string): Promise<ApiSuccess<ChallengeDto>> {
    return this.request('GET', `/api/challenges/${encodeURIComponent(id)}`);
  }
  acknowledgeChallenge(id: string, outcome: AckChallengeOutcome, idempotencyKey?: string): Promise<ApiSuccess<ChallengeDto>> {
    return this.request('POST', `/api/challenges/${encodeURIComponent(id)}/ack`, { body: { outcome }, idempotencyKey });
  }
  createSocketTicket(): Promise<ApiSuccess<SocketTicketDto>> {
    return this.request('POST', '/api/realtime/ticket');
  }

  /* ---------------- Power-ups (D5) ---------------- */
  /** `auth: false`: the catalog is public, so it also renders before login. */
  listPowerUps(): Promise<ApiSuccess<{ items: PowerUpDto[] }>> {
    return this.request('GET', '/api/powerups', { auth: false });
  }
  getPowerUp(id: string): Promise<ApiSuccess<PowerUpDto>> {
    return this.request('GET', `/api/powerups/${encodeURIComponent(id)}`, { auth: false });
  }
  getPowerUpInventory(): Promise<ApiSuccess<PowerUpInventoryDto>> {
    return this.request('GET', '/api/powerups/me/inventory');
  }
  /** 409 while a power-up is still running or cooling down, 429 when the daily quota is spent. */
  activatePowerUp(id: string, idempotencyKey?: string): Promise<ApiSuccess<PowerUpActivationDto>> {
    return this.request('POST', `/api/powerups/${encodeURIComponent(id)}/activate`, { idempotencyKey });
  }

  /* ---------------- Events and rewards (D5) ---------------- */
  listEvents(): Promise<ApiSuccess<{ items: GameEventView[] }>> {
    return this.request('GET', '/api/events', { auth: false });
  }
  getEvent(id: string): Promise<ApiSuccess<GameEventView>> {
    return this.request('GET', `/api/events/${encodeURIComponent(id)}`, { auth: false });
  }
  listRewards(): Promise<ApiSuccess<{ items: RewardDto[] }>> {
    return this.request('GET', '/api/rewards');
  }
  /** Idempotent: replaying a claim returns the same reward, never a second one. */
  claimReward(id: string, idempotencyKey?: string): Promise<ApiSuccess<RewardClaimDto>> {
    return this.request('POST', `/api/rewards/${encodeURIComponent(id)}/claim`, { idempotencyKey });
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
}

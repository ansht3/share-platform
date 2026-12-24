import type {
  ApproveClaimInput,
  AuthTokensResponse,
  ChatMessageDto,
  ClaimDto,
  CreateClaimInput,
  CreateListingInput,
  FeedQuery,
  FeedResponse,
  ModerationResult,
  PresignUploadResponse,
  PublicListing,
  PublicUser,
} from '@pass-it-on/shared';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  deviceFingerprint: string;
}

export class ApiClient {
  private tokens: SessionTokens | null = null;

  constructor(private readonly baseUrl: string = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000') {}

  public setSession(tokens: SessionTokens | null): void {
    this.tokens = tokens;
  }

  public getWebSocketUrl(claimId: string): string {
    const wsBase = this.baseUrl.replace(/^http/, 'ws');
    const tokenParam = this.tokens ? `?token=${encodeURIComponent(this.tokens.accessToken)}` : '';
    return `${wsBase}/v1/ws/chat/${claimId}${tokenParam}`;
  }

  private async request<T>(
    path: string,
    init: RequestInit & { idempotencyKey?: string } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (this.tokens?.accessToken) {
      headers.Authorization = `Bearer ${this.tokens.accessToken}`;
    }
    if (init.idempotencyKey) {
      headers['Idempotency-Key'] = init.idempotencyKey;
    }

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`API ${res.status}: ${errBody}`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  public requestOtp(phone: string) {
    return this.request<{ sent: boolean; expiresInSeconds: number }>('/v1/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  }

  public async verifyOtp(payload: {
    phone: string;
    code: string;
    displayName?: string;
    deviceFingerprint: string;
  }): Promise<AuthTokensResponse> {
    const data = await this.request<AuthTokensResponse>('/v1/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.setSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      deviceFingerprint: payload.deviceFingerprint,
    });
    return data;
  }

  public getMe() {
    return this.request<{ user: PublicUser }>('/v1/me');
  }

  public getFeed(query: Partial<FeedQuery> & { lat: number; lng: number }) {
    const params = new URLSearchParams({
      lat: String(query.lat),
      lng: String(query.lng),
      radiusMeters: String(query.radiusMeters ?? 5000),
      limit: String(query.limit ?? 20),
    });
    if (query.category) params.set('category', query.category);
    if (query.cursor) params.set('cursor', query.cursor);
    return this.request<FeedResponse>(`/v1/listings/feed?${params.toString()}`);
  }

  public getListing(id: string) {
    return this.request<{ listing: PublicListing }>(`/v1/listings/${id}`);
  }

  public createListing(input: CreateListingInput) {
    return this.request<{ listing: PublicListing }>('/v1/listings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  public presignWebpUpload(contentLength: number) {
    return this.request<PresignUploadResponse>('/v1/media/presign', {
      method: 'POST',
      body: JSON.stringify({ contentType: 'image/webp', contentLength }),
    });
  }

  public moderateDraft(imageUrl: string, draftTitle?: string, draftDescription?: string) {
    return this.request<{ moderation: ModerationResult }>('/v1/moderation/analyze', {
      method: 'POST',
      body: JSON.stringify({ imageUrl, draftTitle, draftDescription }),
    });
  }

  public createClaim(listingId: string, input: CreateClaimInput, idempotencyKey: string) {
    return this.request<{ claim: ClaimDto }>(`/v1/listings/${listingId}/claims`, {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(input),
    });
  }

  public getMyClaims() {
    return this.request<{ incoming: ClaimDto[]; outgoing: ClaimDto[] }>('/v1/claims/mine');
  }

  public approveClaim(claimId: string, input: ApproveClaimInput, idempotencyKey: string) {
    return this.request<{ claim: ClaimDto }>(`/v1/claims/${claimId}/approve`, {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(input),
    });
  }

  public declineClaim(claimId: string) {
    return this.request<{ claim: ClaimDto }>(`/v1/claims/${claimId}/decline`, {
      method: 'POST',
    });
  }

  public completeClaim(claimId: string, idempotencyKey: string) {
    return this.request<{ claim: ClaimDto }>(`/v1/claims/${claimId}/complete`, {
      method: 'POST',
      idempotencyKey,
    });
  }

  public reportNoShow(claimId: string, idempotencyKey: string) {
    return this.request<{ claim: ClaimDto }>(`/v1/claims/${claimId}/no-show`, {
      method: 'POST',
      idempotencyKey,
    });
  }

  public getMessages(claimId: string) {
    return this.request<{ messages: ChatMessageDto[] }>(`/v1/claims/${claimId}/messages`);
  }

  public sendMessage(claimId: string, body: string) {
    return this.request<{ message: ChatMessageDto }>(`/v1/claims/${claimId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  }
}

export const apiClient = new ApiClient();

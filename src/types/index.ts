export type Role = 'super_admin' | 'support' | 'viewer';

export interface User {
  id: string;
  clerk_id: string;
  email: string;
  display_name: string;
  avatar_url?: string;
  tier_id: string;
  credit_balance_cents?: number;
  is_banned: boolean;
  ban_reason?: string;
  last_seen: string;
  created_at: string;
}

export interface CreditPack {
  id: string;
  name: string;
  name_ar: string;
  amount_cents: number;
  credits_cents: number;
  badge?: string;
  badge_ar?: string;
  description: string;
  description_ar: string;
}

export interface SubscriptionTier {
  id: string;
  name: string;
  display_name: string;
  description: string;
  price_cents: number;
  daily_message_limit: number;
  rpm_limit: number;
  daily_image_limit?: number;
  daily_video_limit?: number;
  features: string[];
  is_active: boolean;
  is_default: boolean;
}

export interface ApiKey {
  id: string;
  provider: string;
  account_id: string;
  key_label: string;
  encrypted_key: string;
  raw_key?: string;
  is_live?: boolean;
  key_hint: string;
  priority: number;
  status: 'active' | 'rate_limited' | 'expired' | 'failing' | 'disabled';
  consecutive_failures: number;
  last_used_at?: string;
  last_error?: string;
}

export interface ApiKeyChangeEvent {
  id: string;
  api_key_id: string;
  account_id: string;
  event_type: 'failover_triggered' | 'rate_limited' | 'recovered' | 'expired' | 'error';
  model_id: string;
  latency_ms: number;
  error_message: string;
  created_at: string;
}

export interface Model {
  id: string;
  provider_id: string;
  display_name: string;
  pricing_prompt: number;
  pricing_completion: number;
  is_free: boolean;
  is_enabled: boolean;
  is_default: boolean;
  fallback_rank: number;
  context_length: number;
  supports_vision?: boolean;
}

export interface VideoMessageData {
  video_url: string;
  remote_url?: string;
  temp_filename?: string;
  temp_path?: string;
  mime_type?: string;
  thumbnail?: string;
  prompt: string;
  duration: string;
  durationSec: number;
  fps?: string;
  resolution?: string;
  aspect_ratio: '9:16' | '16:9' | '1:1';
  model: string;
  provider?: string;
  status?: 'completed' | 'generating' | 'failed' | 'simulated_preview' | 'needs_credentials' | 'unavailable' | 'nsfw';
  notice?: string;
}

export interface ImageMessageData {
  image_url: string;
  remote_url?: string;
  temp_filename?: string;
  temp_path?: string;
  mime_type?: string;
  prompt?: string;
  aspect_ratio?: string;
  model?: string;
  provider?: string;
  caption?: string;
}

export interface ResearchSource {
  id: string;
  index: number;
  title: string;
  url: string;
  domain: string;
  source_type: 'encyclopedia' | 'academic' | 'web' | 'documentation';
  provider: string;
  snippet?: string;
  authors?: string;
  year?: number | string;
  trust_badge?: string;
}

export interface ResearchVideo {
  id: string;
  video_id?: string;
  title: string;
  url: string;
  embed_url?: string;
  thumbnail: string;
  channel: string;
  duration?: string;
  views?: string;
  platform: 'youtube' | 'web';
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model_used?: string;
  created_at: string;
  media_type?: 'video' | 'image' | 'text';
  video_data?: VideoMessageData;
  image_data?: ImageMessageData;
  sources?: ResearchSource[];
  research_videos?: ResearchVideo[];
  research_query?: string;
}

export interface Conversation {
  id: string;
  title: string;
  user_id: string;
  is_pinned?: boolean;
  updated_at: string;
  created_at: string;
}

export interface MessageReport {
  id: string;
  message_id?: string;
  conversation_id?: string;
  user_id: string;
  user_email?: string;
  message_snapshot: string;
  reason: 'harmful' | 'inaccurate' | 'offensive' | 'spam';
  details?: string;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  resolution_notes?: string;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  target_tier_id?: string | null;
  scheduled_at: string;
  is_sent: boolean;
  created_at: string;
}

export interface PromoCode {
  id: string;
  code: string;
  tier_id: string;
  tier_name?: string;
  credit_bonus_cents?: number;
  duration_days: number;
  max_redemptions: number;
  redemptions_count: number;
  expires_at?: string;
  is_active: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  admin_email: string;
  action: string;
  entity_table: string;
  entity_id?: string;
  before_state?: any;
  after_state?: any;
  created_at: string;
}

export interface FeatureFlag {
  key: string;
  is_enabled: boolean;
  description: string;
  updated_at: string;
}

export type PaymentMethodCategory =
  | 'card'
  | 'digital_wallet'
  | 'local_wallet'
  | 'bank_transfer'
  | 'crypto'
  | 'voucher';

export interface PaymentMethod {
  id: string;
  name: string;
  name_ar: string;
  category: PaymentMethodCategory;
  provider_label: string;
  logo_url?: string;
  qr_code_url?: string;
  is_enabled: boolean;
  is_default: boolean;
  fee_label?: string;
  processing_time: string;
  account_handle?: string;
  instructions: string;
  instructions_ar: string;
  requires_reference: boolean;
  supports_barcode?: boolean;
  sort_order: number;
}

export interface BarcodeScanData {
  raw_value: string;
  format: string;
  source: 'camera' | 'image_upload' | 'merchant_capture';
  scanned_at: string;
}

export interface PaymentTransaction {
  id: string;
  user_email: string;
  tier_id: string;
  tier_name: string;
  amount_cents: number;
  credits_added_cents?: number;
  transaction_type?: 'credit_topup' | 'usage_deduction';
  payment_method_id: string;
  payment_method_name: string;
  reference_code: string;
  barcode_data?: BarcodeScanData;
  status: 'completed' | 'pending_verification';
  created_at: string;
}


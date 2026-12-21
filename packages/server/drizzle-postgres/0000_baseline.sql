-- PostgreSQL baseline through SQLite migration 0035_roles_mentionable_owner_display.

CREATE TABLE "attachments" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "message_id" text COLLATE "C",
  "dm_message_id" text COLLATE "C",
  "uploader_id" text COLLATE "C",
  "filename" text COLLATE "C" NOT NULL,
  "original_name" text COLLATE "C" NOT NULL,
  "mimetype" text COLLATE "C" NOT NULL,
  "size" bigint NOT NULL,
  "thumbnail_filename" text COLLATE "C",
  "width" bigint,
  "height" bigint,
  "duration" double precision,
  "source_url" text COLLATE "C",
  "federation_status" text COLLATE "C",
  "federation_meta" text COLLATE "C",
  "created_at" bigint NOT NULL,
  "playable" bigint
);

CREATE TABLE "bans" (
  "space_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "reason" text COLLATE "C",
  "banned_by" text COLLATE "C",
  "created_at" bigint NOT NULL,
  PRIMARY KEY("space_id", "user_id")
);

CREATE TABLE "category_overrides" (
  "category_id" text COLLATE "C" NOT NULL,
  "target_type" text COLLATE "C" NOT NULL,
  "target_id" text COLLATE "C" NOT NULL,
  "allow" text COLLATE "C" DEFAULT '0' NOT NULL,
  "deny" text COLLATE "C" DEFAULT '0' NOT NULL,
  PRIMARY KEY("category_id", "target_type", "target_id")
);

CREATE TABLE "channel_categories" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "space_id" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "position" bigint DEFAULT 0,
  "created_at" bigint NOT NULL
);

CREATE TABLE "channel_overrides" (
  "channel_id" text COLLATE "C" NOT NULL,
  "target_type" text COLLATE "C" NOT NULL,
  "target_id" text COLLATE "C" NOT NULL,
  "allow" text COLLATE "C" DEFAULT '0' NOT NULL,
  "deny" text COLLATE "C" DEFAULT '0' NOT NULL,
  PRIMARY KEY("channel_id", "target_type", "target_id")
);

CREATE TABLE "channels" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "space_id" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "type" text COLLATE "C" NOT NULL,
  "topic" text COLLATE "C",
  "position" bigint DEFAULT 0,
  "category_id" text COLLATE "C",
  "created_at" bigint NOT NULL
);

CREATE TABLE "dm_channels" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "owner_id" text COLLATE "C",
  "federated_id" text COLLATE "C",
  "owner_home_user_id" text COLLATE "C",
  "owner_home_instance" text COLLATE "C",
  "deleted_at" bigint,
  "created_at" bigint NOT NULL,
  "name" text COLLATE "C",
  "icon" text COLLATE "C",
  "metadata_updated_at" bigint DEFAULT 0 NOT NULL);

CREATE TABLE "dm_members" (
  "dm_channel_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "closed" bigint DEFAULT 0,
  "closed_changed_at" bigint DEFAULT 0 NOT NULL,
  PRIMARY KEY("dm_channel_id", "user_id")
);

CREATE TABLE "dm_messages" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "dm_channel_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "reply_to_id" text COLLATE "C",
  "content" text COLLATE "C",
  "type" text COLLATE "C" DEFAULT 'user' NOT NULL,
  "edited_at" bigint,
  "source_instance" text COLLATE "C",
  "source_message_id" text COLLATE "C",
  "encryption_version" bigint DEFAULT 0,
  "created_at" bigint NOT NULL,
  "pinned_at" bigint,
  "pin_changed_at" bigint DEFAULT 0 NOT NULL
);

CREATE TABLE "dm_reactions" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "dm_message_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "emoji" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL
);

CREATE TABLE "embeds" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "message_id" text COLLATE "C",
  "dm_message_id" text COLLATE "C",
  "url" text COLLATE "C" NOT NULL,
  "embed_type" text COLLATE "C" NOT NULL,
  "provider" text COLLATE "C",
  "title" text COLLATE "C",
  "description" text COLLATE "C",
  "image" text COLLATE "C",
  "embed_url" text COLLATE "C",
  "width" bigint,
  "height" bigint,
  "color" text COLLATE "C",
  "created_at" bigint NOT NULL
);

CREATE TABLE "federation_applied_events" (
  "source_origin" text COLLATE "C" NOT NULL,
  "event_key" text COLLATE "C" NOT NULL,
  "applied_at" bigint NOT NULL,
  PRIMARY KEY("source_origin", "event_key")
);

CREATE TABLE "federation_attach_proofs" (
  "token" text COLLATE "C" PRIMARY KEY NOT NULL,
  "home_user_id" text COLLATE "C" NOT NULL,
  "target_domain" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  "expires_at" bigint NOT NULL,
  "used_at" bigint
);

CREATE TABLE "federation_file_queue" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "peer_origin" text COLLATE "C" NOT NULL,
  "dm_message_id" text COLLATE "C" NOT NULL,
  "source_url" text COLLATE "C" NOT NULL,
  "target_filename" text COLLATE "C",
  "original_name" text COLLATE "C" NOT NULL,
  "mimetype" text COLLATE "C" NOT NULL,
  "size" bigint NOT NULL,
  "status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
  "rejection_reason" text COLLATE "C",
  "attempts" bigint DEFAULT 0,
  "next_retry_at" bigint NOT NULL,
  "expires_at" bigint NOT NULL,
  "created_at" bigint NOT NULL
);

CREATE TABLE "federation_mutation_log" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "entity_id" text COLLATE "C" NOT NULL,
  "context_id" text COLLATE "C" NOT NULL,
  "context_type" text COLLATE "C" DEFAULT 'dm' NOT NULL,
  "mutation_type" text COLLATE "C" NOT NULL,
  "mutated_at" bigint NOT NULL,
  "payload" text COLLATE "C"
);

CREATE TABLE "federation_outbox" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "peer_id" text COLLATE "C" NOT NULL,
  "context_id" text COLLATE "C" NOT NULL,
  "entity_id" text COLLATE "C" NOT NULL,
  "queue_key" text COLLATE "C",
  "context_type" text COLLATE "C" DEFAULT 'dm' NOT NULL,
  "event_type" text COLLATE "C" NOT NULL,
  "payload" text COLLATE "C" NOT NULL,
  "encryption_version" bigint DEFAULT 0,
  "attempts" bigint DEFAULT 0,
  "next_retry_at" bigint NOT NULL,
  "expires_at" bigint NOT NULL,
  "created_at" bigint NOT NULL,
  "offered_at" bigint
);

CREATE TABLE "federation_peers" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "origin" text COLLATE "C" NOT NULL,
  "instance_name" text COLLATE "C",
  "hmac_secret" text COLLATE "C" NOT NULL,
  "status" text COLLATE "C" DEFAULT 'active' NOT NULL,
  "last_seen_at" bigint,
  "last_failure_at" bigint,
  "consecutive_failures" bigint DEFAULT 0 NOT NULL,
  "consecutive_auth_failures" bigint DEFAULT 0 NOT NULL,
  "last_synced_at" bigint DEFAULT 0,
  "remote_max_upload_size" bigint,
  "nonce_supported" bigint DEFAULT 0 NOT NULL,
  "pending_hmac_secret" text COLLATE "C",
  "secret_rotation_at" bigint,
  "secret_rotated_at" bigint,
  "auto_rotate_interval_days" bigint DEFAULT 90 NOT NULL,
  "created_at" bigint NOT NULL,
  "approval_token" text COLLATE "C",
  "last_probe_at" bigint,
  "probe_attempts" bigint DEFAULT 0 NOT NULL,
  "peer_instance_id" text COLLATE "C",
  "observed_peer_instance_id" text COLLATE "C",
  "status_reason" text COLLATE "C",
  "initiated_by" text COLLATE "C" DEFAULT 'auto' NOT NULL);

CREATE TABLE "federation_reset_events" (
  "origin" text COLLATE "C" PRIMARY KEY NOT NULL,
  "dead_epoch" text COLLATE "C" NOT NULL,
  "new_epoch" text COLLATE "C",
  "detected_at" bigint NOT NULL,
  "resolved_at" bigint,
  "stub_count" bigint DEFAULT 0 NOT NULL,
  "orphaned_account_count" bigint DEFAULT 0 NOT NULL,
  "acknowledged_at" bigint);

CREATE TABLE "federation_subject_clocks" (
  "subject_key" text COLLATE "C" PRIMARY KEY NOT NULL,
  "changed_at" bigint NOT NULL,
  "recorded_at" bigint NOT NULL
);

CREATE TABLE "federation_sync_cursors" (
  "peer_id" text COLLATE "C" NOT NULL,
  "context_type" text COLLATE "C" NOT NULL,
  "cursor_ts" bigint DEFAULT 0 NOT NULL,
  "cursor_id" text COLLATE "C",
  "peer_epoch" text COLLATE "C",
  "last_pulled_at" bigint,
  PRIMARY KEY("peer_id", "context_type")
);

CREATE TABLE "federation_sync_retry" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "peer_id" text COLLATE "C" NOT NULL,
  "context_type" text COLLATE "C" NOT NULL,
  "subject_key" text COLLATE "C" NOT NULL,
  "event_type" text COLLATE "C" NOT NULL,
  "message_id" text COLLATE "C" NOT NULL,
  "event_ts" bigint NOT NULL,
  "event_hash" text COLLATE "C" NOT NULL,
  "event_json" text COLLATE "C" NOT NULL,
  "last_reason" text COLLATE "C" NOT NULL,
  "attempts" bigint DEFAULT 1 NOT NULL,
  "first_failed_at" bigint NOT NULL,
  "next_retry_at" bigint NOT NULL
);

CREATE TABLE "friend_requests" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "from_id" text COLLATE "C" NOT NULL,
  "to_id" text COLLATE "C" NOT NULL,
  "status" text COLLATE "C" DEFAULT 'pending',
  "created_at" bigint NOT NULL,
  "relay_message_id" text COLLATE "C"
);

CREATE TABLE "friends" (
  "user_id" text COLLATE "C" NOT NULL,
  "friend_id" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  PRIMARY KEY("user_id", "friend_id")
);

CREATE TABLE "instance_settings" (
  "id" bigint PRIMARY KEY DEFAULT 1 NOT NULL,
  "instance_name" text COLLATE "C" DEFAULT 'Backspace',
  "worker_id" bigint,
  "discovery_enabled" bigint DEFAULT 1 NOT NULL,
  "max_bitrate_kbps" bigint DEFAULT 20000 NOT NULL,
  "min_bitrate_kbps" bigint DEFAULT 500 NOT NULL,
  "bitrate_step_kbps" bigint DEFAULT 500 NOT NULL,
  "allowed_resolutions" text COLLATE "C" DEFAULT '540,720,1080' NOT NULL,
  "allowed_framerates" text COLLATE "C" DEFAULT '30,45,60' NOT NULL,
  "max_resolution" bigint DEFAULT 1080 NOT NULL,
  "max_framerate" bigint DEFAULT 60 NOT NULL,
  "registration_open" bigint,
  "gif_api_key" text COLLATE "C",
  "bitrate_matrix_overrides" text COLLATE "C",
  "allow_custom_bitrate" bigint DEFAULT 1 NOT NULL,
  "max_upload_size_bytes" bigint,
  "federation_relay_enabled" bigint DEFAULT 1 NOT NULL,
  "federation_relay_ttl_days" bigint DEFAULT 30 NOT NULL,
  "default_auto_rotate_interval_days" bigint DEFAULT 90 NOT NULL,
  "auto_accept_peering" bigint DEFAULT 1 NOT NULL,
  "updated_at" bigint NOT NULL,
  "federated_registration_open" bigint DEFAULT 1 NOT NULL,
  "instance_id" text COLLATE "C",
  "telemetry_enabled" bigint,
  "telemetry_id" text COLLATE "C",
  "telemetry_last_day" text COLLATE "C",
  "telemetry_last_error" text COLLATE "C",
  "installed_at" bigint,
  "telemetry_declined_version" text COLLATE "C",
  "directory_enabled" bigint DEFAULT 0 NOT NULL,
  "directory_dirty" bigint DEFAULT 0 NOT NULL,
  "directory_last_ping_at" bigint,
  "directory_last_error" text COLLATE "C",
  "directory_browse_enabled" bigint DEFAULT 1 NOT NULL,
  "support_card_enabled" bigint DEFAULT 1 NOT NULL,
  "ledger_started_at" bigint,
  "push_vapid_public_key" text COLLATE "C",
  "push_vapid_private_key" text COLLATE "C");

CREATE TABLE "invite_links" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "token" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "created_by" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  "max_uses" bigint,
  "used_count" bigint DEFAULT 0 NOT NULL,
  "expires_at" bigint,
  "revoked_at" bigint
);

CREATE TABLE "invite_redemptions" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "invite_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C",
  "registrant_username" text COLLATE "C" NOT NULL,
  "redeemed_at" bigint NOT NULL
);

CREATE TABLE "join_requests" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "space_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "message" text COLLATE "C",
  "status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
  "decided_by" text COLLATE "C",
  "created_at" bigint NOT NULL,
  "decided_at" bigint
);

CREATE TABLE "member_roles" (
  "space_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "role_id" text COLLATE "C" NOT NULL,
  PRIMARY KEY("space_id", "user_id", "role_id")
);

CREATE TABLE "messages" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "channel_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C",
  "webhook" text COLLATE "C",
  "reply_to_id" text COLLATE "C",
  "content" text COLLATE "C",
  "type" text COLLATE "C" DEFAULT 'user' NOT NULL,
  "edited_at" bigint,
  "created_at" bigint NOT NULL,
  "pinned_at" bigint,
  CONSTRAINT "messages_author_check" CHECK (
    ("user_id" IS NOT NULL AND "webhook" IS NULL)
    OR
    ("user_id" IS NULL AND "webhook" IS NOT NULL AND "type" = 'user')
  )
);

CREATE TABLE "notification_settings" (
  "user_id" text COLLATE "C" NOT NULL,
  "space_id" text COLLATE "C" NOT NULL,
  "channel_id" text COLLATE "C",
  "level" text COLLATE "C",
  "muted" bigint DEFAULT 0 NOT NULL,
  "muted_until" bigint,
  "updated_at" bigint NOT NULL,
  "suppress_everyone" bigint DEFAULT 0 NOT NULL,
  "suppress_roles" bigint DEFAULT 0 NOT NULL
);

CREATE TABLE "peer_approval_notifications" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "kind" text COLLATE "C" NOT NULL,
  "peer_origin" text COLLATE "C" NOT NULL,
  "trigger_reason" text COLLATE "C" NOT NULL,
  "trigger_target" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  "read_at" bigint
);

CREATE TABLE "peer_approval_requests" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "origin" text COLLATE "C" NOT NULL,
  "direction" text COLLATE "C" DEFAULT 'inbound' NOT NULL,
  "instance_name" text COLLATE "C",
  "hmac_secret" text COLLATE "C",
  "requested_at" bigint NOT NULL,
  "expires_at" bigint NOT NULL,
  "approval_token" text COLLATE "C",
  CHECK (
    (direction = 'inbound' AND hmac_secret IS NOT NULL)
    OR (direction = 'outbound')
  )
);

CREATE TABLE "peer_approval_subscribers" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "request_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "trigger_reason" text COLLATE "C" NOT NULL,
  "trigger_target" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL
);

CREATE TABLE "personal_stickers" (
  "user_id" text COLLATE "C" NOT NULL,
  "sticker_id" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  PRIMARY KEY("user_id", "sticker_id")
);

CREATE TABLE "pin_read_states" (
  "user_id" text COLLATE "C" NOT NULL,
  "channel_id" text COLLATE "C" NOT NULL,
  "seen_at" bigint NOT NULL,
  PRIMARY KEY("user_id", "channel_id")
);

CREATE TABLE "push_subscriptions" (
  "endpoint" text COLLATE "C" PRIMARY KEY NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "p256dh" text COLLATE "C" NOT NULL,
  "auth" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  "last_used_at" bigint NOT NULL
);

CREATE TABLE "reactions" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "message_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "emoji" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL
);

CREATE TABLE "read_states" (
  "user_id" text COLLATE "C" NOT NULL,
  "channel_id" text COLLATE "C" NOT NULL,
  "last_read_message_id" text COLLATE "C" NOT NULL,
  "updated_at" bigint NOT NULL,
  PRIMARY KEY("user_id", "channel_id")
);

CREATE TABLE "roles" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "space_id" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "color" text COLLATE "C" DEFAULT '#b9bbbe',
  "position" bigint DEFAULT 0,
  "permissions" text COLLATE "C",
  "created_at" bigint NOT NULL,
  "mentionable" bigint DEFAULT 0 NOT NULL,
  "hoisted" bigint DEFAULT 1 NOT NULL
);

CREATE TABLE "space_folder_members" (
  "folder_id" text COLLATE "C" NOT NULL,
  "space_id" text COLLATE "C" NOT NULL,
  "position" bigint DEFAULT 0,
  PRIMARY KEY("folder_id", "space_id")
);

CREATE TABLE "space_folders" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C",
  "color" text COLLATE "C",
  "position" bigint DEFAULT 0,
  "created_at" bigint NOT NULL
);

CREATE TABLE "space_members" (
  "space_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "nickname" text COLLATE "C",
  "joined_at" bigint NOT NULL,
  PRIMARY KEY("space_id", "user_id")
);

CREATE TABLE "spaces" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "icon" text COLLATE "C",
  "banner" text COLLATE "C",
  "avatar_color" text COLLATE "C",
  "owner_id" text COLLATE "C" NOT NULL,
  "invite_code" text COLLATE "C",
  "visibility" text COLLATE "C" DEFAULT 'private',
  "description" text COLLATE "C",
  "created_at" bigint NOT NULL,
  "directory_listed" bigint DEFAULT 0 NOT NULL,
  "owner_title" text COLLATE "C",
  "owner_hoisted" bigint DEFAULT 1 NOT NULL,
  "owner_color" text COLLATE "C",
  "owner_color_override" bigint DEFAULT 0 NOT NULL,
  "owner_crown" bigint DEFAULT 0 NOT NULL,
  "owner_mentionable" bigint DEFAULT 0 NOT NULL
);

CREATE TABLE "sticker_assets" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "created_at" bigint NOT NULL
);

CREATE TABLE "user_dm_pins" (
  "user_id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "pins" text COLLATE "C" DEFAULT '[]' NOT NULL,
  "updated_at" bigint NOT NULL
);

CREATE TABLE "user_federation_credentials" (
  "user_id" text COLLATE "C" NOT NULL,
  "origin" text COLLATE "C" NOT NULL,
  "secret" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL,
  "provisioned_at" bigint,
  PRIMARY KEY("user_id", "origin")
);

CREATE TABLE "user_federation_registry" (
  "user_id" text COLLATE "C" NOT NULL,
  "origin" text COLLATE "C" NOT NULL,
  "label" text COLLATE "C" DEFAULT '' NOT NULL,
  "username" text COLLATE "C" DEFAULT '' NOT NULL,
  "remote_user_id" text COLLATE "C" DEFAULT '' NOT NULL,
  "status" text COLLATE "C" DEFAULT 'connected' NOT NULL,
  "added_at" bigint NOT NULL,
  "last_connected_at" bigint,
  "disconnected_at" bigint,
  "error_message" text COLLATE "C",
  PRIMARY KEY("user_id", "origin")
);

CREATE TABLE "user_space_layout" (
  "user_id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "layout" text COLLATE "C" DEFAULT '[]' NOT NULL,
  "updated_at" bigint NOT NULL
);

CREATE TABLE "users" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "username" text COLLATE "C" NOT NULL,
  "display_name" text COLLATE "C",
  "password_hash" text COLLATE "C" NOT NULL,
  "avatar" text COLLATE "C",
  "status" text COLLATE "C" DEFAULT 'offline',
  "custom_status" text COLLATE "C",
  "is_admin" bigint DEFAULT 0,
  "home_instance" text COLLATE "C",
  "home_user_id" text COLLATE "C",
  "replicated_instances" text COLLATE "C" DEFAULT '[]',
  "banner" text COLLATE "C",
  "accent_color" text COLLATE "C",
  "avatar_color" text COLLATE "C",
  "bio" text COLLATE "C",
  "is_deleted" bigint DEFAULT 0,
  "discoverable" bigint DEFAULT 1,
  "profile_updated_at" bigint,
  "password_changed_at" bigint,
  "show_activity" bigint DEFAULT 1 NOT NULL,
  "federation_registry_updated_at" bigint DEFAULT 0,
  "created_at" bigint NOT NULL,
  "federation_heal_pending" bigint DEFAULT 0,
  "federation_home_orphaned" bigint DEFAULT 0,
  "last_active_day" text COLLATE "C",
  "last_client" text COLLATE "C",
  "chosen_status" text COLLATE "C" DEFAULT 'online' NOT NULL,
  "detached_home_instance" text COLLATE "C",
  "detached_home_user_id" text COLLATE "C");

CREATE TABLE "voice_restrictions" (
  "space_id" text COLLATE "C" NOT NULL,
  "user_id" text COLLATE "C" NOT NULL,
  "restriction_type" text COLLATE "C" NOT NULL,
  "moderator_id" text COLLATE "C",
  "created_at" bigint NOT NULL,
  PRIMARY KEY("space_id", "user_id", "restriction_type")
);

CREATE TABLE "webhooks" (
  "id" text COLLATE "C" PRIMARY KEY NOT NULL,
  "channel_id" text COLLATE "C" NOT NULL,
  "issuer_id" text COLLATE "C" NOT NULL,
  "name" text COLLATE "C" NOT NULL,
  "avatar_url" text COLLATE "C",
  "token_seed" text COLLATE "C" NOT NULL,
  "created_at" bigint NOT NULL
);

CREATE UNIQUE INDEX "federation_peers_origin_unique" ON "federation_peers" ("origin");
CREATE INDEX "idx_applied_events_applied_at" ON "federation_applied_events" ("applied_at");
CREATE INDEX "idx_attachments_dm_message_id" ON "attachments" ("dm_message_id");
CREATE INDEX "idx_attachments_message_id" ON "attachments" ("message_id");
CREATE INDEX "idx_bans_space_id" ON "bans" ("space_id");
CREATE INDEX "idx_category_overrides_category_id" ON "category_overrides" ("category_id");
CREATE INDEX "idx_channel_categories_space_id" ON "channel_categories" ("space_id");
CREATE INDEX "idx_channel_overrides_channel_id" ON "channel_overrides" ("channel_id");
CREATE INDEX "idx_channels_space_id" ON "channels" ("space_id");
CREATE UNIQUE INDEX "idx_dm_federated" ON "dm_channels" ("federated_id") WHERE federated_id IS NOT NULL;
CREATE INDEX "idx_dm_members_user_id" ON "dm_members" ("user_id");
CREATE INDEX "idx_dm_messages_channel_pinned" ON "dm_messages" ("dm_channel_id","pinned_at") WHERE pinned_at IS NOT NULL;
CREATE INDEX "idx_dm_messages_channel_unread" ON "dm_messages" ("dm_channel_id",(CAST(id AS bigint)),"user_id");
CREATE INDEX "idx_dm_messages_dm_channel_id" ON "dm_messages" ("dm_channel_id");
CREATE UNIQUE INDEX "idx_dm_messages_source_unique" ON "dm_messages" ("source_instance","source_message_id") WHERE source_instance IS NOT NULL;
CREATE INDEX "idx_dm_messages_user_id" ON "dm_messages" ("user_id");
CREATE INDEX "idx_dm_reactions_dm_message_id" ON "dm_reactions" ("dm_message_id");
CREATE UNIQUE INDEX "idx_dm_reactions_message_user_emoji" ON "dm_reactions" ("dm_message_id","user_id","emoji");
CREATE INDEX "idx_embeds_dm_message_id" ON "embeds" ("dm_message_id");
CREATE INDEX "idx_embeds_message_id" ON "embeds" ("message_id");
CREATE INDEX "idx_friend_requests_from_id" ON "friend_requests" ("from_id");
CREATE INDEX "idx_friend_requests_relay_message_id" ON "friend_requests" ("relay_message_id");
CREATE INDEX "idx_friend_requests_to_id" ON "friend_requests" ("to_id");
CREATE INDEX "idx_friends_friend_id" ON "friends" ("friend_id");
CREATE INDEX "idx_friends_user_id" ON "friends" ("user_id");
CREATE INDEX "idx_invite_links_created_at" ON "invite_links" ("created_at");
CREATE INDEX "idx_invite_redemptions_invite_id" ON "invite_redemptions" ("invite_id");
CREATE INDEX "idx_invite_redemptions_user_id" ON "invite_redemptions" ("user_id");
CREATE INDEX "idx_join_requests_space_id_status" ON "join_requests" ("space_id","status");
CREATE INDEX "idx_member_roles_user_id_space_id" ON "member_roles" ("user_id","space_id");
CREATE INDEX "idx_messages_channel_id" ON "messages" ("channel_id");
CREATE INDEX "idx_messages_channel_pinned" ON "messages" ("channel_id","pinned_at") WHERE pinned_at IS NOT NULL;
CREATE INDEX "idx_messages_channel_unread" ON "messages" ("channel_id",(CAST("id" AS bigint)),"user_id","type");
CREATE INDEX "idx_messages_user_id" ON "messages" ("user_id");
CREATE INDEX "idx_mutation_log_time" ON "federation_mutation_log" ("mutated_at");
CREATE UNIQUE INDEX "idx_notification_settings_channel_row" ON "notification_settings" ("user_id","channel_id") WHERE "notification_settings"."channel_id" IS NOT NULL;
CREATE UNIQUE INDEX "idx_notification_settings_space_row" ON "notification_settings" ("user_id","space_id") WHERE "notification_settings"."channel_id" IS NULL;
CREATE INDEX "idx_outbox_queue" ON "federation_outbox" ("peer_id","queue_key","created_at");
CREATE INDEX "idx_outbox_retry" ON "federation_outbox" ("next_retry_at");
CREATE INDEX "idx_peer_approval_notifications_user_id" ON "peer_approval_notifications" ("user_id");
CREATE INDEX "idx_peer_approval_subscribers_user_id" ON "peer_approval_subscribers" ("user_id");
CREATE INDEX "idx_push_subscriptions_user_id" ON "push_subscriptions" ("user_id");
CREATE INDEX "idx_reactions_message_id" ON "reactions" ("message_id");
CREATE UNIQUE INDEX "idx_reactions_message_user_emoji" ON "reactions" ("message_id","user_id","emoji");
CREATE INDEX "idx_read_states_user_id" ON "read_states" ("user_id");
CREATE INDEX "idx_roles_space_id" ON "roles" ("space_id");
CREATE INDEX "idx_space_members_user_id" ON "space_members" ("user_id");
CREATE INDEX "idx_subject_clocks_recorded_at" ON "federation_subject_clocks" ("recorded_at");
CREATE UNIQUE INDEX "idx_sync_retry_event" ON "federation_sync_retry" ("peer_id","event_hash");
CREATE INDEX "idx_sync_retry_order" ON "federation_sync_retry" ("peer_id","event_ts");
CREATE INDEX "idx_sync_retry_subject" ON "federation_sync_retry" ("peer_id","subject_key");
CREATE INDEX "idx_users_detached_home_user_id" ON "users" ("detached_home_user_id");
CREATE INDEX "idx_users_home_user_id" ON "users" ("home_user_id");
CREATE INDEX "idx_voice_restrictions_space_id" ON "voice_restrictions" ("space_id");
CREATE INDEX "idx_webhooks_channel_id" ON "webhooks" ("channel_id");
CREATE UNIQUE INDEX "invite_links_token_unique" ON "invite_links" ("token");
CREATE UNIQUE INDEX "peer_approval_requests_origin_direction_unique" ON "peer_approval_requests" ("origin","direction");
CREATE UNIQUE INDEX "peer_approval_subscribers_request_id_user_id_trigger_reason_trigger_target_unique" ON "peer_approval_subscribers" ("request_id","user_id","trigger_reason","trigger_target");
CREATE UNIQUE INDEX "spaces_invite_code_unique" ON "spaces" ("invite_code");
CREATE UNIQUE INDEX "users_username_unique" ON "users" ("username");

ALTER TABLE "attachments" ADD FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "attachments" ADD FOREIGN KEY ("dm_message_id") REFERENCES "dm_messages"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "bans" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "bans" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "bans" ADD FOREIGN KEY ("banned_by") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "category_overrides" ADD FOREIGN KEY ("category_id") REFERENCES "channel_categories"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "channel_categories" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "channel_overrides" ADD FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "channels" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "dm_members" ADD FOREIGN KEY ("dm_channel_id") REFERENCES "dm_channels"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "dm_members" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "dm_messages" ADD FOREIGN KEY ("dm_channel_id") REFERENCES "dm_channels"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "dm_messages" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "dm_messages" ADD FOREIGN KEY ("reply_to_id") REFERENCES "dm_messages"("id") ON UPDATE no action ON DELETE set null;
ALTER TABLE "dm_reactions" ADD FOREIGN KEY ("dm_message_id") REFERENCES "dm_messages"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "dm_reactions" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "embeds" ADD FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "embeds" ADD FOREIGN KEY ("dm_message_id") REFERENCES "dm_messages"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "federation_outbox" ADD FOREIGN KEY ("peer_id") REFERENCES "federation_peers"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "federation_sync_cursors" ADD FOREIGN KEY ("peer_id") REFERENCES "federation_peers"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "federation_sync_retry" ADD FOREIGN KEY ("peer_id") REFERENCES "federation_peers"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "friend_requests" ADD FOREIGN KEY ("from_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "friend_requests" ADD FOREIGN KEY ("to_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "friends" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "friends" ADD FOREIGN KEY ("friend_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "invite_links" ADD FOREIGN KEY ("created_by") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "invite_redemptions" ADD FOREIGN KEY ("invite_id") REFERENCES "invite_links"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "invite_redemptions" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE set null;
ALTER TABLE "join_requests" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "join_requests" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "join_requests" ADD FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "member_roles" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "member_roles" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "member_roles" ADD FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "messages" ADD FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "messages" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "messages" ADD FOREIGN KEY ("reply_to_id") REFERENCES "messages"("id") ON UPDATE no action ON DELETE set null;
ALTER TABLE "notification_settings" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "notification_settings" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "notification_settings" ADD FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "peer_approval_notifications" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "peer_approval_subscribers" ADD FOREIGN KEY ("request_id") REFERENCES "peer_approval_requests"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "peer_approval_subscribers" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "personal_stickers" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "personal_stickers" ADD FOREIGN KEY ("sticker_id") REFERENCES "sticker_assets"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "pin_read_states" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "push_subscriptions" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "reactions" ADD FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "reactions" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "read_states" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "roles" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "space_folder_members" ADD FOREIGN KEY ("folder_id") REFERENCES "space_folders"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "space_folders" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "space_members" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "space_members" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "spaces" ADD FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "user_dm_pins" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "user_federation_credentials" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "user_federation_registry" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "user_space_layout" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "voice_restrictions" ADD FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "voice_restrictions" ADD FOREIGN KEY ("user_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "voice_restrictions" ADD FOREIGN KEY ("moderator_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE no action;
ALTER TABLE "webhooks" ADD FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON UPDATE no action ON DELETE cascade;
ALTER TABLE "webhooks" ADD FOREIGN KEY ("issuer_id") REFERENCES "users"("id") ON UPDATE no action ON DELETE cascade;

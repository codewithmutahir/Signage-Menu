-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.organizations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  alert_settings jsonb NOT NULL DEFAULT '{"sold": false, "empty": true, "offline": true}'::jsonb,
  CONSTRAINT organizations_pkey PRIMARY KEY (id)
);
CREATE TABLE public.memberships (
  user_id uuid NOT NULL,
  org_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'owner'::text CHECK (role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text, 'viewer'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  display_name text,
  email text,
  location_scope text NOT NULL DEFAULT 'all'::text,
  CONSTRAINT memberships_pkey PRIMARY KEY (user_id, org_id),
  CONSTRAINT memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
  CONSTRAINT memberships_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.locations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL,
  address text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT locations_pkey PRIMARY KEY (id),
  CONSTRAINT locations_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.screens (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  location_id uuid,
  name text NOT NULL DEFAULT 'New screen'::text,
  orientation text NOT NULL DEFAULT 'landscape'::text CHECK (orientation = ANY (ARRAY['landscape'::text, 'portrait'::text])),
  layout text NOT NULL DEFAULT 'single'::text,
  zones jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_seen timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  default_playlist_id uuid,
  place text NOT NULL DEFAULT ''::text,
  CONSTRAINT screens_pkey PRIMARY KEY (id),
  CONSTRAINT screens_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id),
  CONSTRAINT screens_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id),
  CONSTRAINT screens_default_playlist_id_fkey FOREIGN KEY (default_playlist_id) REFERENCES public.playlists(id)
);
CREATE TABLE public.items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL,
  price numeric NOT NULL DEFAULT 0,
  category text NOT NULL DEFAULT 'Mains'::text,
  available boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'manual'::text CHECK (source = ANY (ARRAY['manual'::text, 'clover'::text])),
  clover_id text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT items_pkey PRIMARY KEY (id),
  CONSTRAINT items_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.media (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  path text NOT NULL,
  name text,
  content_type text,
  size_bytes bigint,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT media_pkey PRIMARY KEY (id),
  CONSTRAINT media_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.pairing_codes (
  code text NOT NULL CHECK (code ~ '^[A-HJ-NP-Z2-9]{6}$'::text),
  expires_at timestamp with time zone NOT NULL,
  claimed_screen_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  secret_hash text NOT NULL DEFAULT ''::text,
  CONSTRAINT pairing_codes_pkey PRIMARY KEY (code),
  CONSTRAINT pairing_codes_claimed_screen_id_fkey FOREIGN KEY (claimed_screen_id) REFERENCES public.screens(id)
);
CREATE TABLE public.devices (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  screen_id uuid NOT NULL UNIQUE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT devices_pkey PRIMARY KEY (id),
  CONSTRAINT devices_screen_id_fkey FOREIGN KEY (screen_id) REFERENCES public.screens(id)
);
CREATE TABLE public.clover_connections (
  org_id uuid NOT NULL,
  merchant_id text NOT NULL,
  access_token text NOT NULL,
  refresh_token text,
  token_expires_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT clover_connections_pkey PRIMARY KEY (org_id),
  CONSTRAINT clover_connections_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.playlists (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'New playlist'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT playlists_pkey PRIMARY KEY (id),
  CONSTRAINT playlists_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.playlist_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  playlist_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  design_screen_id uuid NOT NULL,
  duration_sec integer NOT NULL DEFAULT 10 CHECK (duration_sec >= 2),
  transition text NOT NULL DEFAULT 'fade'::text CHECK (transition = ANY (ARRAY['fade'::text, 'slide'::text, 'none'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  screen_id uuid NOT NULL,
  CONSTRAINT playlist_items_pkey PRIMARY KEY (id),
  CONSTRAINT playlist_items_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id),
  CONSTRAINT playlist_items_playlist_id_fkey FOREIGN KEY (playlist_id) REFERENCES public.playlists(id),
  CONSTRAINT playlist_items_design_screen_id_fkey FOREIGN KEY (design_screen_id) REFERENCES public.screens(id),
  CONSTRAINT playlist_items_screen_id_fkey FOREIGN KEY (screen_id) REFERENCES public.screens(id)
);
CREATE TABLE public.schedule_rules (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  screen_id uuid NOT NULL,
  playlist_id uuid,
  days ARRAY NOT NULL DEFAULT '{1,2,3,4,5}'::smallint[],
  time_from time without time zone NOT NULL DEFAULT '09:00:00'::time without time zone,
  time_to time without time zone NOT NULL DEFAULT '17:00:00'::time without time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  position integer NOT NULL DEFAULT 0,
  CONSTRAINT schedule_rules_pkey PRIMARY KEY (id),
  CONSTRAINT schedule_rules_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id),
  CONSTRAINT schedule_rules_screen_id_fkey FOREIGN KEY (screen_id) REFERENCES public.screens(id),
  CONSTRAINT schedule_rules_playlist_id_fkey FOREIGN KEY (playlist_id) REFERENCES public.playlists(id)
);
CREATE TABLE public.activity_log (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  user_id uuid,
  what text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT activity_log_pkey PRIMARY KEY (id),
  CONSTRAINT activity_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
  CONSTRAINT activity_log_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.templates (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) >= 1 AND char_length(name) <= 60),
  orientation text NOT NULL DEFAULT 'landscape'::text CHECK (orientation = ANY (ARRAY['landscape'::text, 'portrait'::text])),
  zones jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT templates_pkey PRIMARY KEY (id),
  CONSTRAINT templates_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.media_assets (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL,
  path text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  byte_size bigint NOT NULL DEFAULT 0,
  CONSTRAINT media_assets_pkey PRIMARY KEY (id),
  CONSTRAINT media_assets_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.org_settings (
  org_id uuid NOT NULL,
  alert_offline boolean NOT NULL DEFAULT true,
  alert_empty boolean NOT NULL DEFAULT true,
  alert_sold boolean NOT NULL DEFAULT false,
  CONSTRAINT org_settings_pkey PRIMARY KEY (org_id),
  CONSTRAINT org_settings_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.team_invites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'editor'::text,
  location_scope text NOT NULL DEFAULT 'all'::text,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT team_invites_pkey PRIMARY KEY (id),
  CONSTRAINT team_invites_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.org_storage_objects (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind = ANY (ARRAY['media'::text, 'item'::text, 'signage'::text])),
  object_path text NOT NULL,
  byte_size bigint NOT NULL DEFAULT 0 CHECK (byte_size >= 0),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT org_storage_objects_pkey PRIMARY KEY (id),
  CONSTRAINT org_storage_objects_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
CREATE TABLE public.item_images (
  item_id uuid NOT NULL,
  org_id uuid NOT NULL,
  object_path text NOT NULL,
  byte_size bigint NOT NULL DEFAULT 0 CHECK (byte_size >= 0),
  revision bigint NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  radius integer NOT NULL DEFAULT 18 CHECK (radius >= 0 AND radius <= 50),
  fit text NOT NULL DEFAULT 'cover'::text CHECK (fit = ANY (ARRAY['cover'::text, 'contain'::text])),
  border_width integer NOT NULL DEFAULT 0 CHECK (border_width >= 0 AND border_width <= 8),
  border_color text NOT NULL DEFAULT '#e3a008'::text,
  CONSTRAINT item_images_pkey PRIMARY KEY (item_id),
  CONSTRAINT item_images_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id),
  CONSTRAINT item_images_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id)
);
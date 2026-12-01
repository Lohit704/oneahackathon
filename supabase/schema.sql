-- ==============================================================================
-- RESQ AI — Supabase PostgreSQL + PostGIS Schema
-- PromptWars x TechSpark Hackathon
-- Run this entire script inside the Supabase SQL Editor.
-- ==============================================================================

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Profiles (Operators / Responders / Analysts)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'responder' CHECK (role IN ('admin', 'commander', 'analyst', 'responder')),
  organization TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Incidents
CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_code TEXT UNIQUE,
  title TEXT NOT NULL,
  disaster_type TEXT NOT NULL CHECK (disaster_type IN ('flood', 'earthquake', 'cyclone', 'landslide', 'other', 'auto')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'monitoring', 'contained', 'resolved', 'simulated')),
  severity TEXT NOT NULL DEFAULT 'unknown' CHECK (severity IN ('critical', 'high', 'medium', 'low', 'unknown')),
  location_name TEXT NOT NULL,
  location_source TEXT NOT NULL DEFAULT 'manual' CHECK (location_source IN ('exif_gps', 'uav_telemetry', 'geotiff', 'manual_map', 'city_centroid', 'unknown')),
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  location_geom GEOGRAPHY(Point, 4326),
  incident_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Uploaded Media (Images / Videos stored in Supabase Storage, NEVER raw blobs in DB rows)
CREATE TABLE IF NOT EXISTS public.uploaded_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  media_role TEXT NOT NULL DEFAULT 'after' CHECK (media_role IN ('before', 'after', 'video_frame', 'satellite', 'uav')),
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  mime_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  storage_bucket TEXT NOT NULL DEFAULT 'disaster-media',
  storage_path TEXT NOT NULL,
  public_url TEXT,
  exif_gps_found BOOLEAN NOT NULL DEFAULT FALSE,
  exif_latitude DOUBLE PRECISION,
  exif_longitude DOUBLE PRECISION,
  uav_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  processing_status TEXT NOT NULL DEFAULT 'uploaded' CHECK (processing_status IN ('uploaded', 'analyzing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Object Detections (Produced by real CV/YOLO service, or clearly flagged when unavailable)
CREATE TABLE IF NOT EXISTS public.detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  media_id UUID REFERENCES public.uploaded_media(id) ON DELETE CASCADE,
  object_class TEXT NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  bbox JSONB NOT NULL, -- {"x": number, "y": number, "width": number, "height": number, "unit": "px"|"norm"}
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  geom GEOGRAPHY(Point, 4326),
  coordinate_verified BOOLEAN NOT NULL DEFAULT FALSE,
  coordinate_method TEXT NOT NULL DEFAULT 'unavailable',
  damage_status TEXT NOT NULL DEFAULT 'unknown' CHECK (damage_status IN ('no_visible_damage', 'possible', 'moderate', 'severe', 'unknown')),
  model_source TEXT NOT NULL DEFAULT 'yolo',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Damage Assessments (Gemini + Vision comparison; never claims structural safety conclusively)
CREATE TABLE IF NOT EXISTS public.damage_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  media_id UUID REFERENCES public.uploaded_media(id) ON DELETE SET NULL,
  overall_damage_level TEXT NOT NULL CHECK (overall_damage_level IN ('no_visible_damage', 'possible', 'moderate', 'severe', 'unknown')),
  floodwater_detected BOOLEAN NOT NULL DEFAULT FALSE,
  damaged_structures_count INTEGER NOT NULL DEFAULT 0,
  damaged_roads_notes TEXT,
  before_after_comparison TEXT,
  summary TEXT NOT NULL,
  warnings JSONB NOT NULL DEFAULT '[]'::JSONB,
  missing_information JSONB NOT NULL DEFAULT '[]'::JSONB,
  raw_structured_output JSONB NOT NULL DEFAULT '{}'::JSONB,
  model_used TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Geo Locations (Critical facilities: hospitals, shelters, roads, landmarks)
CREATE TABLE IF NOT EXISTS public.geo_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES public.incidents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  facility_type TEXT NOT NULL CHECK (facility_type IN ('hospital', 'shelter', 'road_segment', 'helipad', 'depot', 'water_station')),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  capacity INTEGER,
  road_condition TEXT DEFAULT 'unverified' CHECK (road_condition IN ('passable', 'partially_blocked', 'flooded', 'damaged', 'unverified')),
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AI Agent Execution Logs (Audit trail for all 5 specialized agents)
CREATE TABLE IF NOT EXISTS public.ai_agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  run_id UUID NOT NULL,
  agent_name TEXT NOT NULL CHECK (agent_name IN (
    'vision_agent',
    'damage_assessment_agent',
    'geospatial_agent',
    'risk_prioritisation_agent',
    'emergency_response_agent',
    'orchestrator'
  )),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'partial', 'failed', 'simulated')),
  input_payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  output_payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  error_message TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Risk Zones (Prototype configurable scale: Critical 80-100, High 60-79, Medium 30-59, Low 0-29)
CREATE TABLE IF NOT EXISTS public.risk_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  zone_name TEXT NOT NULL,
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('critical', 'high', 'medium', 'low')),
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  zone_polygon GEOGRAPHY(Polygon, 4326),
  affected_population_estimate INTEGER,
  accessibility_status TEXT NOT NULL DEFAULT 'unverified',
  score_explanation JSONB NOT NULL DEFAULT '[]'::JSONB,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Emergency Resources
CREATE TABLE IF NOT EXISTS public.resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES public.incidents(id) ON DELETE SET NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('ambulance', 'rescue_team', 'rescue_boat', 'food_supply', 'medical_kit', 'emergency_shelter')),
  unit_name TEXT NOT NULL,
  quantity_available INTEGER NOT NULL DEFAULT 0 CHECK (quantity_available >= 0),
  quantity_allocated INTEGER NOT NULL DEFAULT 0 CHECK (quantity_allocated >= 0),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'assigned', 'deployed', 'maintenance')),
  base_location_name TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Response Plans (Requires explicit human approval before dispatch)
CREATE TABLE IF NOT EXISTS public.response_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  plan_title TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('pending_review', 'approved', 'rejected')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  reviewer_notes TEXT,
  summary TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Response Recommendations (Individual actionable items within a response plan)
CREATE TABLE IF NOT EXISTS public.response_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.response_plans(id) ON DELETE CASCADE,
  risk_zone_id UUID REFERENCES public.risk_zones(id) ON DELETE SET NULL,
  priority_rank INTEGER NOT NULL DEFAULT 1,
  target_location TEXT NOT NULL,
  recommended_resources JSONB NOT NULL DEFAULT '[]'::JSONB,
  suggested_route JSONB NOT NULL DEFAULT '{}'::JSONB,
  road_condition_verified BOOLEAN NOT NULL DEFAULT FALSE,
  nearest_hospital TEXT,
  nearest_shelter TEXT,
  rationale TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- INDEXES (Performance & Spatial Queries)
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_incidents_status ON public.incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_disaster_type ON public.incidents(disaster_type);
CREATE INDEX IF NOT EXISTS idx_incidents_geom ON public.incidents USING GIST(location_geom);

CREATE INDEX IF NOT EXISTS idx_uploaded_media_incident ON public.uploaded_media(incident_id);
CREATE INDEX IF NOT EXISTS idx_detections_incident ON public.detections(incident_id);
CREATE INDEX IF NOT EXISTS idx_detections_class ON public.detections(object_class);
CREATE INDEX IF NOT EXISTS idx_detections_geom ON public.detections USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_damage_incident ON public.damage_assessments(incident_id);
CREATE INDEX IF NOT EXISTS idx_geo_locations_geom ON public.geo_locations USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_geo_locations_type ON public.geo_locations(facility_type);

CREATE INDEX IF NOT EXISTS idx_agent_logs_incident_run ON public.ai_agent_logs(incident_id, run_id);
CREATE INDEX IF NOT EXISTS idx_risk_zones_incident_score ON public.risk_zones(incident_id, risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_risk_zones_polygon ON public.risk_zones USING GIST(zone_polygon);

CREATE INDEX IF NOT EXISTS idx_response_plans_incident ON public.response_plans(incident_id);
CREATE INDEX IF NOT EXISTS idx_response_recs_plan ON public.response_recommendations(plan_id, priority_rank);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Note: Server-side Vercel functions use SUPABASE_SERVICE_ROLE_KEY safely on the
-- backend. Browser clients using the anon key can only read public/non-sensitive
-- records or modify rows permitted for authenticated responders.
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.damage_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.response_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.response_recommendations ENABLE ROW LEVEL SECURITY;

-- Profiles: users can view and update only their own profile
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- Public read policies for dashboard visibility (restricts anonymous writes)
CREATE POLICY "Public read incidents" ON public.incidents FOR SELECT USING (TRUE);
CREATE POLICY "Public read uploaded_media" ON public.uploaded_media FOR SELECT USING (TRUE);
CREATE POLICY "Public read detections" ON public.detections FOR SELECT USING (TRUE);
CREATE POLICY "Public read damage_assessments" ON public.damage_assessments FOR SELECT USING (TRUE);
CREATE POLICY "Public read geo_locations" ON public.geo_locations FOR SELECT USING (TRUE);
CREATE POLICY "Public read risk_zones" ON public.risk_zones FOR SELECT USING (TRUE);
CREATE POLICY "Public read resources" ON public.resources FOR SELECT USING (TRUE);
CREATE POLICY "Public read response_plans" ON public.response_plans FOR SELECT USING (TRUE);
CREATE POLICY "Public read response_recommendations" ON public.response_recommendations FOR SELECT USING (TRUE);

-- Agent logs readable by authenticated users only
CREATE POLICY "Authenticated read agent logs" ON public.ai_agent_logs
  FOR SELECT USING (auth.role() = 'authenticated');

-- Authenticated responders can insert/update operational records
CREATE POLICY "Authenticated manage incidents" ON public.incidents
  FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Authenticated manage plans" ON public.response_plans
  FOR UPDATE USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- ==============================================================================
-- STORAGE BUCKET SETUP
-- Create a bucket named 'disaster-media' in Supabase Dashboard -> Storage,
-- or run the insert below if permissions allow.
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('disaster-media', 'disaster-media', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated upload disaster media" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'disaster-media' AND auth.role() = 'authenticated');
CREATE POLICY "Authenticated read disaster media" ON storage.objects
  FOR SELECT USING (bucket_id = 'disaster-media' AND auth.role() = 'authenticated');

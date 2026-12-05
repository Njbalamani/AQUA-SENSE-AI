export type Role =
  | "SUPER_ADMIN"
  | "DEPT_ADMIN"
  | "ENV_ANALYST"
  | "QUALITY_INSPECTOR"
  | "FACILITY_MANAGER"
  | "FIELD_OPERATOR";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: Role;
  role_display: string;
  phone: string;
  organization: string;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface WaterSource {
  id: number;
  name: string;
  code: string;
  source_type: string;
  source_type_display: string;
  status: string;
  status_display: string;
  region: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  capacity_m3: string | null;
  daily_capacity_m3: string | null;
  treatment_method: string;
  established_date: string | null;
  description: string;
  sample_count: number;
  created_at: string;
  updated_at: string;
}

export interface WaterSample {
  id: number;
  sample_code: string;
  source: number;
  source_name: string;
  source_code: string;
  source_type: string;
  collected_at: string;
  sampling_location: string;
  latitude: string | null;
  longitude: string | null;
  laboratory_name: string;
  lab_reference: string;
  origin: string;
  origin_display: string;
  status: string;
  status_display: string;
  sampled_by_name: string;
  measurement_id: number | null;
  has_measurement: boolean;
  notes: string;
  created_at: string;
}

export interface QualityMeasurement {
  id: number;
  sample: number;
  sample_code: string;
  source_id: number;
  source_name: string;
  ph: number | null;
  turbidity_ntu: number | null;
  dissolved_oxygen_mgl: number | null;
  conductivity_us_cm: number | null;
  temperature_c: number | null;
  tds_mgl: number | null;
  nitrate_mgl: number | null;
  phosphate_mgl: number | null;
  chloride_mgl: number | null;
  hardness_mgl: number | null;
  sulfate_mgl: number | null;
  chloramines_mgl: number | null;
  organic_carbon_mgl: number | null;
  trihalomethanes_ugl: number | null;
  origin: string;
  origin_display: string;
  measured_at: string;
  lab_verified: boolean;
  verification_notes: string;
  notes: string;
}

export interface Consumer {
  id: number;
  name: string;
  code: string;
  consumer_type: string;
  consumer_type_display: string;
  source: number | null;
  source_name: string | null;
  population_served: number;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  is_active: boolean;
  record_count: number;
  created_at: string;
}

export interface ConsumptionRecord {
  id: number;
  consumer: number;
  consumer_code: string;
  consumer_name: string;
  source: number | null;
  source_name: string | null;
  record_date: string;
  consumption_m3: string;
  origin: string;
  origin_display: string;
  notes: string;
}

export interface Reservoir {
  id: number;
  name: string;
  code: string;
  source: number;
  source_name: string;
  capacity_m3: string;
  dead_storage_m3: string;
  max_level_m: string;
  current_level_m: string | null;
  low_level_threshold_pct: string;
  status: string;
  status_display: string;
  utilization_pct: number;
  latest_record: {
    id: number;
    recorded_at: string;
    level_m: number;
    storage_m3: number;
    is_simulated: boolean;
    data_origin: string;
  } | null;
}

export interface DistributionZone {
  id: number;
  name: string;
  code: string;
  region: string;
  source: number | null;
  source_name: string | null;
  population_served: number;
  status: string;
  status_display: string;
  description: string;
}

export interface NotificationItem {
  id: number;
  notification_type: string;
  title: string;
  message: string;
  severity: string;
  channel: string;
  is_read: boolean;
  related_app: string;
  related_object_id: string;
  created_at: string;
  read_at: string | null;
}

export interface MLModel {
  id: number;
  name: string;
  model_type: string;
  model_type_display: string;
  version: string;
  algorithm: string;
  dataset_name: string;
  training_rows: number | null;
  test_rows: number | null;
  metrics: Record<string, any>;
  feature_names: string[];
  class_labels: string[];
  is_active: boolean;
  trained_at: string | null;
  trained_by: string;
  limitations: string;
  prediction_counts: {
    quality_predictions: number;
    risk_predictions: number;
    demand_forecasts: number;
  };
}

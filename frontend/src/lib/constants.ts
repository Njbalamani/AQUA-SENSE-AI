export const ADMIN_ROLES = ["SUPER_ADMIN", "DEPT_ADMIN"];
export const ANALYST_ROLES = [...ADMIN_ROLES, "ENV_ANALYST"];
export const INSPECTOR_ROLES = [...ADMIN_ROLES, "QUALITY_INSPECTOR"];
export const OPERATIONS_ROLES = [...ADMIN_ROLES, "FACILITY_MANAGER"];
export const FIELD_ROLES = [...ADMIN_ROLES, "FIELD_OPERATOR", "QUALITY_INSPECTOR"];

export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Administrator",
  DEPT_ADMIN: "Department Administrator",
  ENV_ANALYST: "Environmental Analyst",
  QUALITY_INSPECTOR: "Quality Inspector",
  FACILITY_MANAGER: "Facility Manager",
  FIELD_OPERATOR: "Field Operator",
};

export const ORIGINS = [
  { value: "USER_ENTERED", label: "User entered" },
  { value: "LABORATORY", label: "Laboratory" },
  { value: "SIMULATED_SENSOR", label: "Simulated sensor" },
];

export const SOURCE_TYPES = [
  { value: "RESERVOIR", label: "Reservoir" },
  { value: "RIVER", label: "River" },
  { value: "LAKE", label: "Lake" },
  { value: "GROUNDWATER", label: "Groundwater" },
  { value: "TREATMENT_FACILITY", label: "Treatment facility" },
];

export const SOURCE_STATUSES = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "MAINTENANCE", label: "Under maintenance" },
  { value: "DECOMMISSIONED", label: "Decommissioned" },
];

export const SAMPLE_STATUSES = [
  { value: "PENDING", label: "Pending analysis" },
  { value: "TESTED", label: "Tested" },
  { value: "VERIFIED", label: "Verified" },
  { value: "REJECTED", label: "Rejected" },
];

export const CONSUMER_TYPES = [
  { value: "RESIDENTIAL", label: "Residential" },
  { value: "COMMERCIAL", label: "Commercial" },
  { value: "INDUSTRIAL", label: "Industrial" },
  { value: "AGRICULTURAL", label: "Agricultural" },
  { value: "MUNICIPAL", label: "Municipal" },
];

export const QUALITY_FEATURES = [
  { key: "ph", label: "pH", modelKey: "ph" },
  { key: "hardness_mgl", label: "Hardness (mg/L)", modelKey: "Hardness" },
  { key: "tds_mgl", label: "Solids / TDS (mg/L)", modelKey: "Solids" },
  { key: "chloramines_mgl", label: "Chloramines (mg/L)", modelKey: "Chloramines" },
  { key: "sulfate_mgl", label: "Sulfate (mg/L)", modelKey: "Sulfate" },
  { key: "conductivity_us_cm", label: "Conductivity (uS/cm)", modelKey: "Conductivity" },
  { key: "organic_carbon_mgl", label: "Organic carbon (mg/L)", modelKey: "Organic_carbon" },
  { key: "trihalomethanes_ugl", label: "Trihalomethanes (ug/L)", modelKey: "Trihalomethanes" },
  { key: "turbidity_ntu", label: "Turbidity (NTU)", modelKey: "Turbidity" },
];

export const QUALITY_PARAMETERS = [
  { value: "ph", label: "pH" },
  { value: "turbidity_ntu", label: "Turbidity (NTU)" },
  { value: "dissolved_oxygen_mgl", label: "Dissolved oxygen (mg/L)" },
  { value: "conductivity_us_cm", label: "Conductivity (uS/cm)" },
  { value: "temperature_c", label: "Temperature (C)" },
  { value: "tds_mgl", label: "Total dissolved solids (mg/L)" },
  { value: "nitrate_mgl", label: "Nitrate (mg/L)" },
  { value: "phosphate_mgl", label: "Phosphate (mg/L)" },
  { value: "chloride_mgl", label: "Chloride (mg/L)" },
  { value: "hardness_mgl", label: "Hardness (mg/L)" },
  { value: "sulfate_mgl", label: "Sulfate (mg/L)" },
  { value: "chloramines_mgl", label: "Chloramines (mg/L)" },
  { value: "organic_carbon_mgl", label: "Organic carbon (mg/L)" },
  { value: "trihalomethanes_ugl", label: "Trihalomethanes (ug/L)" },
];

export const RISK_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const SEVERITIES = ["INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"];

export const DISCLAIMER =
  "AI predictions are decision-support indicators only. They are not regulatory certification and are not a substitute for accredited laboratory testing.";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "accent";

export function riskTone(level?: string | null): Tone {
  if (level === "LOW") return "success";
  if (level === "MEDIUM") return "warning";
  if (level === "HIGH" || level === "CRITICAL") return "danger";
  return "neutral";
}

export function statusTone(status?: string | null): Tone {
  if (status === "ACTIVE" || status === "VERIFIED" || status === "COMPLETED") return "success";
  if (status === "MAINTENANCE" || status === "PENDING" || status === "PLANNED") return "warning";
  if (status === "INACTIVE" || status === "REJECTED" || status === "CANCELLED") return "danger";
  return "neutral";
}

export function severityTone(severity?: string | null): Tone {
  if (severity === "CRITICAL" || severity === "HIGH") return "danger";
  if (severity === "MEDIUM") return "warning";
  if (severity === "LOW") return "info";
  return "neutral";
}
